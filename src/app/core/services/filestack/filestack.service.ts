/** Angular Imports */
import { isPlatformBrowser } from '@angular/common';
import { Injectable, PLATFORM_ID, inject } from '@angular/core';

/** Third Party Imports */
import { UploadConfig, UploadFile } from '@ntv360/component-pantry';
import { Observable, of } from 'rxjs';

/** Core Imports */
import { EnvironmentService } from '@core';
import { createMockFilestackClient } from '@core/mocks/mock-filestack';

/** Shared Imports */
import {
    FILESTACK_TILE_THUMBNAIL_WIDTH,
    FILESTACK_UPLOAD_CONCURRENCY,
    FILESTACK_UPLOAD_PART_SIZE_BYTES,
    FILESTACK_UPLOAD_PROVIDER,
    FOUR_K_MAX_AVERAGE_BITRATE_KBPS,
    FOUR_K_RESOLUTION,
    FOUR_K_VALID_FRAME_RATES,
    H264_CODEC_FOURCCS,
    H264_MAX_RESOLUTION,
    H264_VIDEO_PRESET,
    HEVC_CODEC_FOURCCS,
    HEVC_VIDEO_PRESET,
    IMAGE_UPLOAD_DOWNSCALE_MIN_BYTES,
    IMAGE_UPLOAD_JPEG_QUALITY,
    IMAGE_UPLOAD_MAX_HEIGHT,
    IMAGE_UPLOAD_MAX_WIDTH,
    SupportedFileType,
    VALID_FILENAME_REGEXP,
    VALID_FILENAME_REGEXP_GLOBAL,
    VIDEO_THUMBNAIL_PRESET,
} from '@shared/constants/filestack.constants';
import { FileUploadResponse } from '@shared/interfaces';
import {
    Logger,
    deriveVideoThumbnailUrl,
    getBaseFilename,
    getFileExtension,
    getMediaType,
    hasRequiredContainerVideoProperties,
    probeContainerVideoMetadata,
    toMediaThumbnailUrl,
} from '@shared/utils';

/** Fields consumed off a filestack-js upload result — the SDK itself types `client.upload()` as `Promise<any>` */
interface FilestackUploadResult {
    url: string;
    handle?: string;
    key: string;
}

/** Cancel token passed to `client.upload()` — the SDK types this param as `any`; only `.cancel` is used here */
export interface FilestackCancelToken {
    cancel?: () => void;
}

/** Response body from the Filestack `video_convert` CDN endpoint */
interface FilestackVideoConvertResponse {
    uuid?: string;
}

/** MIME types eligible for the client-side 720p downscale before upload */
type SupportedUploadImageMime = 'image/png' | 'image/jpeg' | 'image/jpg';

/** The one Filestack SDK surface `uploadContentFile` needs — the SDK types `upload()` as `Promise<any>` */
interface FilestackUploadClient {
    upload: (
        file: File,
        options: Record<string, unknown>,
        storeOptions: Record<string, unknown>,
        token: FilestackCancelToken,
    ) => Promise<unknown>;
}

/**
 * OS-style video properties read from container metadata, mirroring what Windows shows under
 * Details → Video. Null means the value could not be resolved from the container.
 */
export interface LocalVideoProperties {
    lengthSeconds: number | null;
    frameWidth: number | null;
    frameHeight: number | null;
    dataRateKbps: number | null;
    totalBitrateKbps: number | null;
    frameRate: number | null;
    /** Codec fourcc read from the container (`hvc1`/`hev1` for HEVC), or null when unreadable */
    codec: string | null;
}

/** How a local video is classified, and which codec its Filestack transcode targets */
export interface VideoConversionProfile {
    /** Exact 4K UHD profile — informational metadata flag only */
    isFourK: boolean;
    /** Filestack preset for the target codec: H.264 at or below 1080p, H.265 above */
    preset: string;
    /** True when the source is already on its target codec, so no transcode is needed */
    skipConversion: boolean;
}

/** Where an upload landed */
export interface UploadLocation {
    /** Filestack handle, needed to start a poster or conversion */
    handle?: string;
    /** Filestack storage key, needed to start a poster or conversion */
    key?: string;
    /** URL the content record points at */
    url: string;
}

/** Content-record fields from {@link FilestackUploadService.processUploadedFile} */
export interface ProcessedUpload {
    /** Whether the file is a video */
    isVideo: boolean;
    /** False only while a conversion is running */
    isConverted: boolean;
    /** Poster for a video, the file itself for an image */
    thumbnail: string;
    /** Duration in seconds; 0 for images */
    duration: number;
    /** Stringified `{ uuid?, upload, resolution?, isFourK? }` */
    metadata: string;
    /** Conversion uuid, only when a conversion started */
    conversionUuid?: string;
    /** True when the poster is still being generated for a skipped conversion */
    isPosterPending: boolean;
}

/** Extensions each supported MIME type is allowed to carry */
const MIME_TYPE_EXTENSIONS: Record<string, string[]> = {
    'image/png': ['png'],
    'image/jpeg': ['jpg', 'jpeg'],
    'image/jpg': ['jpg', 'jpeg'],
    'video/mp4': ['mp4'],
    'video/webm': ['webm'],
};

@Injectable({ providedIn: 'root' })
export class FilestackUploadService {
    private readonly _platformId = inject(PLATFORM_ID);
    private readonly _env = inject(EnvironmentService);

    /** In-memory registry of conversion uuid → Filestack file handle */
    private readonly conversionHandles = new Map<string, string>();

    /** MIME types accepted for channel content upload */
    public readonly supportedTypes: SupportedFileType[] = [
        'image/png',
        'image/jpeg',
        'image/jpg',
        'video/mp4',
        'video/webm',
    ];

    /** Lazily initialized Filestack SDK client, browser-only */
    private _contentUploadClient: FilestackUploadClient | null = null;

    /** Filestack API key from the SSR-injected app config */
    private get _apiKey(): string {
        return this._env.config.filestack.apiKey ?? '';
    }

    /** S3 bucket from the SSR-injected app config */
    private get _bucket(): string {
        return this._env.config.s3.bucketName ?? '';
    }

    /** S3 region from the SSR-injected app config */
    private get _region(): string {
        return this._env.config.s3.region ?? '';
    }

    /**
     * @public
     * @description Remembers the Filestack handle backing a conversion uuid so later progress
     * polls don't have to re-derive it from metadata or asset URLs.
     * @param uuid - The conversion uuid
     * @param handle - The Filestack file handle
     * @returns void
     */
    public registerConversionHandle(uuid: string, handle: string): void {
        if (!uuid || !handle) return;
        this.conversionHandles.set(uuid, handle);
    }

    /**
     * @public
     * @description Looks up a previously registered Filestack handle for a conversion uuid.
     * @param uuid - The conversion uuid
     * @returns The handle, or undefined when not registered
     */
    public getConversionHandle(uuid: string): string | undefined {
        return this.conversionHandles.get(uuid);
    }

    /**
     * @public
     * @description Whether a Filestack API key is present in the SSR-injected app config.
     * @returns True when uploads can be attempted.
     */
    public isConfigured(): boolean {
        return this._apiKey.length > 0;
    }

    /**
     * @public
     * @description Whether the file's MIME type is one this app accepts for channel content.
     * @param file - The file to check
     * @returns True when the MIME type is supported
     */
    public isFileTypeSupported(file: File): boolean {
        return this.supportedTypes.includes(file.type as SupportedFileType);
    }

    /**
     * @public
     * @description Validates a file's name, MIME type, and extension before upload.
     * @param file - The file to validate
     * @returns `{ error: null }` when valid, otherwise the reason it was rejected
     */
    public validateFile(file: File): { error: string | null } {
        if (file.name.length >= 255)
            return { error: 'Filename exceeds the maximum length of 255 characters.' };

        if (VALID_FILENAME_REGEXP.test(file.name))
            return { error: 'Invalid filename. Remove special characters.' };

        if (!this.isFileTypeSupported(file)) {
            return {
                error: `File type ${file.type || 'unknown'} is not supported. Supported types: PNG, JPEG, JPG, MP4, WEBM`,
            };
        }

        // Extension must agree with the MIME type — blocks fake extensions like malware.exe.mp4
        const extension = file.name.split('.').pop()?.toLowerCase() || '';
        const allowedExtensions = MIME_TYPE_EXTENSIONS[file.type];
        if (allowedExtensions && !allowedExtensions.includes(extension)) {
            return {
                error: `File extension (.${extension}) does not match file type (${file.type}). This may indicate a security issue.`,
            };
        }

        return { error: null };
    }

    /**
     * @private
     * @description Rewrites a filename stem so it passes {@link validateFile}'s character check,
     * replacing anything outside the allowed set with a hyphen.
     * @remarks
     * OS- or tool-generated filenames routinely carry characters (commas, colons, etc.) that have
     * no bearing on the file's content and that the user never chose and cannot edit - a `File`
     * object's `name` is read-only. Rejecting the whole upload over this is a dead end for the
     * user; stripping it here and re-validating lets an otherwise-valid file through.
     * @param fileName - Original filename, with extension
     * @returns Sanitized filename, with its original extension preserved
     */
    private sanitizeFileName(fileName: string): string {
        const extension = getFileExtension(fileName);
        const stem = getBaseFilename(fileName);
        const sanitizedStem = stem.replace(VALID_FILENAME_REGEXP_GLOBAL, '-').trim() || 'file';
        return extension ? `${sanitizedStem}.${extension}` : sanitizedStem;
    }

    /**
     * @private
     * @description Returns the file as-is when its name already passes {@link validateFile}'s
     * character check, otherwise a copy carrying a {@link sanitizeFileName sanitized} name.
     * @param file - File about to be validated/uploaded
     * @returns The original file, or a renamed copy of it
     */
    private withValidFileName(file: File): File {
        if (!VALID_FILENAME_REGEXP.test(file.name)) return file;

        const sanitizedName = this.sanitizeFileName(file.name);
        return new File([file], sanitizedName, {
            type: file.type,
            lastModified: file.lastModified,
        });
    }

    /**
     * @public
     * @description Whether the file is a PNG / JPEG / JPG eligible for pre-upload downscale.
     * @param file - The file to check
     * @returns True for supported upload images
     */
    public isSupportedUploadImage(file: File): boolean {
        return this.resolveSupportedUploadImageMime(file) !== null;
    }

    /**
     * @public
     * @description Reads pixel dimensions from a local image file.
     * @param file - Image file
     * @returns Width and height, or null when unavailable
     */
    public async readImageDimensions(
        file: File,
    ): Promise<{ width: number; height: number } | null> {
        if (!isPlatformBrowser(this._platformId) || !this.isSupportedUploadImage(file)) {
            return null;
        }

        try {
            const bitmap = await createImageBitmap(file);
            try {
                return { width: bitmap.width, height: bitmap.height };
            } finally {
                bitmap.close();
            }
        } catch {
            return this.readImageDimensionsViaElement(file);
        }
    }

    /**
     * @public
     * @description Whether an image should be downscaled or re-encoded before upload.
     * @param file - Image file
     * @param dimensions - Optional pre-read dimensions
     * @returns True when the image exceeds 720p bounds or is very large on disk
     */
    public shouldDownscaleImageForUpload(
        file: File,
        dimensions?: { width: number; height: number } | null,
    ): boolean {
        if (!this.isSupportedUploadImage(file)) {
            return false;
        }

        if (dimensions && dimensions.width > 0 && dimensions.height > 0) {
            const fitted = this.fitWithinBounds(
                dimensions.width,
                dimensions.height,
                IMAGE_UPLOAD_MAX_WIDTH,
                IMAGE_UPLOAD_MAX_HEIGHT,
            );
            if (fitted.width !== dimensions.width || fitted.height !== dimensions.height) {
                return true;
            }
        }

        return file.size >= IMAGE_UPLOAD_DOWNSCALE_MIN_BYTES;
    }

    /**
     * @public
     * @description Downscales or re-encodes large images to fit within 720p bounds before upload.
     * @param file - Original image file
     * @returns Downscaled file, or the original when no preparation is needed
     */
    public async prepareImageForUpload(file: File): Promise<File> {
        if (!isPlatformBrowser(this._platformId) || !this.isSupportedUploadImage(file)) {
            return file;
        }

        try {
            const dimensions = await this.readImageDimensions(file);
            if (!this.shouldDownscaleImageForUpload(file, dimensions)) {
                return file;
            }

            return await this.downscaleImageForUpload(file, dimensions);
        } catch {
            return file;
        }
    }

    /**
     * @public
     * @description Uploads one content file straight through the Filestack SDK, emitting the raw
     * handle/key the channel-content create call needs. Unlike {@link uploadFile} (which resolves
     * CDN/S3 URLs for avatar-style uploads) this returns the full Filestack result and can be
     * cancelled by unsubscribing.
     * @param file - File to upload
     * @param onProgress - Optional 0–100 progress callback
     * @param options - `skipImagePrepare` bypasses the client-side image downscale. `fileName`
     * uploads under that name instead of the raw `File.name` - e.g. the display name a caller
     * already shows the user in a preview, so the uploaded S3 key matches what they see instead
     * of being independently re-derived from the (possibly messier) original filename.
     * @returns Observable emitting a single upload response
     */
    public uploadContentFile(
        file: File,
        onProgress?: (progress: number) => void,
        options?: { skipImagePrepare?: boolean; fileName?: string },
    ): Observable<FileUploadResponse> {
        const skipImagePrepare = options?.skipImagePrepare === true;

        if (!isPlatformBrowser(this._platformId)) {
            return of({
                success: false,
                error: 'File upload can only be performed in browser environment',
            });
        }

        const renamedFile =
            options?.fileName && options.fileName !== file.name
                ? new File([file], options.fileName, {
                      type: file.type,
                      lastModified: file.lastModified,
                  })
                : file;

        const uploadFile = this.withValidFileName(renamedFile);
        const validation = this.validateFile(uploadFile);
        if (validation.error) {
            return of({ success: false, error: validation.error });
        }

        return new Observable<FileUploadResponse>((observer) => {
            const token: FilestackCancelToken = {};
            let isAborted = false;

            const startUpload = async (): Promise<void> => {
                try {
                    const client = await this.getContentUploadClient();
                    if (isAborted) return;

                    const fileForUpload =
                        !skipImagePrepare && this.isSupportedUploadImage(uploadFile)
                            ? await this.prepareImageForUpload(uploadFile)
                            : uploadFile;

                    const result = (await client.upload(
                        fileForUpload,
                        {
                            // Tuned for throughput on large videos: more parallel parts and
                            // larger chunks than the SDK defaults (concurrency 3 / ~6 MB parts).
                            concurrency: FILESTACK_UPLOAD_CONCURRENCY,
                            partSize: FILESTACK_UPLOAD_PART_SIZE_BYTES,
                            onProgress: (evt: Record<string, unknown>) => {
                                if (isAborted || !onProgress) return;
                                const progress = this.readUploadProgress(evt);
                                if (progress === null) return;
                                try {
                                    onProgress(progress);
                                } catch {
                                    // Progress callbacks must never break the upload
                                }
                            },
                        },
                        // Only pin the store when both values are configured — an empty
                        // container makes the SDK reject the upload outright.
                        this._bucket && this._region
                            ? { container: this._bucket, region: this._region }
                            : {},
                        token,
                    )) as Record<string, unknown>;

                    if (isAborted) return;

                    observer.next({
                        success: true,
                        url: String(result['url'] ?? ''),
                        filename: String(result['filename'] || result['name'] || uploadFile.name),
                        size: Number(result['size'] || fileForUpload.size),
                        type: String(result['mimetype'] || result['type'] || fileForUpload.type),
                        handle: String(result['handle'] ?? ''),
                        key: String(result['key'] ?? ''),
                    });
                    observer.complete();
                } catch (error: unknown) {
                    if (isAborted) return;
                    observer.error(error);
                }
            };

            startUpload();

            return () => {
                isAborted = true;
                token.cancel?.();
            };
        });
    }

    /**
     * @public
     * @description Reads width, height, and duration from a local video file in one pass.
     * @remarks One `<video>` element exposes all three, so the file is only loaded once.
     * @param file - Video file
     * @returns Metadata, or null when unavailable
     */
    public getVideoMetadata(
        file: File,
    ): Promise<{ width: number; height: number; duration: number } | null> {
        return new Promise((resolve) => {
            if (!file.type.startsWith('video/') || !isPlatformBrowser(this._platformId)) {
                resolve(null);
                return;
            }

            const video = document.createElement('video');
            video.preload = 'metadata';
            video.muted = true;
            video.playsInline = true;

            const cleanup = (): void => {
                window.URL.revokeObjectURL(video.src);
                video.removeAttribute('src');
                video.load();
            };

            video.onloadedmetadata = () => {
                const width = video.videoWidth;
                const height = video.videoHeight;
                const duration = Math.round(video.duration || 0);
                cleanup();
                resolve(width > 0 && height > 0 ? { width, height, duration } : null);
            };

            video.onerror = () => {
                cleanup();
                resolve(null);
            };

            video.src = URL.createObjectURL(file);
        });
    }

    /**
     * @public
     * @description Whether a file is treated as upload video, by MIME type or extension.
     * @param file - Selected file
     * @returns True when the file should be inspected as video content
     */
    public isUploadVideoFile(file: File): boolean {
        if (file.type.startsWith('video/')) {
            return true;
        }

        const extension = file.name.split('.').pop()?.toLowerCase() ?? '';
        return extension === 'mp4' || extension === 'webm' || extension === 'mov';
    }

    /**
     * @public
     * @description Inspects OS-style video properties used to accept or reject an upload.
     * @remarks Acceptance is driven only by container-authored metadata (MP4/MOV moov, WebM EBML)
     * — the same source Windows Details → Video uses. Browser decoding is deliberately not used,
     * so files with empty container metadata reject deterministically.
     * @param file - Local video file selected for upload
     * @returns Property bag; null fields mean the value could not be resolved
     */
    public async inspectLocalVideoProperties(file: File): Promise<LocalVideoProperties> {
        const empty: LocalVideoProperties = {
            lengthSeconds: null,
            frameWidth: null,
            frameHeight: null,
            dataRateKbps: null,
            totalBitrateKbps: null,
            frameRate: null,
            codec: null,
        };

        if (!this.isUploadVideoFile(file) || !isPlatformBrowser(this._platformId)) {
            return empty;
        }

        if (file.size <= 0) {
            return empty;
        }

        let container;
        try {
            container = await probeContainerVideoMetadata(file);
        } catch {
            return empty;
        }

        // Fail closed: missing Length / Frame width / Frame height / Frame rate in the container
        if (!hasRequiredContainerVideoProperties(container)) {
            return empty;
        }

        const lengthSeconds = container.lengthSeconds as number;
        const frameWidth = container.frameWidth as number;
        const frameHeight = container.frameHeight as number;
        const frameRate = container.frameRate as number;

        const bitrateKbps = (file.size * 8) / lengthSeconds / 1000;
        if (!Number.isFinite(bitrateKbps) || bitrateKbps <= 0) {
            return empty;
        }

        return {
            lengthSeconds,
            frameWidth,
            frameHeight,
            dataRateKbps: bitrateKbps,
            totalBitrateKbps: bitrateKbps,
            frameRate,
            codec: container.codec,
        };
    }

    /**
     * @private
     * @description Classifies a local video by resolution and codec, which together decide how
     * (or whether) it is transcoded.
     *
     * @remarks
     * Above {@link H264_MAX_RESOLUTION} (either orientation) targets H.265; at or below it
     * targets H.264. A source whose container codec already matches its target skips the
     * transcode. Unreadable dimensions fall back to H.265, which never upscales and is safe at
     * any size.
     *
     * `isFourK` requires an exact 3840×2160 frame size, an average bitrate under
     * {@link FOUR_K_MAX_AVERAGE_BITRATE_KBPS}, and a frame rate in
     * {@link FOUR_K_VALID_FRAME_RATES} (rounded, so 59.94fps counts as 59). It only flags
     * metadata — it no longer affects the codec choice.
     *
     * @param properties - The video's container properties
     * @param dimensions - Frame size, container first, or null when unreadable
     * @returns The video's conversion profile
     */
    private decideHowToConvertVideo(
        properties: LocalVideoProperties,
        dimensions: { width: number; height: number } | null,
    ): VideoConversionProfile {
        const codec = properties.codec;

        const fitsH264 =
            dimensions != null &&
            this.fitsWithin(dimensions, H264_MAX_RESOLUTION.width, H264_MAX_RESOLUTION.height);

        const targetFourccs = fitsH264 ? H264_CODEC_FOURCCS : HEVC_CODEC_FOURCCS;
        const skipConversion = codec != null && targetFourccs.includes(codec);

        const matchesResolution =
            properties.frameWidth === FOUR_K_RESOLUTION.width &&
            properties.frameHeight === FOUR_K_RESOLUTION.height;

        const matchesBitrate =
            properties.totalBitrateKbps != null &&
            properties.totalBitrateKbps < FOUR_K_MAX_AVERAGE_BITRATE_KBPS;

        const matchesFrameRate =
            properties.frameRate != null &&
            (FOUR_K_VALID_FRAME_RATES as readonly number[]).includes(
                Math.round(properties.frameRate),
            );

        return {
            isFourK: matchesResolution && matchesBitrate && matchesFrameRate,
            preset: fitsH264 ? H264_VIDEO_PRESET : HEVC_VIDEO_PRESET,
            skipConversion,
        };
    }

    /**
     * @private
     * @description Whether a frame fits within max bounds in either orientation, so a portrait
     * 1080×1920 source counts the same as landscape 1920×1080.
     * @param dimensions - Source frame width and height in pixels
     * @param maxWidth - Maximum landscape width in pixels
     * @param maxHeight - Maximum landscape height in pixels
     * @returns True when the frame fits the bounds in either orientation
     */
    private fitsWithin(
        dimensions: { width: number; height: number },
        maxWidth: number,
        maxHeight: number,
    ): boolean {
        const { width, height } = dimensions;
        return (
            (width <= maxWidth && height <= maxHeight) || (width <= maxHeight && height <= maxWidth)
        );
    }

    /**
     * @public
     * @description Starts a just-uploaded video's poster or conversion and returns the
     * content-record fields every upload path saves.
     * @param file - The original local file
     * @param source - Where the upload landed
     * @returns The fields to spread into the content record
     */
    public async processUploadedFile(file: File, source: UploadLocation): Promise<ProcessedUpload> {
        const upload = { provider: FILESTACK_UPLOAD_PROVIDER, handleId: source.handle ?? '' };

        if (getMediaType(file) !== 'video') {
            return {
                isVideo: false,
                isConverted: true,
                thumbnail: source.url,
                duration: 0,
                metadata: JSON.stringify({ upload }),
                isPosterPending: false,
            };
        }

        // Browser and container reads fill in each other's gaps — the API needs a resolution
        const [playback, properties] = await Promise.all([
            this.getVideoMetadata(file),
            this.inspectLocalVideoProperties(file),
        ]);
        const containerDimensions =
            properties.frameWidth && properties.frameHeight
                ? { width: properties.frameWidth, height: properties.frameHeight }
                : null;
        const profile = this.decideHowToConvertVideo(properties, containerDimensions ?? playback);

        const { handle, key } = source;
        const canTrigger = !!handle && !!key;
        let conversionUuid: string | undefined;
        if (handle && key) {
            if (profile.skipConversion) await this.generateVideoThumbnail(handle, key);
            else conversionUuid = await this.convertVideo(handle, key, profile.preset, playback);
        }

        const resolution = playback ?? containerDimensions;

        return {
            isVideo: true,
            isConverted: !conversionUuid,
            thumbnail: deriveVideoThumbnailUrl(source.url),
            duration: Math.floor(playback?.duration ?? properties.lengthSeconds ?? 0),
            metadata: JSON.stringify({
                ...(conversionUuid ? { uuid: conversionUuid } : {}),
                upload,
                ...(resolution ? { resolution: `${resolution.width}x${resolution.height}` } : {}),
                ...(profile.isFourK ? { isFourK: true } : {}),
            }),
            conversionUuid,
            isPosterPending: canTrigger && profile.skipConversion,
        };
    }

    /**
     * @private
     * @description Renders a poster frame for an uploaded video without transcoding it, writing
     * it to the `.jpg` sibling key callers derive from the video URL.
     *
     * @remarks
     * Only needed for a video that skips conversion (already on its target codec) — every other
     * video gets its poster as a by-product of its own transcode. Fire-and-forget: the JPG lands
     * via Filestack's webhook like any other job, so the tile shows its placeholder until then.
     * The returned uuid is deliberately not registered for progress polling — this job is not a conversion, and
     * surfacing it as one would put the content back into a "Converting" state it already left.
     *
     * @param handle - Filestack handle of the uploaded video
     * @param key - Filestack storage key, whose basename the poster is written under
     * @returns The job uuid, or undefined when triggering it failed
     */
    private async generateVideoThumbnail(handle: string, key: string): Promise<string | undefined> {
        const apiKey = this._env.config.filestack.apiKey;
        if (!apiKey || !handle || !key || !isPlatformBrowser(this._platformId)) return undefined;

        try {
            const lastDot = key.lastIndexOf('.');
            const filename = lastDot > 0 ? key.substring(0, lastDot) : key;

            const thumbnailUrl = `https://cdn.filestackcontent.com/${apiKey}/video_convert=preset:${VIDEO_THUMBNAIL_PRESET},filename:${filename}/${handle}`;

            const response = await fetch(thumbnailUrl);
            const result: FilestackVideoConvertResponse = await response.json();

            return response.ok ? result.uuid : undefined;
        } catch (error: unknown) {
            Logger.error('FilestackUploadService', 'video thumbnail trigger failed', error);
            return undefined;
        }
    }

    /**
     * @public
     * @description Builds the direct S3 object URL for an uploaded Filestack key.
     * @param key - The Filestack storage key
     * @returns The S3 URL
     */
    public getS3UrlFromKey(key: string): string {
        return `https://${this._bucket}.s3.${this._region}.amazonaws.com/${key}`;
    }

    /**
     * Swaps the unresized original of an image for a rendition sized to a grid tile.
     *
     * @remarks A `cdn.filestackcontent.com/{handle}` URL is resized by Filestack itself. An S3 object
     * goes through the BFF thumbnail route, which resizes it and falls back to the original when it
     * cannot, so the tile always shows the image. Only call it for images: a video cannot be resized
     * into a picture.
     *
     * @param url - The image URL a tile would otherwise load.
     * @returns The resized URL, or the input unchanged when it is empty, a GIF, or neither a Filestack
     * CDN nor a media bucket URL.
     */
    public resizeThumbnailUrl(url: string): string {
        if (!url || /\.gif(?:$|\?)/i.test(url)) return url;

        const cdnHandle = /^https:\/\/cdn\.filestackcontent\.com\/([A-Za-z0-9]{20})(?:\?.*)?$/.exec(
            url,
        )?.[1];
        if (cdnHandle) {
            return `https://cdn.filestackcontent.com/resize=width:${FILESTACK_TILE_THUMBNAIL_WIDTH},fit:max/${cdnHandle}`;
        }

        return toMediaThumbnailUrl(url, FILESTACK_TILE_THUMBNAIL_WIDTH);
    }

    /**
     * @private
     * @description Resolves PNG / JPEG / JPG from the MIME type, falling back to the extension.
     */
    private resolveSupportedUploadImageMime(file: File): SupportedUploadImageMime | null {
        if (file.type === 'image/png' || file.type === 'image/jpeg' || file.type === 'image/jpg') {
            return file.type;
        }

        const extension = file.name.split('.').pop()?.toLowerCase() ?? '';
        if (extension === 'png') return 'image/png';
        if (extension === 'jpg') return 'image/jpg';
        if (extension === 'jpeg') return 'image/jpeg';

        return null;
    }

    /**
     * @private
     * @description Ensures the filename extension matches the output MIME type after re-encode.
     */
    private ensureUploadImageFilename(filename: string, mime: SupportedUploadImageMime): string {
        const lastDot = filename.lastIndexOf('.');
        const baseName = lastDot === -1 ? filename : filename.substring(0, lastDot);
        const extension = mime === 'image/png' ? 'png' : mime === 'image/jpg' ? 'jpg' : 'jpeg';

        return `${baseName}.${extension}`;
    }

    /**
     * @private
     * @description Whether the MIME type uses JPEG compression (jpg or jpeg).
     */
    private isJpegUploadMime(mime: string): boolean {
        return mime === 'image/jpeg' || mime === 'image/jpg';
    }

    /**
     * @private
     * @description Encodes an image to fit within the 720p image-upload bounds.
     */
    private async downscaleImageForUpload(
        file: File,
        dimensions?: { width: number; height: number } | null,
    ): Promise<File> {
        let targetWidth = IMAGE_UPLOAD_MAX_WIDTH;
        let targetHeight = IMAGE_UPLOAD_MAX_HEIGHT;

        if (dimensions && dimensions.width > 0 && dimensions.height > 0) {
            const fitted = this.fitWithinBounds(
                dimensions.width,
                dimensions.height,
                IMAGE_UPLOAD_MAX_WIDTH,
                IMAGE_UPLOAD_MAX_HEIGHT,
            );
            targetWidth = fitted.width;
            targetHeight = fitted.height;
        }

        const outputType = this.resolveSupportedUploadImageMime(file) ?? 'image/jpeg';
        const outputFilename = this.ensureUploadImageFilename(file.name, outputType);
        const resizeQuality =
            file.size >= IMAGE_UPLOAD_DOWNSCALE_MIN_BYTES ? ('medium' as const) : ('high' as const);

        try {
            const bitmap = await createImageBitmap(file, {
                resizeWidth: targetWidth,
                resizeHeight: targetHeight,
                resizeQuality,
            });

            try {
                const blob = await this.encodeImageBitmap(bitmap, outputType);
                if (!blob) return file;

                return new File([blob], outputFilename, {
                    type: outputType,
                    lastModified: Date.now(),
                });
            } finally {
                bitmap.close();
            }
        } catch {
            return this.downscaleImageForUploadViaCanvas(
                file,
                targetWidth,
                targetHeight,
                outputType,
            );
        }
    }

    /**
     * @private
     * @description Fallback image downscale when `createImageBitmap` resize is unavailable.
     */
    private async downscaleImageForUploadViaCanvas(
        file: File,
        maxWidth: number,
        maxHeight: number,
        outputType: SupportedUploadImageMime,
    ): Promise<File> {
        const sourceUrl = URL.createObjectURL(file);

        try {
            const img = await this.loadImageElement(sourceUrl);
            const fitted = this.fitWithinBounds(
                img.naturalWidth,
                img.naturalHeight,
                maxWidth,
                maxHeight,
            );

            const canvas = document.createElement('canvas');
            canvas.width = fitted.width;
            canvas.height = fitted.height;
            const ctx = canvas.getContext('2d');
            if (!ctx) return file;

            ctx.drawImage(img, 0, 0, fitted.width, fitted.height);
            const blob = await this.canvasToBlob(canvas, outputType);
            if (!blob) return file;

            return new File([blob], this.ensureUploadImageFilename(file.name, outputType), {
                type: outputType,
                lastModified: Date.now(),
            });
        } catch {
            return file;
        } finally {
            URL.revokeObjectURL(sourceUrl);
        }
    }

    /**
     * @private
     * @description Reads image dimensions via `HTMLImageElement` when `createImageBitmap` fails.
     */
    private readImageDimensionsViaElement(
        file: File,
    ): Promise<{ width: number; height: number } | null> {
        const sourceUrl = URL.createObjectURL(file);

        return this.loadImageElement(sourceUrl)
            .then((img) => ({ width: img.naturalWidth, height: img.naturalHeight }))
            .catch(() => null)
            .finally(() => {
                URL.revokeObjectURL(sourceUrl);
            });
    }

    /**
     * @private
     * @description Encodes an `ImageBitmap` to a Blob for upload.
     */
    private encodeImageBitmap(
        bitmap: ImageBitmap,
        mimeType: SupportedUploadImageMime,
    ): Promise<Blob | null> {
        const canvas = document.createElement('canvas');
        canvas.width = bitmap.width;
        canvas.height = bitmap.height;
        const ctx = canvas.getContext('2d');
        if (!ctx) {
            return Promise.resolve(null);
        }

        ctx.drawImage(bitmap, 0, 0);
        return this.canvasToBlob(canvas, mimeType);
    }

    /**
     * @private
     * @description Promisified `canvas.toBlob` with upload-quality JPEG encoding.
     */
    private canvasToBlob(
        canvas: HTMLCanvasElement,
        mimeType: SupportedUploadImageMime,
    ): Promise<Blob | null> {
        return new Promise((resolve) => {
            canvas.toBlob(
                (blob) => {
                    resolve(blob);
                },
                mimeType,
                this.isJpegUploadMime(mimeType) ? IMAGE_UPLOAD_JPEG_QUALITY : undefined,
            );
        });
    }

    /**
     * @private
     * @description Loads an image element for the canvas fallback paths.
     */
    private loadImageElement(src: string): Promise<HTMLImageElement> {
        return new Promise((resolve, reject) => {
            const img = new Image();
            img.decoding = 'async';
            img.onload = () => {
                resolve(img);
            };
            img.onerror = () => {
                reject(new Error('Image failed to load'));
            };
            img.src = src;
        });
    }

    /**
     * @private
     * @description Lazily initializes the browser-only Filestack SDK client used by
     * {@link uploadContentFile}.
     */
    private async getContentUploadClient(): Promise<FilestackUploadClient> {
        if (!this._contentUploadClient) {
            if (!this._apiKey) {
                throw new Error('Filestack API key is not configured');
            }
            this._contentUploadClient = createMockFilestackClient() as FilestackUploadClient;
        }
        return this._contentUploadClient;
    }

    /**
     * @private
     * @description Normalizes a Filestack progress event to a 0–100 integer, returning null for
     * unconfirmed 100% events (the SDK emits those before all bytes land).
     */
    private readUploadProgress(evt: Record<string, unknown>): number | null {
        const bytesUploaded = evt['bytesUploaded'] as number | undefined;
        const totalBytes = (evt['totalBytes'] ?? evt['bytesTotal']) as number | undefined;

        let progress = 0;
        if (totalBytes && bytesUploaded !== undefined) {
            progress = (bytesUploaded / totalBytes) * 100;
        } else if (evt['totalPercent'] !== undefined) {
            const totalPercent = evt['totalPercent'] as number;
            progress = totalPercent <= 1 ? totalPercent * 100 : totalPercent;
        }

        progress = Math.max(0, Math.min(100, Math.round(progress)));

        if (progress >= 100) {
            const confirmed =
                totalBytes !== undefined &&
                bytesUploaded !== undefined &&
                bytesUploaded >= totalBytes;
            if (!confirmed) return null;
        }

        return progress;
    }

    /**
     * @private
     * @description Fits source dimensions within max bounds without upscaling.
     */
    private fitWithinBounds(
        width: number,
        height: number,
        maxWidth: number,
        maxHeight: number,
    ): { width: number; height: number } {
        if (width <= maxWidth && height <= maxHeight) {
            return { width, height };
        }

        const scale = Math.min(maxWidth / width, maxHeight / height);
        return {
            width: Math.round(width * scale),
            height: Math.round(height * scale),
        };
    }

    /**
     * @public
     * @description Extracts a Filestack handle from an asset URL. Handles both CDN URLs
     * (`cdn.filestackcontent.com/{handle}`) and S3 keys prefixed with the handle
     * (`{handle}_original-name.mp4`).
     * @param assetUrl - A content, thumbnail, or preview URL
     * @returns The handle, or undefined when the URL carries none
     */
    public extractHandleFromAssetUrl(assetUrl?: string): string | undefined {
        if (!assetUrl) return undefined;

        const lastSegment = assetUrl.split('?')[0].split('/').pop();
        if (!lastSegment) return undefined;

        // S3 objects are stored as `{handle}_{original filename}`
        const prefixedHandle = /^([A-Za-z0-9]{20})_/.exec(lastSegment);
        if (prefixedHandle) return prefixedHandle[1];

        // Filestack CDN serves the bare handle as the final segment
        return /^[A-Za-z0-9]{20}$/.test(lastSegment) ? lastSegment : undefined;
    }

    /**
     * @public
     * @description Reads a video conversion's status straight from the Filestack CDN — the only
     * source of a real encoding percentage. No app backend or auth involved.
     * @param uuid - The conversion uuid returned by `video_convert`
     * @param handle - The Filestack handle of the source file
     * @returns Normalized status, or null when the request fails
     */
    public async getVideoConversionStatus(
        uuid: string,
        handle: string,
    ): Promise<{ status?: string; encodingProgress?: number; errorMessage?: string } | null> {
        const apiKey = this._env.config.filestack.apiKey;
        if (!apiKey || !uuid || !handle || !isPlatformBrowser(this._platformId)) return null;

        const statusUrl = `https://cdn.filestackcontent.com/${apiKey}/video_status=uuid:${uuid}/${handle}`;
        const response = await fetch(statusUrl);
        if (!response.ok) return null;

        const payload: {
            status?: string;
            message?: string;
            data?: { encoding_progress?: number; progress?: number; message?: string };
            metadata?: {
                result?: { encoding_progress?: number; progress?: number; message?: string };
            };
        } = await response.json();

        return {
            status: payload.status,
            encodingProgress:
                payload.metadata?.result?.encoding_progress ??
                payload.metadata?.result?.progress ??
                payload.data?.encoding_progress ??
                payload.data?.progress,
            errorMessage:
                payload.metadata?.result?.message ?? payload.data?.message ?? payload.message,
        };
    }

    /**
     * Uploads a single file to Filestack and returns both CDN and AWS S3 URLs.
     *
     * @param file - The file to upload. Can be a File, Blob, or string (URL/base64)
     * @param filename - Optional custom filename to use for the uploaded file
     * @param onProgress - Optional callback fired during upload with percent complete (0-100);
     * always receives a final `100` once the upload resolves
     * @param cancelToken - Optional token the SDK hangs a `cancel()` on, so the caller can abort
     * this upload mid-transfer; aborting rejects the returned promise
     * @returns Promise resolving to an object containing:
     *  - `cdnUrl`: The Filestack CDN URL of the uploaded file
     *  - `s3Url`: The direct AWS S3 URL of the uploaded file
     *  - `handle`/`key`: The raw Filestack handle and storage key, for a caller that needs to
     *    build its content record afterwards (see {@link processUploadedFile})
     * @throws Error if Filestack API key, S3 bucket, or region is missing from environment config
     */
    async uploadFile(
        file: File | Blob | string,
        filename?: string,
        onProgress?: (percent: number) => void,
        cancelToken?: FilestackCancelToken,
    ): Promise<{ cdnUrl: string; s3Url: string; handle?: string; key?: string }> {
        const apiKey = this._env.config.filestack.apiKey;
        const bucket = this._env.config.s3.bucketName;
        const region = this._env.config.s3.region;

        if (!apiKey || !bucket || !region) {
            throw new Error('Filestack or S3 configuration is missing');
        }

        const client = createMockFilestackClient();

        const result = (await client.upload(
            file,
            onProgress
                ? {
                      onProgress: ({ totalPercent }: { totalPercent: number }) =>
                          onProgress(totalPercent),
                  }
                : {},
            {
                filename,
                container: bucket,
                region: region,
            },
            cancelToken,
        )) as FilestackUploadResult;

        // Ensure 100% is emitted — Filestack's last progress event can land below it.
        onProgress?.(100);

        const cdnUrl = result.url;
        const s3Url = `https://${bucket}.s3.${region}.amazonaws.com/${result.key}`;

        return { cdnUrl, s3Url, handle: result.handle, key: result.key };
    }

    /**
     * @private
     * @description Triggers a conversion for an already-uploaded video, keeping the source's own
     * resolution — Filestack's presets fall back to their own generic default size when no size
     * is given, so the source's real width/height are sent explicitly. Registers the returned
     * uuid against the handle so {@link getVideoConversionStatus} polling can find it afterwards.
     * @param handle - Filestack handle of the just-uploaded source file
     * @param key - Filestack storage key, used to derive the conversion's output filename
     * @param preset - Filestack `video_convert` preset, from {@link decideHowToConvertVideo}
     * @param sourceDimensions - The source's native width/height, or null when unreadable
     * @returns The conversion uuid, or undefined when triggering it failed
     */
    private async convertVideo(
        handle: string,
        key: string,
        preset: string,
        sourceDimensions: { width: number; height: number } | null,
    ): Promise<string | undefined> {
        const apiKey = this._env.config.filestack.apiKey;
        if (!apiKey || !isPlatformBrowser(this._platformId)) return undefined;

        try {
            const filename = key.substring(0, key.lastIndexOf('.'));
            const sizeParams = sourceDimensions
                ? `,width:${sourceDimensions.width},height:${sourceDimensions.height}`
                : '';

            const conversionUrl = `https://cdn.filestackcontent.com/${apiKey}/video_convert=preset:${preset}${sizeParams},upscale:false,filename:${filename}/${handle}`;

            const response = await fetch(conversionUrl);
            const result: FilestackVideoConvertResponse = await response.json();

            if (!response.ok || !result.uuid) return undefined;

            this.registerConversionHandle(result.uuid, handle);
            return result.uuid;
        } catch (error: unknown) {
            Logger.error('FilestackUploadService', 'video conversion trigger failed', error);
            return undefined;
        }
    }

    /**
     * Uploads multiple files to Filestack with progress tracking, then runs each one through
     * {@link processUploadedFile} so its poster or conversion starts and its content-record
     * fields are ready.
     *
     * @param files - Array of files to upload, each containing file metadata and the raw File object
     * @param config - Upload configuration including optional Filestack API key override
     * @param onProgress - Callback fired during upload with file ID and percent complete (0-100)
     * @param onFileComplete - Callback fired when a file finishes uploading, receives file ID, CDN URL, S3 URL, optional conversion UUID, the raw Filestack file handle, and the prepared content-record fields
     * @param onFileError - Callback fired when a file upload fails, receives file ID and error message
     * @param onCancelRegistration - Optional callback that receives a cancel function to abort all in-progress uploads
     * @returns Promise that resolves when all files have been processed
     * @throws Error if S3 credentials or Filestack API key are missing
     */
    async uploadFiles(
        files: UploadFile[],
        config: UploadConfig,
        onProgress: (fileId: string, percent: number) => void,
        onFileComplete: (
            fileId: string,
            url: string,
            s3Url?: string,
            uuid?: string,
            optimizeVideo?: boolean,
            handle?: string,
            media?: ProcessedUpload,
        ) => void,
        onFileError: (fileId: string, error: string) => void,
        onCancelRegistration?: (cancelCallback: () => void) => void,
    ): Promise<void> {
        const apiKey = config.filestack?.apiKey || this._env.config.filestack.apiKey;
        const bucket = this._env.config.s3.bucketName;
        const region = this._env.config.s3.region;

        if (!bucket || !region) throw new Error('S3 credentials are required');
        if (!apiKey) throw new Error('Filestack apiKey is required');

        const client = createMockFilestackClient();

        const tokens: FilestackCancelToken[] = [];
        if (onCancelRegistration) {
            onCancelRegistration(() => {
                tokens.forEach((t) => t.cancel?.());
            });
        }

        await Promise.all(
            files.map(async (f) => {
                try {
                    const token: FilestackCancelToken = {};
                    tokens.push(token);

                    const result = (await client.upload(
                        f.file,
                        {
                            onProgress: ({ totalPercent }: { totalPercent: number }) => {
                                onProgress(f.id, totalPercent);
                            },
                        },
                        {
                            filename: f.extension
                                ? `${f.currentName}.${f.extension}`
                                : f.currentName,
                            container: bucket,
                            region: region,
                        },
                        token,
                    )) as FilestackUploadResult;

                    // Ensure 100% progress is emitted
                    onProgress(f.id, 100);

                    const s3Url = `https://${bucket}.s3.${region}.amazonaws.com/${result.key}`;
                    const media = await this.processUploadedFile(f.file, {
                        handle: result.handle,
                        key: result.key,
                        url: s3Url,
                    });

                    // The CDN URL stays the original upload — the backend webhook updates the
                    // record to the converted S3 URL once a conversion is done.
                    onFileComplete(
                        f.id,
                        result.url,
                        s3Url,
                        media.conversionUuid,
                        f.optimizeVideo,
                        result.handle,
                        media,
                    );
                } catch (err: unknown) {
                    onFileError(f.id, err instanceof Error ? err.message : 'Upload failed');
                    throw err;
                }
            }),
        );
    }
}
