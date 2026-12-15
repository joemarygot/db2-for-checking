import { ApiGetAllResponse } from '../interfaces/pagination.interface';
import { ApiPlaylist } from '../playlists/playlists.interface';

/**
 * Raw screen-type record as returned by the `/api/screen-types` endpoint.
 */
export interface ApiScreenType {
    /** Unique screen-type identifier (uuid). */
    screenTypeId: string;
    /** Human-readable name, e.g. `LED Display`. */
    name: string;
    /** Optional long-form description. */
    description: string | null;
    /** ISO timestamp the record was created. */
    createdAt: string;
    /** User id that created the record. */
    createdBy: string | null;
    /** ISO timestamp the record was last updated. */
    updatedAt: string | null;
    /** User id that last updated the record. */
    updatedBy: string | null;
    /** ISO timestamp the record was soft-deleted, or null. */
    deletedAt: string | null;
    /** User id that soft-deleted the record, or null. */
    deletedBy: string | null;
}

/**
 * Cache value union for {@link ScreensService}.
 */
export type ScreenTypeCacheType = ApiScreenType | ApiScreenType[];

/**
 * Cache value union for single-screen reads in {@link ScreensService}.
 */
export type ScreenCacheType = ApiScreen | ApiScreenZonePlaylist[] | string[];

export interface ApiScreenInfo {
    screenName: string;
    screenTemplate: string;
    screenPlaylists: (Pick<ApiPlaylist, 'playlistId' | 'playlistName'> & { zone: string })[];
    /** True while the license plays a demo screen instead of a real screen. */
    isDemoScreen?: boolean;
    /** Id of the demo screen the license plays, when it plays one. */
    demoScreenId?: string | null;
}

/**
 * A license sent with `POST /api/screens`, which will play the new screen.
 */
export interface CreateScreenLicenseDto {
    /** Existing license id, or a client-made id when `isGenerated` is `true`. */
    licenseId: string;
    /** Install date, as an ISO timestamp. */
    installDate: string;
    /** Whether the API should create the license with `licenseId` instead of looking it up. */
    isGenerated: boolean;
}

/**
 * A zone playlist sent with `POST /api/screens`.
 */
export interface CreateScreenZoneDto {
    /** Template zone the playlist plays in. */
    templateZoneId: string;
    /** Existing playlist assigned to the zone. */
    playlistId: string;
}

/**
 * Body of `POST /api/screens`, which creates the screen with its template, zone playlists and
 * licenses in one call.
 *
 * @remarks The API requires a host and an owner; a demo screen has neither, so both are optional
 * here and left out of the request.
 */
export interface CreateScreenDto {
    /** User-defined label for the screen. */
    screenName: string;
    /** Optional description. */
    description?: string | null;
    /** Host location the screen is installed at. */
    hostLocationId?: string;
    /** Template layout assigned to the screen. */
    templateId: string;
    /** Owner id of the dealer that manages the screen; existing licenses must belong to it. */
    ownerId?: string;
    /** Screen type reference. */
    screenTypeId: string;
    /** Licenses that will play the screen. */
    licenses: CreateScreenLicenseDto[];
    /** Playlist assigned to each template zone. */
    zones?: CreateScreenZoneDto[] | null;
}

/**
 * A screen record as returned by `POST /api/screens`, `GET /api/screens` and
 * `GET /api/screens/:id`.
 */
export interface ApiScreen {
    /** Unique screen id. */
    screenId: string;
    /** User-defined label for the screen. */
    screenName: string;
    /** Optional description. */
    description: string | null;
    /** Host location the screen is installed at. */
    hostLocationId: string;
    /** Name of that host location. */
    hostLocationName?: string | null;
    /** Template layout the screen uses. */
    templateId: string;
    /** Name of that template. */
    templateName?: string | null;
    /** Owner id of the dealer that manages the screen. */
    ownerId: string;
    /** Business name of that dealer. */
    ownerName?: string | null;
    /** Alias of that dealer, e.g. `acme-001`. */
    dealerAlias?: string | null;
    /** Screen type reference. */
    screenTypeId: string;
    /** Name of that screen type. */
    screenTypeName?: string | null;
    /** Custom options; the Single Screen page keeps its notes under `notes`. */
    metadata?: Record<string, unknown> | null;
    /** ISO timestamp the screen was created. */
    createdAt: string;
    /** User id that created the screen. */
    createdBy: string;
    /** Name of the user that created (published) the screen. */
    createdByName?: string | null;
    /** ISO timestamp the screen was last updated */
    updatedAt?: string | null;
    /** User id that last updated the screen */
    updatedBy?: string | null;
    /** Tags attached to the screen */
    tags?: ApiScreenTag[] | null;
}

/** A tag attached to a screen, as returned by `GET /api/screens` */
export interface ApiScreenTag {
    /** Display label of the tag */
    tagLabel: string;
}

/** Cache value for the paginated screen list in {@link ScreensService} */
export type ScreenListCacheType = ApiGetAllResponse<ApiScreen>;

/**
 * Body of `PATCH /api/screens/:id`. Every field is optional; only what is sent changes.
 */
export interface UpdateScreenDto {
    /** User-defined label for the screen. */
    screenName?: string | null;
    /** Optional description. */
    description?: string | null;
    /** Host location the screen is installed at. */
    hostLocationId?: string | null;
    /** Template layout assigned to the screen */
    templateId?: string | null;
    /** Owner id of the dealer that manages the screen. */
    ownerId?: string | null;
    /** Screen type reference. */
    screenTypeId?: string | null;
    /** Custom options, as stringified JSON. */
    metadata?: string | null;
    /** Id of the user or system that made the update */
    updatedBy?: string | null;
}

/** Body of `POST /api/screen-zone-playlists`, which assigns a playlist to a zone that has none. */
export interface CreateScreenZonePlaylistDto {
    /** Screen receiving the playlist. */
    screenId: string;
    /** Template the screen uses. */
    templateId: string;
    /** Template zone the playlist plays in. */
    templateZoneId: string;
    /** Playlist to assign. */
    playlistId: string;
}

/**
 * A playlist assigned to one zone of a screen, as returned by `GET /api/screen-zone-playlists`.
 */
export interface ApiScreenZonePlaylist {
    /** Screen the playlist plays on. */
    screenId: string;
    /** Template the screen uses. */
    templateId: string;
    /** Template zone the playlist plays in. */
    templateZoneId: string;
    /** Playlist assigned to the zone. */
    playlistId: string;
}

/**
 * A license linked to a screen, as returned by `GET /api/license-screens`.
 */
export interface ApiLicenseScreenLink {
    /** Unique id of the link. */
    licenseScreenId: string;
    /** License that plays the screen. */
    licenseId: string;
    /** Screen the license plays. */
    screenId: string;
}

/** Weekly screen counts plus the backend-computed week-over-week change */
export interface ApiScreensStatsBucket {
    /** Screens created this week. */
    thisWeek: number;
    /** Screens created last week. */
    lastWeek: number;
    /** Screens created two weeks ago. */
    twoWeeksAgo: number;
    /** All screens ever created. */
    overall: number;
    /** Percent change of this week against last week (signed). */
    thisWeekChangePercent: number;
    /** Direction of this week's change. */
    thisWeekTrend: 'up' | 'down';
    /** Percent change of last week against two weeks ago (signed). */
    lastWeekChangePercent: number;
    /** Direction of last week's change. */
    lastWeekTrend: 'up' | 'down';
}

/** Response shape for GET /api/screens/stats */
export interface ApiScreensStats {
    /** Screen counts and week-over-week trends for all screens */
    totalScreens: ApiScreensStatsBucket;
}
