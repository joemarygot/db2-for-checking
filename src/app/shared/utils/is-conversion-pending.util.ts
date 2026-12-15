/** Local Imports */
import { getContentType } from './get-content-type.util';
import { deriveVideoThumbnailUrl } from './video-poster.util';

/** Content fields that decide conversion state and thumbnail */
export interface ContentConversionFields {
    fileType?: string | null;
    fileName?: string | null;
    url?: string | null;
    thumbnail?: string | null;
    /** Boolean, or `0`/`1` on some endpoints */
    isConverted?: boolean | number | null;
    /** Object or JSON string */
    metadata?: object | string | null;
}

/**
 * Whether a video is still converting. Needs `isConverted: false` plus a started conversion in
 * metadata; without metadata the flag alone decides.
 *
 * @param content - The content record.
 * @returns True while the video is still converting.
 */
export function isVideoStillConverting(content: ContentConversionFields): boolean {
    if (getContentType(content.fileType || content.fileName || '') !== 'video') return false;
    if (content.isConverted !== false && content.isConverted !== 0) return false;

    const metadata = readMetadata(content.metadata);
    return metadata ? hasTriggeredConversion(metadata) : true;
}

/**
 * Thumbnail a tile should show; empty while the video is still converting.
 *
 * @param content - The content record.
 * @returns The thumbnail URL, or an empty string.
 */
export function getThumbnailToShow(content: ContentConversionFields): string {
    if (isVideoStillConverting(content)) return '';

    const isVideo = getContentType(content.fileType || content.fileName || '') === 'video';
    if (!isVideo) return content.thumbnail || content.url || '';

    return content.thumbnail || (content.url ? deriveVideoThumbnailUrl(content.url) : '');
}

/**
 * Parses metadata stored as an object or JSON string.
 *
 * @param metadata - The raw metadata.
 * @returns The metadata object, or null.
 */
function readMetadata(metadata?: object | string | null): Record<string, unknown> | null {
    if (!metadata) return null;
    if (typeof metadata !== 'string') return metadata as Record<string, unknown>;

    try {
        return JSON.parse(metadata) as Record<string, unknown>;
    } catch {
        return null;
    }
}

/**
 * Utility to determine if a video conversion is still pending.
 *
 * @remarks
 * Every video is transcoded (H.264 at or below 1080p, H.265 above) regardless of its source
 * container, so the source file extension no longer says anything about conversion state — a
 * `.webm` or `.mov` source converts just like an `.mp4` one.
 *
 * @param isConvertedInDb - The explicit isConverted flag from the database
 * @param hasConversion - True if a conversion was triggered for the content
 * (see {@link hasTriggeredConversion})
 * @param isPendingInSocket - True if the item is actively being tracked by UUID via websockets
 * @returns boolean True if the conversion is still pending, false otherwise
 */
export function isConversionPending(
    isConvertedInDb: boolean,
    hasConversion: boolean,
    isPendingInSocket?: boolean,
): boolean {
    return !!isPendingInSocket || (!isConvertedInDb && hasConversion);
}

/**
 * Whether a content's metadata shows a Filestack conversion was triggered for it — a conversion
 * `uuid`, or the legacy `optimizeVideo` flag older uploads carry.
 *
 * @param metadata - The content's parsed metadata, or null
 * @returns True when a conversion was triggered
 */
export function hasTriggeredConversion(
    metadata: Record<string, unknown> | null | undefined,
): boolean {
    if (!metadata) return false;
    return !!metadata['uuid'] || metadata['optimizeVideo'] === true;
}
