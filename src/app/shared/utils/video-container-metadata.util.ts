/** Max bytes to scan from the start/end of a media file for container metadata boxes */
const VIDEO_CONTAINER_PROBE_BYTES = 4 * 1024 * 1024;

/** Container-authored video fields (matches what Windows Details → Video reads from the file) */
export interface ContainerVideoMetadata {
    lengthSeconds: number | null;
    frameWidth: number | null;
    frameHeight: number | null;
    frameRate: number | null;
    /**
     * Video codec fourcc read from the ISO BMFF `stsd` sample entry (`hvc1`/`hev1` for HEVC,
     * `avc1`/`avc3` for H.264, etc). Always `null` for WebM — that container never carries HEVC.
     */
    codec: string | null;
}

/**
 * @description Reads Length / frame size / frame rate from MP4/MOV/WebM boxes.
 * Mirrors OS "Video" file properties: if the container lacks them, Windows Details shows blanks —
 * browser `<video>` decoding alone must not accept those files.
 * @param file - Local video file
 * @returns Container metadata (null fields mean the atom/element was missing)
 */
export async function probeContainerVideoMetadata(file: File): Promise<ContainerVideoMetadata> {
    const empty: ContainerVideoMetadata = {
        lengthSeconds: null,
        frameWidth: null,
        frameHeight: null,
        frameRate: null,
        codec: null,
    };

    if (!file || file.size <= 0) {
        return empty;
    }

    const extension = file.name.split('.').pop()?.toLowerCase() ?? '';
    const mime = (file.type || '').toLowerCase();

    try {
        if (
            mime.includes('webm') ||
            extension === 'webm' ||
            mime.includes('matroska') ||
            extension === 'mkv'
        ) {
            return await probeWebmContainerMetadata(file);
        }

        if (
            mime.includes('mp4') ||
            mime.includes('quicktime') ||
            extension === 'mp4' ||
            extension === 'mov' ||
            extension === 'm4v'
        ) {
            return await probeIsoBmffContainerMetadata(file);
        }

        // Unknown: try ISO BMFF first (covers many video/* types), then WebM
        const iso = await probeIsoBmffContainerMetadata(file);
        if (
            iso.lengthSeconds != null ||
            iso.frameWidth != null ||
            iso.frameHeight != null ||
            iso.frameRate != null
        ) {
            return iso;
        }
        return await probeWebmContainerMetadata(file);
    } catch {
        return empty;
    }
}

/**
 * @description True when container Video essentials match a populated Windows Details → Video section
 * @param metadata - Container probe result
 * @returns Whether Length, frame size, and frame rate are all present and sane
 */
export function hasRequiredContainerVideoProperties(metadata: ContainerVideoMetadata): boolean {
    return (
        metadata.lengthSeconds != null &&
        Number.isFinite(metadata.lengthSeconds) &&
        metadata.lengthSeconds > 0 &&
        metadata.lengthSeconds < 60 * 60 * 24 &&
        metadata.frameWidth != null &&
        Number.isFinite(metadata.frameWidth) &&
        metadata.frameWidth > 0 &&
        metadata.frameWidth <= 16384 &&
        metadata.frameHeight != null &&
        Number.isFinite(metadata.frameHeight) &&
        metadata.frameHeight > 0 &&
        metadata.frameHeight <= 16384 &&
        metadata.frameRate != null &&
        Number.isFinite(metadata.frameRate) &&
        metadata.frameRate > 0 &&
        metadata.frameRate < 1000
    );
}

/**
 * @private
 * @description Reads a byte range from a File
 */
async function readFileRange(file: File, start: number, length: number): Promise<Uint8Array> {
    if (length <= 0 || start >= file.size) {
        return new Uint8Array(0);
    }
    const end = Math.min(file.size, start + length);
    return new Uint8Array(await file.slice(start, end).arrayBuffer());
}

/**
 * @private
 * @description Walks top-level ISO BMFF boxes by header only and returns the moov payload
 */
async function loadIsoMoovPayload(file: File): Promise<Uint8Array | null> {
    let offset = 0;
    let iterations = 0;

    while (offset + 8 <= file.size && iterations < 10_000) {
        iterations += 1;
        const header = await readFileRange(file, offset, 16);
        if (header.length < 8) {
            return null;
        }

        let size = readUint32(header, 0);
        const type = readFourCc(header, 4);
        let headerSize = 8;

        if (size === 1) {
            if (header.length < 16) {
                return null;
            }
            const large = readUint64AsNumber(header, 8);
            if (large == null || large < 16) {
                return null;
            }
            size = large;
            headerSize = 16;
        } else if (size === 0) {
            size = file.size - offset;
        }

        if (!Number.isFinite(size) || size < headerSize || offset + size > file.size) {
            // Corrupt size table — fail closed (do not fourcc-scan; that produces false accepts)
            return null;
        }

        if (type === 'moov') {
            // Cap moov body read (metadata is small; ignore pathological sizes)
            const payloadSize = Math.min(size - headerSize, VIDEO_CONTAINER_PROBE_BYTES);
            if (payloadSize <= 0) {
                return null;
            }
            const payload = await readFileRange(file, offset + headerSize, payloadSize);
            return isLikelyMoovPayload(payload) ? payload : null;
        }

        offset += size;
    }

    return null;
}

/**
 * @private
 * @description Rejects accidental 'moov' hits that lack required child boxes
 */
function isLikelyMoovPayload(payload: Uint8Array): boolean {
    if (payload.length < 16) return false;

    return findIsoBox(payload, 0, payload.length, 'mvhd') != null;
}

/**
 * @private
 * @description Probes ISO BMFF (MP4/MOV) moov for duration, dimensions, and frame rate
 */
async function probeIsoBmffContainerMetadata(file: File): Promise<ContainerVideoMetadata> {
    const empty: ContainerVideoMetadata = {
        lengthSeconds: null,
        frameWidth: null,
        frameHeight: null,
        frameRate: null,
        codec: null,
    };

    const moovData = await loadIsoMoovPayload(file);
    if (!moovData) {
        return empty;
    }

    let offset = 0;
    while (offset + 8 <= moovData.length) {
        const trak = readIsoBoxAt(moovData, offset);
        if (!trak) {
            break;
        }
        if (trak.type === 'trak') {
            const videoTrack = parseIsoVideoTrack(trak.data, file.size);
            // Accept only a complete video track with media samples + all required properties
            if (videoTrack && hasRequiredContainerVideoProperties(videoTrack)) {
                return videoTrack;
            }
        }
        offset = trak.end;
    }

    return empty;
}

/**
 * @private
 * @description Parses one ISO BMFF video `trak` for dimensions / duration / FPS.
 * Rejects header-only tracks (dimensions in moov but no media samples) — those typically
 * show blank Length/Frame width/… in Windows Details → Video while still having moov atoms.
 */
function parseIsoVideoTrack(trakData: Uint8Array, fileSize: number): ContainerVideoMetadata | null {
    const hdlr = findIsoBoxDeep(trakData, 'hdlr');
    if (!hdlr || readFourCc(hdlr.data, 8) !== 'vide') {
        return null;
    }

    // Windows Video properties stay empty when MF cannot open samples. Require a real sample table.
    if (!videoTrackHasMediaSamples(trakData, fileSize)) {
        return null;
    }

    let frameWidth: number | null = null;
    let frameHeight: number | null = null;
    let lengthSeconds: number | null = null;
    let frameRate: number | null = null;

    const tkhd = findIsoBoxDeep(trakData, 'tkhd');
    if (tkhd) {
        const size = readTkhdFrameSize(tkhd.data);
        frameWidth = size.width;
        frameHeight = size.height;
    }

    const mdhd = findIsoBoxDeep(trakData, 'mdhd');
    if (mdhd) {
        lengthSeconds = readMdhdDurationSeconds(mdhd.data) ?? lengthSeconds;
    }

    const stts = findIsoBoxDeep(trakData, 'stts');
    if (stts && mdhd) {
        const timescale = readMdhdTimescale(mdhd.data);
        if (timescale && timescale > 0) {
            frameRate = readSttsFrameRate(stts.data, timescale);
        }
    }

    // Visual sample entry also carries width/height as uint16, and its own box type is the
    // codec fourcc (`hvc1`/`hev1` for HEVC, `avc1`/`avc3` for H.264, etc).
    const stsd = findIsoBoxDeep(trakData, 'stsd');
    let codec: string | null = null;
    if (stsd) {
        if (frameWidth == null || frameHeight == null) {
            const visual = readStsdVisualSize(stsd.data);
            frameWidth = frameWidth ?? visual.width;
            frameHeight = frameHeight ?? visual.height;
        }
        codec = readStsdCodecFourCc(stsd.data);
    }

    // All essentials must come from this track — partial tracks do not count. Codec is auxiliary
    // (not every caller needs it, and older/odd files may omit a readable sample entry) so it is
    // not part of this completeness gate.
    if (
        lengthSeconds == null ||
        !(lengthSeconds > 0) ||
        frameWidth == null ||
        !(frameWidth > 0) ||
        frameHeight == null ||
        !(frameHeight > 0) ||
        frameRate == null ||
        !(frameRate > 0)
    ) {
        return null;
    }

    return { lengthSeconds, frameWidth, frameHeight, frameRate, codec };
}

/**
 * @private
 * @description True only when the video track declares samples AND every referenced byte lies
 * inside the actual file. A file truncated after the moov header keeps a valid-looking first
 * chunk, so the whole chunk-offset table is checked: any chunk pointing at/after EOF means the
 * media payload is incomplete (Windows Details → Video then shows blanks) → reject.
 */
function videoTrackHasMediaSamples(trakData: Uint8Array, fileSize: number): boolean {
    const stts = findIsoBoxDeep(trakData, 'stts');
    const sttsSampleCount = stts ? readSttsTotalSampleCount(stts.data) : 0;
    if (sttsSampleCount <= 0) {
        return false;
    }

    const stsz = findIsoBoxDeep(trakData, 'stsz');
    if (!stsz) {
        return false;
    }
    const stszCount = readStszSampleCount(stsz.data);
    // stsz sample_count of 0 means no samples (header-only)
    if (stszCount === 0) {
        return false;
    }

    const stco = findIsoBoxDeep(trakData, 'stco');
    const co64 = findIsoBoxDeep(trakData, 'co64');

    const chunkOffsets = stco
        ? readStcoOffsets(stco.data)
        : co64
          ? readCo64Offsets(co64.data)
          : null;

    if (!chunkOffsets || chunkOffsets.count <= 0) {
        return false;
    }

    // Every chunk must start inside the file; the highest must leave room for at least one byte.
    // This is what reliably flags end-truncated / incomplete files (they don't play anywhere).
    if (chunkOffsets.min < 0 || chunkOffsets.max >= fileSize) {
        return false;
    }

    return true;
}

/**
 * @private
 * @description Sums stts sample_count entries
 */
function readSttsTotalSampleCount(data: Uint8Array): number {
    if (data.length < 8) {
        return 0;
    }
    const entryCount = readUint32(data, 4);
    if (entryCount < 1 || data.length < 8 + entryCount * 8) {
        return 0;
    }
    let total = 0;
    for (let i = 0; i < entryCount; i++) {
        total += readUint32(data, 8 + i * 8);
    }
    return total;
}

/**
 * @private
 * @description Reads stsz sample_count (0 = no samples)
 */
function readStszSampleCount(data: Uint8Array): number {
    // version/flags(4) + sample_size(4) + sample_count(4)
    if (data.length < 12) {
        return 0;
    }
    return readUint32(data, 8);
}

/** Aggregate of a chunk-offset table: entry count with min/max absolute file offsets */
interface ChunkOffsetSummary {
    count: number;
    min: number;
    max: number;
}

/**
 * @private
 * @description Reads all stco (32-bit) chunk offsets and returns count + min/max.
 * Bounded by the bytes actually present in the (capped) moov payload.
 */
function readStcoOffsets(data: Uint8Array): ChunkOffsetSummary | null {
    // version/flags(4) + entry_count(4) + entries[offset(4)]
    if (data.length < 8) {
        return null;
    }
    const entryCount = readUint32(data, 4);
    if (entryCount < 1) {
        return null;
    }
    const available = Math.floor((data.length - 8) / 4);
    const readable = Math.min(entryCount, available);
    if (readable < 1) {
        return null;
    }

    let min = Number.POSITIVE_INFINITY;
    let max = Number.NEGATIVE_INFINITY;
    for (let i = 0; i < readable; i++) {
        const offset = readUint32(data, 8 + i * 4);
        if (offset < min) min = offset;
        if (offset > max) max = offset;
    }
    return { count: entryCount, min, max };
}

/**
 * @private
 * @description Reads all co64 (64-bit) chunk offsets and returns count + min/max.
 */
function readCo64Offsets(data: Uint8Array): ChunkOffsetSummary | null {
    // version/flags(4) + entry_count(4) + entries[offset(8)]
    if (data.length < 8) {
        return null;
    }
    const entryCount = readUint32(data, 4);
    if (entryCount < 1) {
        return null;
    }
    const available = Math.floor((data.length - 8) / 8);
    const readable = Math.min(entryCount, available);
    if (readable < 1) {
        return null;
    }

    let min = Number.POSITIVE_INFINITY;
    let max = Number.NEGATIVE_INFINITY;
    for (let i = 0; i < readable; i++) {
        const offset = readUint64AsNumber(data, 8 + i * 8);
        if (offset == null) {
            return null;
        }
        if (offset < min) min = offset;
        if (offset > max) max = offset;
    }
    return { count: entryCount, min, max };
}

interface IsoBoxSlice {
    type: string;
    data: Uint8Array;
    end: number;
}

function readFourCc(bytes: Uint8Array, offset: number): string {
    if (offset + 4 > bytes.length) {
        return '';
    }
    return String.fromCharCode(
        bytes[offset],
        bytes[offset + 1],
        bytes[offset + 2],
        bytes[offset + 3],
    );
}

function readUint32(bytes: Uint8Array, offset: number): number {
    if (offset + 4 > bytes.length) {
        return 0;
    }
    return (
        ((bytes[offset] << 24) |
            (bytes[offset + 1] << 16) |
            (bytes[offset + 2] << 8) |
            bytes[offset + 3]) >>>
        0
    );
}

function readUint64AsNumber(bytes: Uint8Array, offset: number): number | null {
    if (offset + 8 > bytes.length) {
        return null;
    }
    const high = readUint32(bytes, offset);
    const low = readUint32(bytes, offset + 4);
    const value = high * 2 ** 32 + low;
    return Number.isFinite(value) ? value : null;
}

function readIsoBoxAt(bytes: Uint8Array, offset: number): IsoBoxSlice | null {
    if (offset + 8 > bytes.length) {
        return null;
    }
    let size = readUint32(bytes, offset);
    const type = readFourCc(bytes, offset + 4);
    let headerSize = 8;

    if (size === 1) {
        if (offset + 16 > bytes.length) {
            return null;
        }
        const large = readUint64AsNumber(bytes, offset + 8);
        if (large == null || large < 16) {
            return null;
        }
        size = large;
        headerSize = 16;
    } else if (size === 0) {
        size = bytes.length - offset;
    }

    if (size < headerSize || offset + size > bytes.length) {
        return null;
    }

    return {
        type,
        data: bytes.subarray(offset + headerSize, offset + size),
        end: offset + size,
    };
}

function findIsoBox(
    bytes: Uint8Array,
    start: number,
    end: number,
    type: string,
): IsoBoxSlice | null {
    let offset = start;
    while (offset + 8 <= end) {
        const box = readIsoBoxAt(bytes, offset);
        if (!box || box.end > end) {
            break;
        }
        if (box.type === type) {
            return box;
        }
        offset = box.end;
    }
    return null;
}

function findIsoBoxDeep(bytes: Uint8Array, type: string): IsoBoxSlice | null {
    const direct = findIsoBox(bytes, 0, bytes.length, type);
    if (direct) {
        return direct;
    }

    let offset = 0;
    while (offset + 8 <= bytes.length) {
        const box = readIsoBoxAt(bytes, offset);
        if (!box) {
            break;
        }
        // Container boxes that may nest the target
        if (
            box.type === 'mdia' ||
            box.type === 'minf' ||
            box.type === 'stbl' ||
            box.type === 'edts' ||
            box.type === 'trak' ||
            box.type === 'moov' ||
            box.type === 'udta'
        ) {
            const nested = findIsoBoxDeep(box.data, type);
            if (nested) {
                return nested;
            }
        }
        offset = box.end;
    }
    return null;
}

function readMdhdTimescale(data: Uint8Array): number | null {
    if (data.length < 16) {
        return null;
    }
    const version = data[0];
    if (version === 1) {
        if (data.length < 28) {
            return null;
        }
        const timescale = readUint32(data, 20);
        return timescale > 0 ? timescale : null;
    }
    const timescale = readUint32(data, 12);
    return timescale > 0 ? timescale : null;
}

function readMdhdDurationSeconds(data: Uint8Array): number | null {
    if (data.length < 20) {
        return null;
    }
    const version = data[0];
    if (version === 1) {
        if (data.length < 32) {
            return null;
        }
        const timescale = readUint32(data, 20);
        const duration = readUint64AsNumber(data, 24);
        if (!timescale || duration == null || duration === 0 || duration >= 2 ** 53) {
            return null;
        }
        const seconds = duration / timescale;
        return Number.isFinite(seconds) && seconds > 0 ? seconds : null;
    }
    const timescale = readUint32(data, 12);
    const duration = readUint32(data, 16);
    if (!timescale || duration === 0 || duration === 0xffffffff) {
        return null;
    }
    const seconds = duration / timescale;
    return Number.isFinite(seconds) && seconds > 0 ? seconds : null;
}

function readTkhdFrameSize(data: Uint8Array): {
    width: number | null;
    height: number | null;
} {
    // version(1) + flags(3) + dates/ids/... then width/height as 16.16 at end of fixed layout
    const version = data[0];
    const widthOffset = version === 1 ? 88 : 76;
    const heightOffset = widthOffset + 4;
    if (heightOffset + 4 > data.length) {
        return { width: null, height: null };
    }
    const width = readUint32(data, widthOffset) / 65536;
    const height = readUint32(data, heightOffset) / 65536;
    return {
        width: width > 0 && Number.isFinite(width) ? Math.round(width) : null,
        height: height > 0 && Number.isFinite(height) ? Math.round(height) : null,
    };
}

function readSttsFrameRate(data: Uint8Array, timescale: number): number | null {
    // version/flags(4) + entry_count(4) + entries[sample_count(4), sample_delta(4)]
    if (data.length < 16) {
        return null;
    }
    const entryCount = readUint32(data, 4);
    if (entryCount < 1 || data.length < 8 + entryCount * 8) {
        return null;
    }
    // Prefer the first / dominant delta (constant frame rate files have one entry)
    let bestCount = 0;
    let bestDelta = 0;
    for (let i = 0; i < entryCount; i++) {
        const sampleCount = readUint32(data, 8 + i * 8);
        const sampleDelta = readUint32(data, 12 + i * 8);
        if (sampleDelta > 0 && sampleCount >= bestCount) {
            bestCount = sampleCount;
            bestDelta = sampleDelta;
        }
    }
    if (bestDelta <= 0) {
        return null;
    }
    const fps = timescale / bestDelta;
    return Number.isFinite(fps) && fps > 0 && fps < 1000 ? fps : null;
}

function readStsdVisualSize(data: Uint8Array): {
    width: number | null;
    height: number | null;
} {
    // stsd: version/flags(4) + entry_count(4) + sample entry...
    // VisualSampleEntry: format(4) after size — width/height at +32/+34 from sample entry start
    if (data.length < 16) {
        return { width: null, height: null };
    }
    const entryCount = readUint32(data, 4);
    if (entryCount < 1 || data.length < 16) {
        return { width: null, height: null };
    }
    // First sample entry begins at offset 8
    const entryOffset = 8;
    if (entryOffset + 40 > data.length) {
        return { width: null, height: null };
    }
    const width = (data[entryOffset + 32] << 8) | data[entryOffset + 33];
    const height = (data[entryOffset + 34] << 8) | data[entryOffset + 35];
    return {
        width: width > 0 ? width : null,
        height: height > 0 ? height : null,
    };
}

/**
 * @private
 * @description Reads the codec fourcc off the first `stsd` sample entry.
 * @remarks The sample entry is itself a box: its own 4-byte size, then its 4-byte type — which
 * for a visual sample entry IS the codec (`hvc1`/`hev1` HEVC, `avc1`/`avc3` H.264, `vp09` VP9…).
 */
function readStsdCodecFourCc(data: Uint8Array): string | null {
    // stsd: version/flags(4) + entry_count(4) + sample entry...
    if (data.length < 16) {
        return null;
    }
    const entryCount = readUint32(data, 4);
    if (entryCount < 1) {
        return null;
    }
    // First sample entry begins at offset 8; its type sits right after its own size field.
    const entryOffset = 8;
    if (entryOffset + 8 > data.length) {
        return null;
    }
    const fourCc = readFourCc(data, entryOffset + 4);
    return fourCc.trim().length === 4 ? fourCc : null;
}

/**
 * @private
 * @description Probes WebM/Matroska EBML for Duration, PixelWidth/Height, FrameRate
 */
async function probeWebmContainerMetadata(file: File): Promise<ContainerVideoMetadata> {
    const empty: ContainerVideoMetadata = {
        lengthSeconds: null,
        frameWidth: null,
        frameHeight: null,
        frameRate: null,
        codec: null,
    };

    const headBytes = Math.min(file.size, VIDEO_CONTAINER_PROBE_BYTES);
    const bytes = new Uint8Array(await file.slice(0, headBytes).arrayBuffer());
    if (bytes.length < 4 || bytes[0] !== 0x1a || bytes[1] !== 0x45 || bytes[2] !== 0xdf) {
        return empty;
    }

    let lengthSeconds: number | null = null;
    let frameWidth: number | null = null;
    let frameHeight: number | null = null;
    let frameRate: number | null = null;
    let timescale = 1_000_000; // default WebM timestamp scale (ns)
    let hasCluster = false;

    const visit = (start: number, end: number, depth: number): void => {
        if (depth > 12) {
            return;
        }
        let offset = start;
        while (offset + 2 < end) {
            const idRead = readEbmlVint(bytes, offset);
            if (!idRead) {
                break;
            }
            const sizeRead = readEbmlVint(bytes, idRead.next);
            if (!sizeRead) {
                break;
            }
            const dataStart = sizeRead.next;
            const dataEnd = sizeRead.value < 0 ? end : Math.min(end, dataStart + sizeRead.value);
            if (dataStart > end) {
                break;
            }

            const id = idRead.value;

            // Segment.Cluster (0x1F43B675) — real media payload, not Info/Tracks only
            if (id === 0x1f43b675) {
                hasCluster = true;
            }

            // Info.TimecodeScale (0x2AD7B1)
            if (id === 0x2ad7b1) {
                const scale = readEbmlUnsigned(bytes, dataStart, dataEnd);
                if (scale != null && scale > 0) {
                    timescale = scale;
                }
            }
            // Info.Duration (0x4489) float
            if (id === 0x4489) {
                const durationTicks = readEbmlFloat(bytes, dataStart, dataEnd);
                if (durationTicks != null && durationTicks > 0) {
                    const seconds = (durationTicks * timescale) / 1e9;
                    if (Number.isFinite(seconds) && seconds > 0) {
                        lengthSeconds = seconds;
                    }
                }
            }
            // Video.PixelWidth (0xB0)
            if (id === 0xb0) {
                const width = readEbmlUnsigned(bytes, dataStart, dataEnd);
                if (width != null && width > 0) {
                    frameWidth = width;
                }
            }
            // Video.PixelHeight (0xBA)
            if (id === 0xba) {
                const height = readEbmlUnsigned(bytes, dataStart, dataEnd);
                if (height != null && height > 0) {
                    frameHeight = height;
                }
            }
            // Video.FrameRate (0x2383E3) float
            if (id === 0x2383e3) {
                const fps = readEbmlFloat(bytes, dataStart, dataEnd);
                if (fps != null && fps > 0 && fps < 1000) {
                    frameRate = fps;
                }
            }
            // TrackEntry.DefaultDuration (0x23E383) nanoseconds per frame → FPS
            if (id === 0x23e383 && (frameRate == null || !(frameRate > 0))) {
                const defaultDurationNs = readEbmlUnsigned(bytes, dataStart, dataEnd);
                if (defaultDurationNs != null && defaultDurationNs > 0) {
                    const fps = 1e9 / defaultDurationNs;
                    if (Number.isFinite(fps) && fps > 0 && fps < 1000) {
                        frameRate = fps;
                    }
                }
            }

            // Descend into Segment / Info / Tracks / TrackEntry / Video
            const isContainer =
                id === 0x18538067 || // Segment
                id === 0x1549a966 || // Info
                id === 0x1654ae6b || // Tracks
                id === 0xae || // TrackEntry
                id === 0xe0; // Video
            if (isContainer) {
                visit(dataStart, dataEnd, depth + 1);
            }

            offset = sizeRead.value < 0 ? end : dataEnd;
            if (offset <= idRead.offset) {
                break;
            }
        }
    };

    visit(0, bytes.length, 0);

    // Header-only WebMs (Tracks/Info, no Cluster) mirror empty Windows Video details → reject
    if (!hasCluster) {
        return empty;
    }

    // WebM never carries HEVC — codec left null rather than parsed.
    return { lengthSeconds, frameWidth, frameHeight, frameRate, codec: null };
}

function readEbmlVint(
    bytes: Uint8Array,
    offset: number,
): { value: number; next: number; offset: number } | null {
    if (offset >= bytes.length) {
        return null;
    }
    const first = bytes[offset];
    let length = 0;
    for (let i = 0; i < 8; i++) {
        if (first & (0x80 >> i)) {
            length = i + 1;
            break;
        }
    }
    if (length === 0 || offset + length > bytes.length) {
        return null;
    }

    let value = first & (0xff >> length);
    for (let i = 1; i < length; i++) {
        value = (value << 8) | bytes[offset + i];
    }

    // All-ones payload means "unknown / extended" size
    const maxPayload = (1 << (7 * length)) - 1;
    if (value === maxPayload) {
        return { value: -1, next: offset + length, offset };
    }

    return { value, next: offset + length, offset };
}

function readEbmlUnsigned(bytes: Uint8Array, start: number, end: number): number | null {
    if (end <= start || end - start > 8) {
        return null;
    }
    let value = 0;
    for (let i = start; i < end; i++) {
        value = value * 256 + bytes[i];
    }
    return Number.isFinite(value) ? value : null;
}

function readEbmlFloat(bytes: Uint8Array, start: number, end: number): number | null {
    const length = end - start;
    if (length !== 4 && length !== 8) {
        return null;
    }
    const view = new DataView(bytes.buffer, bytes.byteOffset + start, length);
    const value = length === 4 ? view.getFloat32(0) : view.getFloat64(0);
    return Number.isFinite(value) ? value : null;
}
