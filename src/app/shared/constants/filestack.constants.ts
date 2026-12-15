export type SupportedFileType =
    'image/png' | 'image/jpeg' | 'image/jpg' | 'video/mp4' | 'video/webm';

/**
 * Characters Filestack's upload pipeline can round-trip through an S3 key. A filename with
 * anything outside this set (e.g. a comma) is rejected by
 * {@link FilestackUploadService.validateFile} and auto-corrected by its sanitizer before upload,
 * rather than failing an otherwise-valid file over an OS-generated name. Kept as two identical
 * patterns - a global one for `replace`, a non-global one for `test` - so a stateful `lastIndex`
 * from the `g` flag never leaks between repeated `test` calls.
 */
export const VALID_FILENAME_REGEXP: RegExp = /[^a-zA-Z0-9._\-\s()']/;

/** Same as {@link VALID_FILENAME_REGEXP} but with the global flag. */
export const VALID_FILENAME_REGEXP_GLOBAL: RegExp = /[^a-zA-Z0-9._\-\s()']/g;

/**
 * Number of file parts uploaded in parallel by the Filestack SDK.
 * The SDK default is 3; raising it to 6 better saturates fast connections for large videos.
 */
export const FILESTACK_UPLOAD_CONCURRENCY: number = 6;

/**
 * Size (bytes) of each multipart upload chunk. Larger parts mean fewer round-trips/overhead on
 * big files. 8 MB is a good balance (Filestack minimum is 5 MB) without excessive memory use.
 */
export const FILESTACK_UPLOAD_PART_SIZE_BYTES: number = 8 * 1024 * 1024; // 8 MB

/**
 * Maximum number of files uploaded concurrently per batch.
 * Unbounded `Promise.all` makes many large videos contend for bandwidth so each feels slow;
 * a small cap lets individual files finish (and start converting) sooner.
 */
export const FILESTACK_MAX_CONCURRENT_UPLOADS: number = 3;

/** Source width above this triggers downscale (1080p threshold) */
export const DOWNSCALE_SOURCE_MAX_WIDTH: number = 1920;

/** Source height above this triggers downscale (1080p threshold) */
export const DOWNSCALE_SOURCE_MAX_HEIGHT: number = 1080;

/** Maximum width for 1080p downscale output */
export const DOWNSCALE_TARGET_MAX_WIDTH: number = 1920;

/** Maximum height for 1080p downscale output */
export const DOWNSCALE_TARGET_MAX_HEIGHT: number = 1080;

/** Minimum longest edge (px) to classify source video as 4K */
export const VIDEO_QUALITY_4K_MIN_DIMENSION: number = 3840;

/** Exact 4K UHD frame size a source must match to qualify for the 4K/HEVC classification below */
export const FOUR_K_RESOLUTION: Readonly<{ width: number; height: number }> = {
    width: 3840,
    height: 2160,
} as const;

/** Average bitrate (kbps) a 4K source must stay under to qualify — absurdly bloated outliers don't */
export const FOUR_K_MAX_AVERAGE_BITRATE_KBPS: number = 100_000; // 100 Mbps

/** Frame rates (rounded) a 4K source must match — includes NTSC's 59.94fps rounded down to 59 */
export const FOUR_K_VALID_FRAME_RATES: ReadonlyArray<number> = [24, 30, 45, 59, 60] as const;

/** ISO BMFF sample-entry fourccs that identify HEVC / H.265 (`hvc1` — non-parameter-set-in-band, `hev1` — in-band) */
export const HEVC_CODEC_FOURCCS: ReadonlyArray<string> = ['hvc1', 'hev1'] as const;

/** ISO BMFF sample-entry fourccs that identify H.264 / AVC (`avc1` — out-of-band, `avc3` — in-band) */
export const H264_CODEC_FOURCCS: ReadonlyArray<string> = ['avc1', 'avc3'] as const;

/**
 * Largest frame (either orientation) still targeted at H.264. Anything above it goes to H.265 —
 * the Pi's H.264 hardware decoder tops out at 1080p, while WebM (VP8/VP9) is software-decoded
 * and the first thing to stutter when the Pi is busy.
 */
export const H264_MAX_RESOLUTION: Readonly<{ width: number; height: number }> = {
    width: 1920,
    height: 1080,
} as const;

/** Filestack preset for H.264 MP4 output — sources at or below {@link H264_MAX_RESOLUTION} */
export const H264_VIDEO_PRESET: string = 'h264';

/**
 * Filestack preset used purely as the H.265/HEVC video codec — sources above
 * {@link H264_MAX_RESOLUTION}.
 *
 * @remarks
 * Filestack has no codec-only HEVC preset — `h265.4K` is the only one, and it carries a 4K
 * profile. Callers send the source's own width/height plus `upscale:false` so it changes the
 * codec only, never the resolution.
 */
export const HEVC_VIDEO_PRESET: string = 'h265.4K';

/**
 * Filestack preset that renders a poster frame (JPG) from a video without transcoding it.
 *
 * @remarks
 * A video's poster normally falls out of its transcode — the `.jpg` sibling key every caller
 * derives via `deriveVideoThumbnailUrl` is written by that job. A source that skips conversion
 * (already on its target codec) produces no such job, so the poster has to be asked for on its
 * own or the derived URL 404s forever.
 */
export const VIDEO_THUMBNAIL_PRESET: string = 'thumbnail';

/** Provider recorded under `metadata.upload` on every content record */
export const FILESTACK_UPLOAD_PROVIDER: string = 'filestack';

/** Delay between checks for the poster of a video that skipped conversion */
export const POSTER_POLL_INTERVAL_MS: number = 3000;

/** Checks before a missing poster stops holding its tile (5 minutes) */
export const POSTER_POLL_MAX_ATTEMPTS: number = 100;

/** Width, in pixels, of the Filestack rendition a grid tile loads, roughly double the widest tile */
export const FILESTACK_TILE_THUMBNAIL_WIDTH: number = 400;

/** Max width for uploaded images */
export const IMAGE_UPLOAD_MAX_WIDTH: number = 1280;

/** Max height for uploaded images */
export const IMAGE_UPLOAD_MAX_HEIGHT: number = 720;

/**
 * Images at or above this size (bytes) are re-encoded for upload even when already within 720p bounds.
 * Catches dense camera originals and uncompressed PNGs that are dimensionally small but very heavy.
 */
export const IMAGE_UPLOAD_DOWNSCALE_MIN_BYTES: number = 5 * 1024 * 1024; // 5 MB

/** JPEG encoder quality when preparing images for upload */
export const IMAGE_UPLOAD_JPEG_QUALITY: number = 0.88;
