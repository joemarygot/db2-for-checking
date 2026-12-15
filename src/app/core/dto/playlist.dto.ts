/** Core Imports */
import { ContentScheduleRepeat } from '@core/services/content-schedules/content-schedules.interfaces';

export interface PlaylistDto {
    playlistName: string;
    description: string;
    /** The dealer Id this playlist is to be assigned to */
    ownerId: string;
    /** JSON string metadata for the playlist */
    metadata?: string;
    contents: {
        contentId: string;
        contentType: 'media' | 'channel';
        duration: number;
        schedules: {
            startDatetime: string;
            endDatetime: string;
            startTime: string;
            endTime: string;
            daysOfWeek: string;
        }[];
    }[];
    /** Whether to set the playlist content to fullscreen */
    isFullscreen: boolean;
    createdBy: string;
}

/**
 * Body of `POST /api/playlists/{id}/contents/bulk-delete` — Bulk Delete's single, batched call.
 * Confirmed against the backend: both id arrays are playlist-content row ids
 * (`playlistContentId`s), not the shared `contentId`/Block id — so checking one duplicate copy of
 * a content removes only that row, leaving its other copies untouched.
 */
export interface BulkDeletePlaylistContentsDto {
    /** Row ids of the single contents to remove, blocks do not support bulk-delete */
    playlistContentIds?: string[];
}

/**
 * One media, channel or widget entry of `POST /api/playlists/{id}/contents`, top-level or inside
 * a block. A widget entry is **Proposed**: its id is a widget feed id and it is only sent top-level.
 */
export interface AssignPlaylistContentItemDto {
    /** UUID of the media content or channel, or the widget feed id */
    id: string;
    contentType: 'media' | 'channel' | 'widget';
    /** Playback duration in seconds for the assigned content */
    duration?: number;
}

/**
 * A block entry of `POST /api/playlists/{id}/contents` — either an existing block by `id`, or a
 * new one built from `blockName` and its own `contents`.
 */
export interface AssignPlaylistBlockDto {
    /** UUID of an existing block; omitted when creating a new one */
    id?: string;
    contentType: 'block';
    /** Name of the new block */
    blockName?: string;
    /** Freeform data stored on the new block */
    metadata?: Record<string, unknown>;
    /** Media and channel entries of the new block, in play order */
    contents?: AssignPlaylistContentItemDto[];
}

/** Schedule applied to every content added by one `POST /api/playlists/{id}/contents` call */
export interface AssignPlaylistContentScheduleDto {
    /** Whether the window fields below apply; false plays on the default schedule */
    isCustomSchedule: boolean;
    /** Whether the contents are added but never played */
    doNotPlay: boolean;
    /** ISO datetime the schedule starts */
    startDatetime?: string;
    /** ISO datetime the schedule ends */
    endDatetime?: string;
    /** Daily start time, `HH:mm` */
    startTime?: string;
    /** Daily end time, `HH:mm` */
    endTime?: string;
    /** Active days using `Date#getDay()` numbering (`0` = Sunday … `6` = Saturday) */
    daysOfWeek?: number[];
    /** Whether the schedule plays every other week */
    alternateWeeks?: boolean;
    /** How the custom window repeats (proposed; absent on an older schedule with picked days) */
    repeat?: ContentScheduleRepeat;
    /** Saved schedule the custom window was picked from (proposed) */
    contentScheduleId?: string | null;
}

export interface AssignContentsToPlaylistDto {
    /** Media, channel, or block contents to assign to the playlist */
    contentIds: (AssignPlaylistContentItemDto | AssignPlaylistBlockDto)[];
    /** Whether the added contents play fullscreen */
    isFullscreen?: boolean;
    /** Schedules the added contents play on */
    schedule?: AssignPlaylistContentScheduleDto[];
    /** License IDs the added contents are whitelisted to play on */
    licenses?: string[];
}

export interface ReorderPlaylistContentsDto {
    /** Every playlist content identifier of the playlist, in its new playback order */
    orderedPlaylistContentIds: string[];
}

/**
 * Schedule sent alongside a playlist content update — the same shape as Add Content's own
 * `AssignPlaylistContentScheduleDto`, since both round-trip through the same backend model.
 */
export interface UpdatePlaylistContentScheduleDto {
    /** Whether the window fields below apply; false plays on the default schedule. */
    isCustomSchedule: boolean;
    /** Whether the content is added but never played. */
    doNotPlay: boolean;
    /** ISO datetime the schedule starts. */
    startDatetime?: string;
    /** ISO datetime the schedule ends. */
    endDatetime?: string;
    /** Daily start time, `HH:mm`. */
    startTime?: string;
    /** Daily end time, `HH:mm`. */
    endTime?: string;
    /** Active days using `Date#getDay()` numbering (`0` = Sunday … `6` = Saturday). */
    daysOfWeek?: number[];
    /** Whether the schedule plays every other week. */
    alternateWeeks?: boolean;
    /** How the custom window repeats (proposed; absent on an older schedule with picked days) */
    repeat?: ContentScheduleRepeat;
    /** Saved schedule the custom window was picked from (proposed) */
    contentScheduleId?: string | null;
}

/**
 * Body for `PATCH /api/playlists/{playlistId}/contents/{playlistContentId}/settings` — the
 * Basics/Play Where/Schedule tabs of the Settings modal. Confirmed directly against the backend
 * (NTV-497): the path segment is the playlist-content row id, not the underlying `contentId`,
 * and this endpoint knows nothing about swapping content — see {@link SwapPlaylistContentDto}
 * for that.
 */
export interface UpdatePlaylistContentSettingsDto {
    /** Whether the playlist content plays fullscreen */
    isFullscreen?: boolean;
    /** Playback duration in seconds (non-video assets only — ignored for video content). */
    duration?: number;
    /** Schedule to persist alongside this content's other settings. */
    schedule?: UpdatePlaylistContentScheduleDto;
    /** License IDs this content is whitelisted to play on. */
    licenseIds?: string[];
}

/**
 * Body for `PATCH /api/playlists/{id}/contents/bulk-settings` — Bulk Modify's save. Every setting
 * left out keeps each item's own saved value, and the API rejects a body with none of them.
 */
export interface BulkUpdatePlaylistContentSettingsDto {
    /** Playlist-content row ids to update; single contents only, the API rejects Blocks */
    playlistContentIds: string[];
    /** Playback duration in seconds, applied to non-video items only */
    duration?: number;
    /** Whether the items play fullscreen */
    isFullscreen?: boolean;
    /** Replacement Play Where selection; an empty array stops the items playing anywhere */
    licenseIds?: string[];
    /** Replacement schedule */
    schedule?: UpdatePlaylistContentScheduleDto;
}

/**
 * Body of `PATCH /api/playlists/{id}/contents/{playlistContentId}/swap` — Swap Content's
 * replacement. The row keeps its position in the playlist.
 */
export interface SwapPlaylistContentDto {
    /** playlistContentId actually, but BE expects contentId propery name */
    contentId: string;
}

/**
 * Body of `PATCH /api/playlists/{id}/contents/{playlistContentId}` — Modify Block's save of one
 * block row: its settings, plus the block's name, description and entries. An omitted field keeps
 * its saved value.
 */
export interface EditPlaylistContentDto {
    /** Playback duration in seconds */
    duration?: number;
    /** Whether the content plays fullscreen */
    isFullscreen?: boolean;
    /** License IDs the content is whitelisted to play on; an empty array disables playback */
    licenseIds?: string[];
    /** Schedule the content plays on */
    schedule?: AssignPlaylistContentScheduleDto;
    /** New name of the block */
    blockName?: string;
    /** New description of the block */
    description?: string;
    /** Media and channel entries of the block, in play order */
    contents?: AssignPlaylistContentItemDto[];
}

export interface EditPlaylistInfoDto {
    /** New playlist name */
    playlistName: string;
    /** New playlist description */
    description: string;
}

/** Body of `POST /api/playlists/{id}/clone` — clones a playlist and its contents server-side. */
export interface ClonePlaylistDto {
    /** Name to give the cloned playlist */
    playlistName: string;
}

/**
 * Body of `POST /api/playlists/{id}/push-status/retry` (Proposed) — Push Status's Retry. Sends the
 * update again to licenses whose last push failed.
 */
export interface RetryPlaylistPushDto {
    /** Licenses to retry; left out, every license whose push failed is retried */
    licenseIds?: string[];
}
