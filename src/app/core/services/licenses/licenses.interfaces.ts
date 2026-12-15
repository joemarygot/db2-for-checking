import { BaseQueryParams } from '@shared';
import { ApiGetAllResponse } from '../interfaces';

/**
 * Valid values for metadata fields across the application.
 *
 * @description
 * Supports primitives, nested metadata records, and arrays of metadata values.
 * This union type ensures that metadata remains serializable for API requests.
 */
export type MetadataValue =
    | string
    | number
    | boolean
    | null
    | undefined
    | { [key: string]: MetadataValue }
    | MetadataValue[];

/**
 * A collection of metadata values indexed by string keys.
 */
export type MetadataRecord = Record<string, MetadataValue>;

/**
 * Data transfer object for creating a new license.
 * Omits server-generated fields like `id` and `screenshot`.
 */
export type CreateLicenseDto = Omit<ApiLicense, 'id' | 'screenshot'>;

/**
 * Data transfer object for updating an existing license.
 * All fields are optional to support partial updates.
 */
export type UpdateLicenseDto = Partial<Omit<CreateLicenseDto, 'hostLocationId'>> & {
    /** Host the license is assigned to; `null` unassigns it from its host */
    hostLocationId?: string | null;
};

/**
 * INTERFACE BASED ON THE API RESPONSE
 */

export interface LicenseOwner {
    userId: string;
    username: string;
    emailAddress: string;
    firstName: string;
    lastName: string;
    contactNumber: string;
    profilePicture: string | null;
    auth0UserId: string;
    statusId: number;
    lastLoginAt: string | null;
    metadata: MetadataRecord | null;
    createdAt: string;
    updatedAt: string;
    createdBy: string;
    updatedBy: string;
    deletedAt: string | null;
    deletedBy: string;
    organizationIdSignin: string;
}

export interface HostLocation {
    hostLocationId: string;
    sourceType: string;
    googlePlaceId: string | null;
    ownerId: string;
    hostLocationName: string;
    businessName: string;
    category: string;
    contactPerson: string | null;
    contactNumber: string;
    emailAddress: string | null;
    addressLine1: string;
    addressLine2: string | null;
    city: string;
    state: string;
    region: string;
    zip: string;
    country: string;
    latitude: string;
    longitude: string;
    boundaryId: string;
    timezoneId: number;
    notes: string | null;
    installDate: string | null;
    statusId: number | null;
    logo: string | null;
    businessHours: unknown | null;
    metadata: MetadataRecord | null;
    createdBy: string;
    createdAt: string;
    updatedBy: string;
    updatedAt: string | null;
    deletedAt: string | null;
    deletedBy: string;
}

export interface LicenseStatus {
    statusId: number;
    statusLabel: string;
    description: string;
    createdBy: string;
    updatedBy: string;
    createdAt: string;
    updatedAt: string;
}

export interface DeviceStatus {
    licenseId: string;
    displayStatus: boolean;
    piStatus: boolean;
    playerStatus: boolean;
    tvDisplayStatus: boolean;
    tvPowerStatus: boolean;
    isCecEnabled: boolean;
    updatedAt: string;
}

export interface DeviceInfo {
    licenseId: string;
    macAddress: string | null;
    serialKey: string | null;
    machineId: string | null;
    memory: string | null;
    totalStorage: string | null;
    freeStorage: string | null;
    publicIp: string | null;
    prevPublicIp: string | null;
    anydeskId: string | null;
    tvBrand: string | null;
    rpiModel: string | null;
    localDatetime: string | null;
    backgroundImageUrl: string | null;
    updatedAt: string;
}

export interface LicenseTag {
    tagId: string;
    tagLabel: string;
    color: string;
}

/** Clock reading the API sends alongside a period's display string. */
export interface BusinessHourClock {
    hour: number;
    minute: number;
    second: number;
}

/** A single open-to-close window within a business day. */
export interface BusinessHourPeriod {
    id: string;
    open: string;
    close: string;
    day_id: number;
    openingHourData: BusinessHourClock;
    closingHourData: BusinessHourClock;
}

/** One day of a host's weekly business hours, as returned on the license payload. */
export interface BusinessHourDay {
    id: number;
    day: string;
    label: string;
    status: boolean;
    periods: BusinessHourPeriod[];
}

/** One row of the weekly business-hours schedule, ready for list rendering. */
export interface BusinessHoursScheduleRow {
    /** Short day name, e.g. `"Mon"`. */
    day: string;
    /** Display hours, e.g. `"Open 24 hours"` or `"Closed"`. */
    hours: string;
    /** Whether the row is the current day in the host's timezone. */
    isToday: boolean;
}

export interface AnyDesk {
    id?: string | null;
    password?: string | null;
}

/**
 * The screen a license drives, expanded on the license payload.
 *
 * @remarks Only `screenName` is read today — the Screen column on the single-dealer licenses table
 * renders it, and the API orders that column by `screen.screenName`. The rest of the record is
 * typed as it comes back so a later column has the field to reach for.
 */
export interface ApiLicenseScreen {
    screenId: string;
    screenName: string;
    description: string | null;
    hostLocationId: string;
    templateId: string;
    ownerId: string;
    screenTypeId: string;
    metadata: MetadataRecord | null;
    createdAt: string;
    createdBy: string;
    updatedAt: string | null;
    updatedBy: string;
    deletedAt: string | null;
    deletedBy: string;
}

//MAIN
export interface ApiLicense {
    licenseId?: string;
    licenseKey?: string;
    ownerId?: string;
    hostLocationId?: string;
    alias?: string | null;
    installRequestDate?: string | null;
    installDate?: string | null;
    isActivated?: boolean;
    isRegistered?: boolean;
    statusId?: number | null;
    screenshotUrl?: string | null;
    createdAt?: string;
    createdBy?: string;
    updatedAt?: string;
    updatedBy?: string;
    deletedAt?: string | null;
    deletedBy?: string;
    owner?: LicenseOwner;
    hostLocation?: HostLocation;
    status?: LicenseStatus;
    deviceStatus?: DeviceStatus;
    deviceInfo?: DeviceInfo;
    tags?: LicenseTag[];
    dealer?: string;
    anyDesk?: AnyDesk;
    /** Null for a license with no screen assigned. */
    screen?: ApiLicenseScreen | null;
    metadata?: MetadataRecord | null;
    internetMetric?: InternetMetric | null;
    playerInfo?: PlayerInfo;
    licenseTimestamp?: LicenseTimestamp;
    businessHours?: BusinessHourDay[] | string | null;
}

export interface InternetMetric {
    internetMetricId: string;
    licenseId: string;
    downloadMbps: string;
    uploadMbps: string;
    pingMs: string;
    internetType: string;
    dateCreated: string;
}

export interface PlayerInfo {
    licenseId: string;
    piSocketId: string;
    serverVersion: string;
    uiVersion: string;
    nodeVersion: string;
    chromiumVersion: string;
    updatedAt: Date;
}

export interface LicenseTimestamp {
    licenseId: string;
    displayStatus: boolean;
    /** When the player last came online. */
    timeIn?: string | null;
    /** When the player last went offline. */
    timeOut?: string | null;
    /** When the player last pulled new content. */
    contentsUpdated?: string | null;
    updatedAt: Date;
}

/**
 * The license-status groupings the API's `orderByLicenseStatus` query param accepts.
 *
 * @remarks
 * Ordering, not filtering: the matching licenses are grouped at the top of the list and the rest
 * follow in the request's own sort order, so nothing is dropped from the result set.
 */
export type LicenseStatusOrderBy = 'online' | 'offline' | 'display_on' | 'display_off';

/**
 * The license-status checklist values the API's `licenseStatus` query param accepts.
 *
 * @remarks
 * Filtering, not ordering: several values combine with OR semantics, so a request carrying
 * `['unassigned', 'inactive']` answers with the union of the two rather than their intersection.
 * The server owns what each value means — notably the `offline_*` windows, which the client used
 * to approximate with its own `status.updatedAt` date maths.
 */
export type LicenseStatusFilter =
    | 'assigned'
    | 'online'
    | 'offline'
    | 'offline_5_days'
    | 'offline_6_30_days'
    | 'offline_over_30_days'
    | 'pending'
    | 'unassigned'
    | 'inactive'
    | 'recent_installs'
    | 'ready_for_pairing'
    | 'pending_install'
    | 'disabled';

/**
 * Request parameters for fetching a paginated list of licenses.
 *
 * @remarks
 * Set `omitDefaultLimit` to skip the client default `limit=15` so the request carries no `limit`
 * query param (backend decides page size / returns full result set).
 */
export interface LicenseQueryParams extends BaseQueryParams {
    omitDefaultLimit?: boolean;

    /** Groups the licenses matching this status at the top of the list — see {@link LicenseStatusOrderBy}. */
    orderByLicenseStatus?: LicenseStatusOrderBy;

    /** Narrows to the licenses matching any of these statuses — see {@link LicenseStatusFilter}. */
    licenseStatus?: LicenseStatusFilter[];
}

export interface ApiChecklists {
    checklistId: string;
    title: string;
    description: string;
    entityId: number;
    items: ApiChecklistItem;
    createdAt: string;
    createdBy: string;
    updatedAt: string;
    updatedBy: string;
    deletedAt: string | null;
    deletedBy: string | null;
}

export interface ApiChecklistItem {
    label: string;
    required: boolean;
}

export interface ApiChecklistItems {
    steps: ApiChecklistItem[];
}

export interface LicenseStatsMetric {
    thisWeek: number;
    lastWeek: number;
    twoWeeksAgo: number;
    overall: number;
}

export interface PlayerMetric {
    appDescription: string;
    currentVersion: string;
    dateCreated: string;
    dateUpdated: string;
}

export interface LicenseStats {
    totalAds: LicenseStatsMetric;
    totalMenu: LicenseStatsMetric;
    totalClosed: LicenseStatsMetric;
    totalUnassigned: LicenseStatsMetric;
    totalLicenses: LicenseStatsMetric;
    playerUi: PlayerMetric;
    playerServer: PlayerMetric;
}

export interface ApiPlaylistContentMetadata {
    capType: string;
    priority: number;
    playbackMode: string;
}

export interface ApiPlaylistContentMedia {
    title: string;
    file_type: string;
    file_name: string;
    thumbnail: string | null;
    duration: number;
    url?: string;
    fileType?: string;
    fileName?: string;
    fileSize?: number;
}

export interface ApiLicensePlaylistContent {
    playlistContentId: string;
    playlistId: string;
    contentType: string;
    contentId: string;
    channelId: string;
    sourcePlaylistContentId: string;
    sequence: number;
    duration: number;
    isFullscreen: boolean;
    metadata: ApiPlaylistContentMetadata | null;
    createdAt: string;
    createdBy: string;
    updatedAt: string;
    updatedBy: string;
    deletedAt: string | null;
    deletedBy: string;
    content: ApiPlaylistContentMedia | null;
}

export interface ApiEntityChecklist {
    entityChecklistId: string;
    targetId: string;
    checklistId: string;
    items: ApiChecklistItem;
    createdAt: string;
    createdBy: string;
    updatedAt: string;
    updatedBy: string;
    deletedAt: string | null;
    deletedBy: string | null;
}

export interface LicenseWeekStat {
    thisWeek: number;
    lastWeek: number;
    twoWeeksAgo: number;
    overall: number;
}

export interface LicenseAppVersion {
    appDescription: string;
    currentVersion: string;
    dateCreated: string;
    dateUpdated: string | null;
}

export interface ApiLicenseStats {
    totalAds: LicenseWeekStat;
    totalMenu: LicenseWeekStat;
    totalClosed: LicenseWeekStat;
    totalUnassigned: LicenseWeekStat;
    totalLicenses: LicenseWeekStat;
    playerUi: LicenseAppVersion;
    playerServer: LicenseAppVersion;
}

/**
 * Type alias for all possible response types stored in the Licenses cache.
 */
export type LicensesCacheType =
    | ApiGetAllResponse<ApiLicense>
    | ApiLicense
    | DeviceStatus
    | InternetMetric
    | ApiGetAllResponse<InternetMetric>
    | DeviceInfo
    | ApiGetAllResponse<DeviceInfo>
    | PlayerInfo
    | LicenseTimestamp
    | ApiGetAllResponse<ApiChecklists>
    | ApiChecklists
    | ApiGetAllResponse<ApiEntityChecklist>
    | ApiEntityChecklist
    | LicenseStats
    | UiLicenseContentStats
    | ApiLicensePlaylistContent[]
    | ApiGetAllResponse<ApiLicensePlaylistContent>
    | null
    | void;

/**Payload for linking a license to whichever device is currently displaying a pairing code. */
export interface LinkLicenseDeviceDto {
    /** The 6-character pairing code shown on the device's pairing screen. */
    code: string;
}

/**
 * Acknowledgement returned by `POST /api/licenses/{licenseId}/link`.
 *
 * @remarks
 * PulseCore's own `LobbyAck`, passed straight through. It confirms only that the delivery request
 * was accepted — not that the device paired. Pairing completion is detected by polling
 * `GET /api/licenses/:id/device-info` for a populated `serialKey`.
 */
export interface LinkLicenseDeviceAck {
    status?: string;
    /** Name of the device that took the license, such as `TV Display 301`. */
    deviceName?: string;
}

/**
 * `eventKey` values accepted by `POST /api/device-control` that the "Take Actions" menu
 * actually wires up.
 *
 * @remarks
 * PulseCore's device-control endpoint supports a much larger set of player-control events
 * (reboot, sendCecCommand, captureScreenshot, listScreenshots, gatherTelemetry, getTelemetry,
 * getDeviceStatus, getTimezone, setTimezone, getTime, getRpiTime, getAuditLog, deliverLicense —
 * see its `DeviceControlEventDto`). Per the backend team (NTV-493), only `getDeviceStatus` and
 * `reboot` (reboots the Pi itself, not just the player software) are functional so far — extend
 * this union once more commands (e.g. sync content, reboot player) are confirmed working.
 * `captureScreenshot` is listed for the single dealer Licenses tab's Screenshot action (NTV-566);
 * the API accepts it, but the backend has not confirmed it works yet.
 */
export type DeviceControlEventName =
    | 'getDeviceStatus'
    | 'reboot'
    | 'getTelemetry'
    | 'gatherTelemetry'
    | 'captureScreenshot'
    | 'unlinkLicense';

/** Dispatch receipt returned by `gatherTelemetry`. */
export interface ApiGatherTelemetryAck {
    /** Correlates the dispatch with its player events */
    reqId: string;
    /** Human-readable dispatch note from PulseCore, e.g. confirming the request was accepted */
    message: string;
    /** True when PulseCore's 5-minute cooldown applied: nothing new was sent and `reqId` is the earlier run's */
    cooledDown?: boolean;
}

/**
 * Request body for `POST /api/device-control` (PulseCore's `DeviceControlEventDto`).
 */
export interface DeviceControlEventDto {
    /** Player-control event to dispatch to the device(s). */
    eventKey: DeviceControlEventName;

    /** License IDs of the target devices. Omit for whole-fleet events. */
    licenseIds?: string[];

    /** Extra event-specific parameters. Unused by `getDeviceStatus`/`reboot` today. */
    params?: Record<string, unknown>;
}

/**
 * One device in PulseCore's live status reading (`getDeviceStatus`).
 */
export interface ApiDeviceStatusEntry {
    /** Serial of the physical player */
    serial: string;
    /** `Online` or `Offline` */
    status: string;
    /** RFC3339 timestamp of the device's last heartbeat */
    lastSeen: string;
    /** Whether the device's certificate authority is ready */
    caReady: string;
    /** RFC3339 timestamp of the last recovery; absent if it never recovered */
    lastRecoveryAt?: string;
    /** Device platform; empty until the first heartbeat */
    platform: string;
}

/**
 * `POST /api/device-control` response for `getDeviceStatus`.
 *
 * @remarks
 * A read-only event: the response is the result itself, with no `reqId` and no follow-up
 * WebSocket events to wait for.
 */
export interface ApiDeviceStatusResponse {
    /** Devices in the reading */
    count: number;
    /** Devices reporting `Online` */
    onlineCount: number;
    /** Devices reporting `Offline` */
    offlineCount: number;
    /** Per-device readings; a single license yields at most one */
    devices: ApiDeviceStatusEntry[];
}

/** A telemetry field reported with the moment PulseCore last heard it. */
export interface ApiTelemetryReading<T> {
    /** The reading itself */
    value: T;
    /** RFC3339 timestamp the reading was last reported at */
    reportedAt: string;
}

/** Display status reading in `getTelemetry` — `state`/`source` replace the single `value` shape. */
export interface ApiDisplayStatusReading {
    /** e.g. `'connected'` */
    state: string;
    /** e.g. `'hdmi'` */
    source: string;
    /** RFC3339 timestamp the reading was last reported at */
    reportedAt: string;
}

/** Live network throughput reading in `getTelemetry`. */
export interface ApiSpeedtestReading {
    downloadMbps: number;
    uploadMbps: number;
    pingMs: number;
    /** RFC3339 timestamp the reading was last reported at */
    reportedAt: string;
}

/** Live storage reading in `getTelemetry`. */
export interface ApiStorageReading {
    usedPercent: number;
    usedGb: number;
    totalGb: number;
    /** RFC3339 timestamp the reading was last reported at */
    reportedAt: string;
}

/** Live RAM reading in `getTelemetry`. */
export interface ApiRamReading {
    usedPercent: number;
    totalMb: number;
    /** RFC3339 timestamp the reading was last reported at */
    reportedAt: string;
}

/** Live public IP reading in `getTelemetry` — timestamped by `changedAt`, not `reportedAt`. */
export interface ApiPublicIpReading {
    /** The device's current public IP */
    current: string;
    /** RFC3339 timestamp the IP last changed */
    changedAt: string;
}

/**
 * `POST /api/device-control` response data for `getTelemetry`.
 *
 * @remarks
 * Read-only: fired directly on Single License page load, and again after a `gatherTelemetry`
 * trigger's WS event reports `done` — `gatherTelemetry` only starts the on-device collection,
 * this is what reads the result back (see {@link DeviceControlEventName}).
 */
export interface ApiDeviceTelemetry {
    /** Serial of the physical player */
    serial: string;
    /** `'Online'` or `'Offline'` */
    piStatus: string;
    /** RFC3339 timestamp of the device's last boot */
    lastBootAt: string;
    /** RFC3339 timestamp of the device's last disconnect */
    lastDisconnectAt: string;
    /** RFC3339 timestamp of the device's last telemetry update */
    lastUpdatedAt: string;
    playerStatus?: ApiTelemetryReading<string>;
    tvStatus?: ApiTelemetryReading<string>;
    displayStatus?: ApiDisplayStatusReading;
    connectionType?: ApiTelemetryReading<string>;
    speedtest?: ApiSpeedtestReading;
    storage?: ApiStorageReading;
    ram?: ApiRamReading;
    piModel?: ApiTelemetryReading<string>;
    publicIp?: ApiPublicIpReading;
    macAddress?: ApiTelemetryReading<string>;
}

/** One category of a license's asset and play-time breakdown. */
export interface UiLicenseContentStatsCategory {
    /** Stable key of the category, e.g. `hosts`. */
    key: string;
    /** Display label of the category. */
    label: string;
    /** Number of assets in the category. */
    assetCount: number;
    /** Share of all assets, in percent. */
    assetPercent: number;
    /** Play time of the category, in seconds. */
    durationSeconds: number;
    /** Share of all play time, in percent. */
    durationPercent: number;
}

/** Asset and play-time breakdown of a license's whitelisted playlist contents. */
export interface UiLicenseContentStats {
    /** Number of assets across every category. */
    totalAssets: number;
    /** Play time across every category, in seconds. */
    totalDurationSeconds: number;
    /** Breakdown per category. */
    categories: UiLicenseContentStatsCategory[];
}
