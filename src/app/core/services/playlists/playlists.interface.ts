import { BaseQueryParams } from '@shared';
import { ContentScheduleRepeat } from '../content-schedules/content-schedules.interfaces';
import { ApiClientInformation } from '../dealer/dealer.interface';
import { MetadataRecord } from '../licenses/licenses.interfaces';
import { ApiContent } from '../media-library/media-library.interface';
import { ApiStats } from '../shared/shared.interface';

/** Playlist totals also break down the current active/inactive split alongside the weekly counts. */
export interface ApiPlaylistTotalStats extends ApiStats {
    active: number;
    inactive: number;
}

/** Response shape for `GET /api/playlists/stats`. */
export interface ApiPlaylistStats {
    totalPlaylists: ApiPlaylistTotalStats;
}

/**
 * A playlist record as returned by the playlists list/detail endpoints and by create/update
 * mutations (`GET /api/playlists`, `PATCH /api/playlists/:id`, etc.).
 *
 * @remarks The API soft-deletes playlists: a removed record is not dropped from responses, so
 * check `deletedAt`/`deletedBy` rather than assuming every returned playlist is still active.
 */
export interface ApiPlaylist {
    playlistId: string;
    playlistName: string;
    description: string;
    ownerId: string;
    metadata: ApiPlaylistMetadata;
    createdAt: string;
    createdBy: string;
    updatedAt: string;
    updatedBy: string;
    deletedAt: string | null;
    deletedBy: string;
    totalContent: number;
    clientInformation: ApiClientInformation;
    assignedLicenses: string[];
}

/**
 * A single playlist with its ordered content, as returned by `GET /api/playlists/:id`.
 *
 * @remarks `assignedLicenses` is re-declared here for emphasis, but is unchanged from
 * {@link ApiPlaylist} — every other field is simply inherited.
 */
export interface ApiSinglePlaylist extends ApiPlaylist {
    playlistContents: ApiPlaylistContent[];
    assignedLicenses: string[];
}

/**
 * One item in a playlist's ordered content list, combining asset, sequencing, and scheduling
 * data for a single piece of content.
 *
 * @remarks `contentType` is usually one of the known asset kinds (`'image' | 'video' | 'media'`),
 * but the API may also return other string values; treat unrecognized ones defensively.
 */
export interface ApiPlaylistContent {
    playlistContentId: string;
    playlistId: string;
    contentType: 'image' | 'video' | 'media' | string;
    contentId: string;
    channelId: string;
    /** Block the item points to when `contentType` is `block`; empty otherwise. */
    blockId?: string | null;
    sourcePlaylistContentId: string;
    sequence: number;
    duration: number;
    isFullscreen: boolean;
    metadata: Record<string, unknown> | null;
    createdAt: string;
    createdBy: string;
    updatedAt: string;
    updatedBy: string;
    deletedAt: string | null;
    deletedBy: string;
    contents: ApiContent[];
    /** The Block a `block` row points to, with its name and its creator's; absent otherwise. */
    block?: { blockName?: string | null; createdByName?: string | null } | null;
    schedules: ApiPlaylistContentSchedule[];
}

/**
 * One media or channel entry of a playlist content (`contents[n]`), or the playlist content itself
 * when it lists none. Every field is optional: a media record, a Block's channel entry and a bare
 * playlist content each carry a different subset.
 *
 * @remarks `channelName`, `thumbnailUrl` and `name` are not in the documented schemas but are read
 * as fallbacks for a channel entry's label and picture.
 */
export type ApiPlaylistContentEntry = Partial<Omit<ApiContent, keyof ApiPlaylistContent>> &
    Partial<ApiPlaylistContent> & {
        channelName?: string;
        thumbnailUrl?: string;
        name?: string;
    };

/**
 * A recurring or dated visibility window for one {@link ApiPlaylistContent} item.
 *
 * @remarks `startDatetime`/`endDatetime` bound the date range the schedule is active in, while
 * `startTime`/`endTime` bound the time of day within each active day. `daysOfWeek` holds the
 * applicable day indices using JS `Date#getDay()` numbering (`0` = Sunday … `6` = Saturday).
 */
export interface ApiPlaylistContentSchedule {
    playlistContentScheduleId: string;
    playlistContentId: string;
    startDatetime: string;
    endDatetime: string;
    startTime: string;
    endTime: string;
    daysOfWeek: number[];
    /** Whether the window above applies; false means the content plays by default */
    isCustomSchedule?: boolean;
    /** Whether the content is held back from playing */
    doNotPlay?: boolean;
    metadata: Record<string, unknown> | null;
    createdAt: string;
    createdBy: string;
    updatedAt: string;
    updatedBy: string;
    deletedAt: string | null;
    deletedBy: string;
}

/** One Play Where rule from `GET /api/playlist-content-licenses`: a license a playlist item may or may not play on */
export interface ApiPlaylistContentLicense {
    /** Row identifier */
    playlistContentLicenseId: string;
    /** Playlist item the rule belongs to */
    playlistContentId: string;
    /** License the rule targets */
    licenseId: string;
    /** Whether the item may play on {@link licenseId} */
    isWhitelisted: boolean;
    /** Optional freeform payload stored with the rule */
    metadata: MetadataRecord | null;
    /** When the rule was created, ISO date-time */
    createdAt: string | null;
    /** User or system that created the rule */
    createdBy: string | null;
    /** When the rule last changed, ISO date-time */
    updatedAt: string | null;
    /** User or system that last changed the rule */
    updatedBy: string | null;
    /** When the rule was soft-deleted, ISO date-time; null while active */
    deletedAt: string | null;
    /** User or system that soft-deleted the rule */
    deletedBy: string | null;
}

/** `data` of `GET /api/playlists/{id}/contents/{playlistContentId}/settings`: one item's saved settings */
export interface ApiPlaylistContentSettings {
    /** The playlist item with its saved Basics settings */
    item: ApiPlaylistContentSettingsItem;
    /** Media the item plays; absent for a channel row */
    content?: ApiContent | null;
    /** Full name of whoever uploaded the media, when known */
    uploadedBy?: string | null;
    /** One-based position of the item in the playlist */
    position: number;
    /** Number of items in the playlist */
    positionLimit: number;
    /** Licenses the item is whitelisted on in Play Where */
    selectedLicenseIds: string[];
    /** Whether at least one eligible license is selected */
    masterSelected: boolean;
    /** Eligible licenses grouped by host location */
    hosts: ApiPlaylistContentSettingsHost[];
    /** Schedule mode, with the custom window when one is set */
    schedule: ApiPlaylistContentSettingsSchedule;
}

/** The `item` of {@link ApiPlaylistContentSettings} — the playlist-content row itself */
export interface ApiPlaylistContentSettingsItem {
    /** Playlist-content row identifier */
    playlistContentId: string;
    /** Playlist the row belongs to */
    playlistId: string;
    /** Kind of row, e.g. `image`, `video`, `channel` */
    contentType: string;
    /** One-based play order within the playlist */
    sequence: number;
    /** Seconds the item plays for; null for a video, which plays its own length */
    duration: number | null;
    /** Whether the item plays fullscreen */
    isFullscreen: boolean;
}

/** One host location of {@link ApiPlaylistContentSettings}' Play Where choices */
export interface ApiPlaylistContentSettingsHost {
    /** Host location identifier */
    hostLocationId: string;
    /** Host display name */
    hostName: string;
    /** Whether any license at this host is selected */
    selected: boolean;
    /** How many of {@link licenses} are active */
    activeCount: number;
    /** How many of {@link licenses} are inactive */
    inactiveCount: number;
    /** Eligible licenses at this host */
    licenses: ApiPlaylistContentSettingsLicense[];
}

/** One eligible license of an {@link ApiPlaylistContentSettingsHost} */
export interface ApiPlaylistContentSettingsLicense {
    /** License identifier */
    licenseId: string;
    /** License alias, when one is set */
    alias?: string | null;
    /** Whether the item is whitelisted on this license */
    selected: boolean;
}

/**
 * The `schedule` of {@link ApiPlaylistContentSettings}; the window fields are only sent for a
 * custom schedule.
 */
export interface ApiPlaylistContentSettingsSchedule {
    /** Whether the window below applies; false means the content plays by default */
    isCustomSchedule: boolean;
    /** Whether the content is held back from playing */
    doNotPlay: boolean;
    /** Start of the active date range, ISO date-time */
    startDatetime?: string | null;
    /** End of the active date range, ISO date-time */
    endDatetime?: string | null;
    /** Start of the daily play window, e.g. `08:00:00` */
    startTime?: string | null;
    /** End of the daily play window, e.g. `17:00:00` */
    endTime?: string | null;
    /** Days the content plays, `0` = Sunday … `6` = Saturday */
    daysOfWeek?: number[] | null;
    /** Whether the content plays every other week */
    alternateWeeks?: boolean;
    /** How the custom window repeats (proposed; absent on an older schedule with picked days) */
    repeat?: ContentScheduleRepeat;
    /** Saved schedule the custom window was picked from (proposed) */
    contentScheduleId?: string | null;
}

/** `data` of `PATCH /api/playlists/{id}/contents/bulk-settings`'s response */
export interface ApiBulkPlaylistContentSettingsResponse {
    /** Confirmation message, e.g. `Playlist contents updated successfully` */
    message: string;
    /** Number of playlist items the settings were applied to */
    updatedCount: number;
}

/** Freeform playlist configuration stored alongside an {@link ApiPlaylist}'s core fields. */
export interface ApiPlaylistMetadata {
    /** Labels used to categorize or filter the playlist elsewhere in the app. */
    tags: string[];
    /** Whether the playlist should start playing automatically once loaded on a screen. */
    autoplay?: boolean;
    /** Playlist visibility scope (e.g. `'internal'`), as sent/returned by the API. */
    visibility: string;
}

/** Query for `GET /api/playlists/export`: the Playlists list query plus the columns to write */
export interface PlaylistExportQueryParams extends BaseQueryParams {
    /** Comma-separated visible column keys in display order, e.g. `rowNumber,playlistName` */
    columns: string;
    /** Name for the XLSX download and worksheet; the API defaults to `Playlist Data` */
    fileName?: string;
}
