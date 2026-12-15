/** Core Imports */
import { ApiPlaylistContentSettings, UiPlaylistScreen } from '@core';
import { ContentScheduleRepeat } from '@core/services/content-schedules/content-schedules.interfaces';

export interface PlaylistSettingsData {
    duration: number;
    setFullscreen: boolean;
    /** License IDs whitelisted on the Play Where tab */
    licenses: string[];
    /**
     * Fields the Basics tab only collects in `block` mode, absent for a single content.
     */
    block?: PlaylistSettingsBlockData;
    schedule?: {
        /** Which Schedule mode is picked — the fields below only apply to `custom` */
        type?: PlaylistScheduleType;
        /** How the custom window repeats; absent on an older schedule with picked days (proposed) */
        repeat?: ContentScheduleRepeat;
        /** Saved schedule the custom window was picked from, if any (proposed) */
        contentScheduleId?: string | null;
        /** Whether the content plays every other week (`custom` only) */
        alternateWeeks?: boolean;
        dateRange: {
            start: string | Date | null;
            end: string | Date | null;
        };
        playTime: {
            start: string | null;
            end: string | null;
            is24hours: boolean;
        };
        daysToPlay: {
            selectedDays: string[];
            playAllDays: boolean;
        };
    };
}

/** One host row of the Play Where whitelist, with the licenses installed there */
export interface PlaylistWhitelistHost {
    /** Host identifier */
    hostId: string;
    /** Host display name */
    hostName: string;
    /** Licenses at this host */
    licenses: UiPlaylistScreen[];
    /** How many of {@link licenses} are active */
    activeCount: number;
    /** How many of {@link licenses} are inactive */
    inactiveCount: number;
}

/** Schedule tab modes — Figma's Default Play / Custom Schedule / Do Not Play */
export type PlaylistScheduleType = 'default' | 'custom' | 'do-not-play';

/** A setting Bulk Modify tracks on its own: shown as Mixed, and sent only once the user changes it */
export type PlaylistSettingsField = 'duration' | 'fullscreen' | 'play-where' | 'schedule';

/** What Bulk Modify's form opens on, worked out from the remaining bulk items */
export interface PlaylistBulkSettingsSeed {
    /** Values the items share, or the defaults where they differ */
    initialData: PlaylistSettingsData;
    /** Settings whose values differ across the items */
    mixedFields: PlaylistSettingsField[];
}

/** License ids each item is whitelisted on, keyed by playlist-content id */
export type PlaylistWhitelistByContent = Record<string, string[]>;

/** Each item's saved settings, keyed by playlist-content id */
export type PlaylistContentSettingsById = Record<string, ApiPlaylistContentSettings>;

/** Which items' saved settings Bulk Modify loads */
export interface PlaylistContentSettingsRequest {
    /** Playlist the items belong to */
    playlistId: string;
    /** Playlist-content rows to load settings for */
    playlistContentIds: string[];
}

/** What Bulk Modify's Save hands back: the form's values and which of them the user changed */
export interface PlaylistBulkSettingsSave {
    /** The settings form's latest values */
    settings: PlaylistSettingsData;
    /** Settings the user changed; only these are sent, the rest keep each item's own value */
    changedFields: PlaylistSettingsField[];
}

/** The Block section of the Basics tab — name, optional blurb and the block's own play duration. */
export interface PlaylistSettingsBlockData {
    name: string;
    description: string;
    duration: number;
}

/**
 * Channel summary drawn in the Basics tab's Channel card when the content type is `block`.
 *
 * @remarks
 * Filled from `GET /api/channels/{id}` for the block's picked channel. Every field is nullable
 * because the figures load after the name and the API may leave any of them out — the card renders
 * `'—'` for whatever is missing.
 */
export interface PlaylistSettingsChannelInfo {
    /** Channel name shown on the right of the first row */
    name: string | null;
    /** Target for the external-link affordance beside the name; plain text when null */
    url: string | null;
    /** Mean play time of the channel's contents, in seconds */
    averageTime: number | null;
    /** Longest content play time, in seconds */
    longest: number | null;
    /** Shortest content play time, in seconds */
    shortest: number | null;
    /** Play time the channel recommends a block should not go under, in seconds */
    suggestedMinimumPlayTime: number | null;
}
