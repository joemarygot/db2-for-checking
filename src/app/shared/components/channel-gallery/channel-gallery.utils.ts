import { ThumbnailItem } from '@ntv360/component-pantry';

/** How long the pointer must rest on a tile before its channel rotation starts */
export const HOVER_PREVIEW_DELAY_MS: number = 500;

/** Duration of the slide when a dragged tile moves its neighbours. */
export const TILE_SLIDE_MS: number = 300;

/** How far beside its cell a tile that wrapped to another row starts its ease-in. */
export const TILE_WRAP_OFFSET_PX: number = 32;

/**
 * Hides one of the preview layer's stacked `<video>` / `<img>` elements (`display: none`).
 * Each rotation step shows the one its content needs; both start hidden so the layer opens black.
 */
export const CHANNEL_PREVIEW_HIDDEN_CLASS: string = 'channel-preview__media--hidden';

/** Metadata a channel tile carries in, and that the gallery reads back out */
export interface ChannelGalleryItemMetadata {
    /** Genre id resolved by the channel mapper */
    genre?: string;
    /** Channel description */
    description?: string;
    /** ISO creation timestamp */
    createdAt?: string;
    /** Channel duration in seconds, still raw from the API */
    duration?: string | number;
    /** Content count, when the API reports it here instead of on the item */
    totalContents?: number | string;
    /** Poster image used while the hover preview video loads */
    thumbnail?: string;
    /** Playable source for the hover preview video */
    videoUrl?: string;
    /** Clock-formatted duration written back by {@link enrichThumbnailItemForGallery} */
    formattedDuration?: string;
    /** Source channel id, kept when a tile is re-keyed for a collection slot */
    originalId?: string;
    /** Channel runtime as the detail endpoint reports it, when it differs from `duration` */
    channelDuration?: string | number;
}

/** Gallery input may carry raw API numeric stats before enrichment */
export type ChannelGallerySourceItem = Omit<ThumbnailItem, 'totalContents' | 'metadata'> & {
    totalContents?: number | string;
    metadata?: ChannelGalleryItemMetadata;
};

/** Actions the gallery re-emits through its `actionClick` output */
export type ChannelGalleryAction = 'edit' | 'delete';

/** Payload emitted by the gallery's `actionClick` output */
export interface ChannelGalleryActionEvent {
    /** Which action the tile raised */
    action: ChannelGalleryAction;
    /** The tile the action was raised on */
    item: ThumbnailItem;
    /** Synthetic event, kept for parity with the pantry gallery's action contract */
    event: Event;
}

/**
 * @description Formats channel duration (seconds) for pantry thumbnail `totalMins`.
 * Examples: `0:00 secs` for an empty channel, `0:21 secs`, `1:30min` (no space before singular min),
 * `2:29 mins`, `1:05:02 mins` when hour+.
 */
export function formatChannelThumbnailMins(
    durationSeconds: number | string | null | undefined,
): string | undefined {
    const totalSeconds = Number.parseInt(String(durationSeconds ?? ''), 10);
    if (Number.isNaN(totalSeconds) || totalSeconds < 0) return undefined;

    const pad = (n: number) => n.toString().padStart(2, '0');

    if (totalSeconds < 60) return `0:${pad(totalSeconds)} secs`;

    if (totalSeconds >= 3600) {
        const hrs = Math.floor(totalSeconds / 3600);
        const mins = Math.floor((totalSeconds % 3600) / 60);
        const secs = totalSeconds % 60;
        return `${hrs}:${pad(mins)}:${pad(secs)} mins`;
    }

    const mins = Math.floor(totalSeconds / 60);
    const secs = totalSeconds % 60;
    const clock = `${mins}:${pad(secs)}`;

    if (mins === 1) return `${clock} min`;

    return `${clock} mins`;
}

/**
 * @description Formats channel content count for pantry thumbnail `totalContents`.
 * @param totalContents - Number of contents in the channel
 * @returns Formatted label (e.g. "5 Contents", "0 Contents") or undefined when missing
 */
export function formatChannelThumbnailContents(
    totalContents: number | string | null | undefined,
): string | undefined {
    const count = Number.parseInt(String(totalContents ?? ''), 10);
    if (Number.isNaN(count) || count < 0) return undefined;

    return `${count} ${count === 1 ? 'Content' : 'Contents'}`;
}

/**
 * @private
 * @description Formats duration in seconds for the duration badge: "45", "1:34", "1:34:56"
 * @param totalSeconds - Duration in seconds
 * @returns Formatted duration string
 */
function formatDurationForThumbnailBadge(totalSeconds: number): string {
    const secs = Math.floor(totalSeconds % 60);
    const mins = Math.floor((totalSeconds % 3600) / 60);
    const hrs = Math.floor(totalSeconds / 3600);
    if (hrs > 0) {
        return `${hrs}:${mins.toString().padStart(2, '0')}:${secs.toString().padStart(2, '0')}`;
    }

    if (mins > 0) return `${mins}:${secs.toString().padStart(2, '0')}`;

    return `${secs}`;
}

/**
 * @description Enriches a thumbnail item with per-channel stats for `ntv-thumbnail-gallery` or `ntv-thumbnail-item` depending on the context.
 * Sets `totalMins` and `totalContents` on each item when source data is available.
 * @param item - Raw thumbnail item from API mapping
 * @returns Thumbnail item ready for gallery display
 */
export function enrichThumbnailItemForGallery(item: ChannelGallerySourceItem): ThumbnailItem {
    const source = item;

    const rawDuration = source.duration ?? source.metadata?.duration;
    const totalSeconds = rawDuration ? Number.parseInt(String(rawDuration), 10) : 0;

    const rawTotalContents =
        typeof source.totalContents === 'number'
            ? source.totalContents
            : (source.metadata?.totalContents ?? source.totalContents);

    const existingTotalMins = typeof source.totalMins === 'string' ? source.totalMins.trim() : '';
    const existingTotalContents =
        typeof source.totalContents === 'string' ? source.totalContents.trim() : '';

    const totalMins = existingTotalMins || formatChannelThumbnailMins(totalSeconds);
    const totalContents = existingTotalContents || formatChannelThumbnailContents(rawTotalContents);

    const hasValidDuration = !Number.isNaN(totalSeconds) && totalSeconds > 0;
    const formattedDuration = hasValidDuration
        ? formatDurationForThumbnailBadge(totalSeconds)
        : source.duration;

    const { totalContents: _omitContents, totalMins: _omitMins, ...itemWithoutStats } = source;
    const { duration: rawMetadataDuration, ...metadataWithoutDuration } = source.metadata ?? {};

    return {
        ...itemWithoutStats,
        ...(formattedDuration !== undefined && { duration: formattedDuration }),
        ...(totalMins && { totalMins }),
        ...(totalContents && { totalContents }),
        metadata: {
            ...metadataWithoutDuration,
            ...(rawMetadataDuration !== undefined && {
                duration: String(rawMetadataDuration),
            }),
            ...(hasValidDuration && {
                duration: String(totalSeconds),
                formattedDuration,
            }),
        },
    };
}
