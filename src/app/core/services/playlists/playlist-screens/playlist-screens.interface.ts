/** Third Party Imports */
import { Playlist, ZoneData } from '@ntv360/component-pantry';

/** Local Imports */
import { DeviceControlSkippedLicense } from '../../device-control/device-control.interface';
import { ApiPagination } from '../../interfaces';
import { ApiPlaylistContent } from '../playlists.interface';

/** A license attached to a screen, as nested in the playlist screens and hosts endpoints */
export interface ApiPlaylistScreenLicense {
    /** License UUID */
    licenseId: string;
    /** License key UUID */
    licenseKey: string;
    /** Optional short label for the license */
    alias?: string | null;
    /** Whether the license is activated — read by the Play Where whitelist */
    isActivated?: boolean | null;
}

/** A screen assigned to a playlist (`PlaylistScreenDto`) */
export interface ApiPlaylistScreen {
    /** Screen UUID */
    screenId: string;
    /** Screen label, e.g. `TV #1 - Hallway` */
    screenName: string;
    /** Host location the screen is installed at */
    hostLocationId: string;
    /** Host location display name */
    hostLocationName?: string | null;
    /** Template the screen currently runs */
    templateId: string;
    /** Template display name, e.g. `NTV Standard Template` */
    templateName?: string | null;
    /** Dealer that owns the screen */
    ownerId: string;
    /** Dealer display name */
    ownerName?: string | null;
    /** Screen type UUID */
    screenTypeId: string;
    /** Screen type display name, e.g. `Ad` */
    screenTypeName?: string | null;
    /** Display name of the user who created the screen */
    createdByName?: string | null;
    /** Licenses attached to the screen */
    licenses: ApiPlaylistScreenLicense[];
}

/** A host location with its screens assigned to a playlist (`PlaylistHostDto`) */
export interface ApiPlaylistHost {
    /** Host location UUID */
    hostLocationId: string;
    /** Host location display name */
    hostLocationName: string;
    /** Distinct licenses across this host's assigned screens */
    licenseCount: number;
    /** Screens at this host that are assigned to the playlist */
    screens: ApiPlaylistScreen[];
}

/** Pagination meta of `GET /playlists/:id/hosts`, carrying the playlist's license total */
export interface ApiPlaylistHostsPagination extends ApiPagination {
    /** Distinct licenses across all of the playlist's screens, ignoring search and paging */
    totalLicenseCount: number;
}

/** Response of `GET /playlists/:id/hosts` */
export interface ApiPlaylistHostsResponse {
    /** One page of hosts */
    data: ApiPlaylistHost[];
    /** Response meta with the hosts pagination */
    meta: {
        /** Hosts pagination plus the playlist's license total */
        pagination: ApiPlaylistHostsPagination;
    };
}

/** One template zone of a screen preview (`PlaylistScreenPreviewZoneDto`) */
export interface ApiPlaylistScreenPreviewZone {
    /** Template zone UUID */
    templateZoneId: string;
    /** Zone display name, e.g. `Main` */
    name: string;
    /** Left offset within the template's canvas (1920×1080, or larger for e.g. 4K templates) */
    xPos: number;
    /** Top offset within the template's canvas */
    yPos: number;
    /** Zone width within the template's canvas */
    width: number;
    /** Zone height within the template's canvas */
    height: number;
    /** Zone background colour, e.g. `#4a6fa5` */
    background?: string | null;
    /** Render order, used as the zone's z-index */
    order: number;
    /** Playlist this zone plays, or null for a placeholder zone */
    playlistId: string | null;
    /** Name of the playlist this zone plays, or null for a placeholder zone */
    playlistName: string | null;
    /** Contents the zone plays in order; empty for a placeholder zone */
    contents: ApiPlaylistContent[];
}

/** Query sent to the playlist hosts and screens endpoints */
export interface PlaylistScreensQuery {
    /** 1-based page to fetch */
    page: number;
    /** Rows per page */
    limit: number;
    /** Screen name, host name, license alias or license key keyword */
    search?: string;
    /** API sort key, one of `PLAYLIST_SCREEN_SORT_FIELDS` on the API */
    sortBy?: string;
    /** Sort direction */
    sortOrder?: 'asc' | 'desc';
}

/** A screen assigned to a playlist, shared by the grid and list views */
export interface UiPlaylistScreen {
    /** Row identifier, equal to the screen ID */
    id: string;
    /** Screen the row describes */
    screenId: string;
    /** Screen label, e.g. `TV #1 - Hallway` */
    screenName: string;
    /** Licenses attached to the screen */
    licenseIds: string[];
    /** First license of the screen, the License column's link target; empty when unlicensed */
    licenseId: string;
    /** License keys shown in the License column, comma-separated, or `—` */
    licenseKey: string;
    /** Dealer that owns the screen */
    dealerId: string;
    /** Dealer display name, or `—` */
    dealer: string;
    /** Host the screen is installed at */
    hostId: string;
    /** Host display name, or `—` */
    host: string;
    /** Screen type, e.g. `Ad`, or `—` */
    type: string;
    /** Assigned template name, e.g. `NTV Standard Template`, or `—` */
    template: string;
    /** Display name of the user who created the screen, or `—` */
    createdBy: string;
    /** License alias; only set on the Play Where whitelist's one-row-per-license rows */
    alias?: string;
    /** Whether the license is active; only set on the Play Where whitelist's rows */
    isActive?: boolean;
    /** `Active` or `Inactive`; only set on one-row-per-license rows, for the table's Status column */
    licenseStatus?: string;
}

/** A host row in grid view with its screens */
export interface UiPlaylistHostGroup {
    /** Host identifier */
    hostId: string;
    /** Host display name */
    hostName: string;
    /** Distinct licenses across the host's screens, shown as "n License/s" */
    licenseCount: number;
    /** Screens at this host that match the current search */
    screens: UiPlaylistScreen[];
    /** The host's licenses across its screens, one row each, shown in the grid view */
    licenses: UiPlaylistScreen[];
}

/** One fetch of the grid view's hosts panel */
export interface UiPlaylistHostsPage {
    /** Host rows fetched so far */
    hosts: UiPlaylistHostGroup[];
    /** Hosts matching the search across all pages */
    totalHosts: number;
    /** Distinct licenses across all of the playlist's screens */
    totalLicenseCount: number;
}

/** One fetch of the list view's Assigned Screens table */
export interface UiPlaylistScreensPage {
    /** Screen rows fetched so far */
    screens: UiPlaylistScreen[];
    /** Screens matching the search across all pages */
    totalScreens: number;
}

/** Canvas size a template's zone coordinates are measured against */
export interface PreviewCanvas {
    /** Canvas width in pixels */
    width: number;
    /** Canvas height in pixels */
    height: number;
}

/** Live layout of one screen for the preview panel */
export interface UiScreenPreview {
    /** Screen the preview belongs to */
    screenId: string;
    /** Template zones scaled into 1920×1080 canvas units, whatever the template's own canvas */
    zones: ZoneData[];
    /** Content playing in each zone, matched by `ZoneData.playlistId` */
    playlists: Playlist[];
}

/** Parameters for fetching a screen's preview */
export interface PlaylistScreenPreviewRequest {
    /** Playlist whose contents the preview shows */
    playlistId: string;
    /** Screen whose layout to load */
    screenId: string;
    /** Push count of the session; a new value forces a refetch */
    pushVersion: number;
}

/** Push Updates request */
export interface PlaylistPushUpdatesPayload {
    /** Playlist whose updates are pushed */
    playlistId: string;
    /** Licenses to update; null updates every license tied to the playlist */
    licenseIds: string[] | null;
    /** Licenses the push reaches, shown in the result modal */
    licenseCount: number;
}

/** Outcome of a push to one or more licenses */
export interface PlaylistScreensPushResult {
    /** Licenses the update was sent to */
    licenseCount: number;
    /** Licenses device control skipped, with the reason for each */
    skipped: DeviceControlSkippedLicense[];
    /** ISO timestamp of the push */
    pushedAt: string;
    /** Device control request ID; links the push to its live progress events. Null when nothing was sent */
    reqId: string | null;
    /** Dispatched licenses whose device reported a `failed` outcome */
    failedCount: number;
    /** True when some dispatched licenses never reported a terminal outcome within the wait window */
    timedOut: boolean;
}

/** Where one license stands in a playlist's latest push */
export type ApiPlaylistPushLicenseStatus = 'pending' | 'updating' | 'done' | 'offline' | 'failed';

/** One license row of Push Status (Proposed) */
export interface ApiPlaylistPushLicense {
    /** License UUID */
    licenseId: string;
    /** License key shown under the alias */
    licenseKey: string;
    /** Short label for the license, or null when it has none */
    licenseAlias: string | null;
    /** Screen the license drives */
    screenId: string;
    /** Screen label, e.g. `Counter Menu Board` */
    screenName: string;
    /** Where the license stands in the latest push */
    status: ApiPlaylistPushLicenseStatus;
    /** Download progress from 0 to 100 while `updating`, otherwise null */
    progress: number | null;
    /** What the device reported, e.g. `Up to date`; null before it reports */
    message: string | null;
    /** ISO timestamp of the device's last report, or null before it reports */
    updatedAt: string | null;
}

/** A host location and its licenses in Push Status (Proposed) */
export interface ApiPlaylistPushHost {
    /** Host location UUID */
    hostLocationId: string;
    /** Host location display name */
    hostLocationName: string;
    /** Street address shown beside the name, or null when unknown */
    address: string | null;
    /** Licenses of the host's screens assigned to the playlist */
    licenses: ApiPlaylistPushLicense[];
}

/** Reply of `GET /api/playlists/:id/push-status` (Proposed): every license of the playlist */
export interface ApiPlaylistPushStatus {
    /** Playlist the status belongs to */
    playlistId: string;
    /** ISO timestamp of the latest push, or null when the playlist was never pushed */
    lastPushedAt: string | null;
    /** Hosts with their licenses */
    hosts: ApiPlaylistPushHost[];
}
