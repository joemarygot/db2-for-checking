import { UpdateUserClientAssignmentDto, UpdateUserDto } from '@core/dto';
import { BaseQueryParams, DateStamp } from '@shared';
import { ApiClientType, ApiGetAllResponse, ApiSingleResponse } from '../interfaces';
import {
    ApiLicenseScreen,
    LicenseStatusFilter,
    LicenseStatusOrderBy,
    MetadataRecord,
} from '../licenses/licenses.interfaces';
import { ApiPlaylist } from '../playlists/playlists.interface';
import { ApiUser } from '../users/users.interface';

/**
 * User block for `PATCH /api/dealers/:userId` (includes the id field the BFF expects).
 *
 * @remarks `auth0UserId` rides along as an optional field of {@link UpdateUserDto}; only send it
 * when the record actually carries one, so a blank value never overwrites a linked Auth0 account.
 */
export type DealerPatchUserBody = UpdateUserDto & Pick<ApiUser, 'userId'>;

/**
 * `clientInformation` block for `PATCH /api/dealers/:userId`.
 *
 * @remarks Every field is optional — the endpoint is partial by contract, so send only what changed.
 */
export type DealerPatchClientInformationBody = Partial<
    Pick<
        ApiClientInformation,
        | 'clientTypeId'
        | 'businessName'
        | 'ownerId'
        | 'region'
        | 'state'
        | 'city'
        | 'address'
        | 'zip'
        | 'alias'
        | 'dateActivated'
        | 'logoUrl'
        | 'updatedBy'
    >
> & {
    /**
     * JSON-encoded **string**, not an object — e.g. `'{"contactPerson":"Jane Smith"}'`.
     * Reads back from `ApiClientInformation` as a parsed `MetadataRecord`, so serialize
     * on the way out and merge onto the existing record to avoid dropping other keys.
     */
    metadata?: string;
};

/**
 * Body for `PATCH /api/dealers/:userId` when updating dealer account details.
 *
 * @remarks Every block is optional and partial. `userClientAssignment` may be sent at the top level
 * or nested inside {@link DealerPatchUserBody}; both reach the same record, so pick one per request
 * rather than sending conflicting copies.
 */
export interface DealerPatchBody {
    user?: DealerPatchUserBody;
    clientInformation?: DealerPatchClientInformationBody;
    /** Client/role association to update alongside the dealer account. */
    userClientAssignment?: UpdateUserClientAssignmentDto;
    /** Dealer activation flag — `true` activates the dealer, `false` deactivates it. */
    status?: boolean;
}

export type { MetadataRecord };

/** Disregard for now, but I will be using this soon, and will
 * be removing the old ApiDealer interfaces
 */
export interface ApiDealerNew {
    user: ApiUser;
    clientInformation: ApiClientInformation;
}

export interface ApiClientInformation {
    clientInformationId: string;
    clientTypeId: string;
    businessName: string;
    region?: string;
    state?: string;
    city?: string;
    address?: string;
    zip?: string;
    alias?: string;
    dateActivated?: string;
    logoUrl?: string;
    metadata: MetadataRecord | null;
    ownerId: string;
    createdAt: string;
    updatedAt: string;
    createdBy: string;
    updatedBy: string;
}

/**
 * Main dealer metadata and configuration entity.
 */
export interface ApiDealer {
    clientInformationId: string;
    clientTypeId: string;
    businessName: string;
    region?: string;
    state?: string;
    city?: string;
    address?: string;
    zip?: string;
    alias?: string;
    dateActivated?: string;
    logoUrl?: string;
    metadata: MetadataRecord | null;
    ownerId: string;
    createdAt: string;
    updatedAt: string;
    createdBy: string;
    updatedBy: string;
}

/**
 *
 */
export interface ApiDealerMetrics {
    thisWeek: number;
    lastWeek: number;
    twoWeeksAgo: number;
    overall: number;
}

/**
 * Status lookup row embedded in a dealer record.
 *
 * @remarks The audit columns come back `null` on seeded lookup rows, so all four are nullable
 * rather than merely optional.
 */
export interface DealerStatusInformation {
    statusId: number;
    statusLabel: string;
    description?: string;
    createdBy?: string | null;
    updatedBy?: string | null;
    createdAt: string | null;
    updatedAt: string | null;
}

/** License counts in a dealer record's `licenses` block. */
export interface DealerLicenseInfo {
    total: number;
    unassigned: number;
    online: number;
    offline: number;
    active: number;
    inactive: number;
    /** Licenses reporting a wired connection. */
    lan: number;
    /** Licenses reporting a wireless connection. */
    wifi: number;
}

/** Host counts in a dealer record's `hosts` block. */
export interface DealerHostInfo {
    total: number;
    schedule: number;
    active: number;
    inactive: number;
}

/** Notification and permission flags on `user.userSettings`. */
export interface DealerUserSettings {
    userId: string;
    allowEmail: boolean;
    allowTargetReleasePermission: boolean;
}

/**
 * A client/role association under `user.userClientAssignments`.
 *
 * @remarks Wider than {@link ApiUser}'s inline assignment shape — it also carries
 * `clientInformationId`, `organizationId` and the expanded `clientInformation` record.
 */
export interface DealerUserClientAssignment {
    userClientAssignmentId: string;
    userId: string;
    clientTypeId: string;
    clientTypeName?: string;
    clientInformationId: string;
    organizationId?: string;
    roleId: string;
    roleName?: string;
    createdBy?: string;
    updatedBy?: string;
    createdAt?: string;
    updatedAt?: string;
    clientInformation?: ApiClientInformation;
}

export interface DealerUserInfo {
    userId: string;
    username: string;
    emailAddress: string;
    firstName: string;
    lastName: string;
    contactNumber: string | null;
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
    /**
     * Auth0 email verification state, `null` when the address was never verified. Optional because
     * only the flat `GET /api/users/:id` shape carries it — the nested `GET /api/dealers` user
     * block does not.
     */
    emailVerified?: boolean | null;
    /** ISO timestamp of the last Auth0 password reset; same flat-shape-only caveat as above. */
    lastPasswordReset?: string | null;
    /** Client/role associations, each with its own expanded `clientInformation`. */
    userClientAssignments?: DealerUserClientAssignment[];
    /** Client information nested under `user`, duplicating the record's top-level block. */
    clientInformation?: ApiClientInformation;
    /** Notification and permission flags for the account. */
    userSettings?: DealerUserSettings;
}

/** Advertiser counts in a dealer record's `advertisers` block. */
export interface DealerAdvertiserInfo {
    total: number;
    active: number;
    inactive: number;
}

export interface ApiDealerStats {
    totalDealers: ApiDealerMetrics;
    inactiveDealers: ApiDealerMetrics;
    activeDealers: ApiDealerMetrics;
}

export interface DealerStatsMetric {
    thisWeek: number;
    lastWeek: number;
    overall: number;
}

export interface DealerStats {
    totalDealers: DealerStatsMetric;
}

/**
 * Dealer counts per setup-progress state for a single bucket (a month or a week).
 * Any state may be `null` when the API has no value for it.
 */
export interface ApiDealerSetupProgressCounts {
    onboarding: number | null;
    new: number | null;
    active: number | null;
    inactive: number | null;
}

/**
 * A single month of dealer setup-progress statistics, plus its per-week breakdown.
 *
 * @remarks
 * `month` is 1-based (1 = January). `week` is keyed by week-of-month as a string
 * (`'1'`–`'4'`); read it with bracket access (`entry.week['1']`) per `noPropertyAccessFromIndexSignature`.
 */
export interface ApiDealerSetupProgressStat extends ApiDealerSetupProgressCounts {
    month: number;
    week: Record<string, ApiDealerSetupProgressCounts>;
}

/**
 * License risk counts per risk band for a single bucket (a month or a week).
 */
export interface ApiDealerRiskCounts {
    onTrack: number;
    atRisk: number;
    highRisk: number;
}

/**
 * A single month of dealer license risk statistics, plus its per-week breakdown.
 *
 * @remarks
 * `month` is 1-based (1 = January). `week` is keyed by week-of-month as a string
 * (`'1'`–`'4'`); read it with bracket access (`entry.week['1']`) per `noPropertyAccessFromIndexSignature`.
 */
export interface ApiDealerRiskStat extends ApiDealerRiskCounts {
    month: number;
    week: Record<string, ApiDealerRiskCounts>;
}

/**
 * A dealer's license risk band.
 *
 * @remarks The same three bands the risk-stats chart counts — see {@link ApiDealerRiskCounts}.
 */
export type DealerRiskStatus = 'onTrack' | 'atRisk' | 'highRisk';

export interface ApiDealerInformation {
    user: DealerUserInfo;
    clientInformation: ApiClientInformation;
    status: DealerStatusInformation;
    userClientAssignmentId: string;
    licenses: DealerLicenseInfo;
    hosts: DealerHostInfo;
    advertisers: DealerAdvertiserInfo;
    age: number;
    /** Risk band for the dealer, driving the single-dealer header badge. */
    riskStatus: DealerRiskStatus;
    userId?: string;
}

/**
 * Paginated dealer list response returned by the dealers endpoint.
 */
export interface ApiDealerListResponse extends ApiGetAllResponse<ApiDealerInformation> {}

export interface ApiDealerTableRecord {
    dealerAlias: string;
    businessName: string;
    contactPerson: string;
    /** Pre-formatted for display (`"N month(s)"`); the API's raw `age` is in days. */
    age: string;
    licenses: DealerLicenseInfo;
    hosts: DealerHostInfo;
    advertisers: DealerAdvertiserInfo;
    status: string;
    actions?: null;
    clientInformation?: ApiClientInformation;
    riskStatus?: DealerRiskStatus;
}

export interface ApiDealerHost extends DateStamp {
    hostDealerOwnershipId: string;
    dealerOwnerId: string;
    hostLocationId: string;
    hostOwnerId: string;
}

export interface ApiDealerAdvertiser extends DateStamp {
    dealerAdvertiserOwnershipId: string;
    dealerOwnerId: string;
    advertiserLocationId: string;
    advertiserOwnerId: string;
}

export interface ApiPaginationInformation {
    totalCount: number;
    page: number;
    limit: number;
    totalPages: number;
    hasNextPage: boolean;
    hasPreviousPage: boolean;
}

export interface ApiMetadata {
    timestamp: string;
    statusCode: number;
    pagination: ApiPaginationInformation;
}

/** A single `{ open, close }` business-hours slot, keyed by weekday. */
export interface ApiDealerLicenseBusinessHourSlot {
    open: string;
    close: string;
}

/** Weekday → opening hours map (e.g. `mon`, `tue`). */
export type ApiDealerLicenseBusinessHours = Record<string, ApiDealerLicenseBusinessHourSlot>;

/** A label/id tag attached to a license or host location. */
export interface ApiDealerLicenseTag {
    tagId: string;
    tagLabel: string;
    /**
     * Hex colour the tag's chip is painted with, e.g. `#f5acc4`.
     *
     * @remarks Chosen per tag when it is created, so it belongs to the payload rather than any
     * palette on this side. Nullable because an older tag can predate the colour.
     */
    color: string | null;
}

/** Host location a license is installed at, embedded in the dealer-licenses response. */
export interface ApiDealerLicenseHostLocation {
    hostLocationId: string;
    sourceType: string;
    googlePlaceId: string | null;
    ownerId: string;
    dealerName: string;
    tags: ApiDealerLicenseTag[];
    hostLocationName: string;
    category: string;
    contactPerson: string;
    contactNumber: string;
    emailAddress: string;
    addressLine1: string;
    addressLine2: string | null;
    city: string;
    state: string;
    region: string;
    zip: string;
    country: string;
    latitude: number;
    longitude: number;
    boundaryId: string | null;
    timezoneId: number;
    notes: string | null;
    installDate: string | null;
    statusId: number;
    logo: string | null;
    businessHours: ApiDealerLicenseBusinessHours;
    metadata: MetadataRecord;
    createdBy: string;
    createdAt: string;
    updatedBy: string | null;
    updatedAt: string | null;
    deletedAt: string | null;
    deletedBy: string | null;
}

/** Real-time device status flags for a license's player hardware. */
export interface ApiDealerLicenseDeviceStatus {
    licenseId: string;
    displayStatus: boolean;
    piStatus: boolean;
    playerStatus: boolean;
    tvDisplayStatus: boolean;
    tvPowerStatus: boolean;
    isCecEnabled: boolean;
    updatedAt: string;
}

/** Hardware/network info reported by a license's device. */
export interface ApiDealerLicenseDeviceInfo {
    licenseId: string;
    macAddress: string;
    serialKey: string;
    machineId: string;
    memory: string;
    totalStorage: string;
    freeStorage: string;
    publicIp: string;
    prevPublicIp: string | null;
    anydeskId: string;
    tvBrand: string;
    rpiModel: string;
    localDatetime: string;
    backgroundImageUrl: string | null;
    updatedAt: string;
}

/** Play/report timestamps for a license. */
export interface ApiDealerLicenseTimestamp {
    licenseId: string;
    timeIn: string | null;
    timeOut: string | null;
    contentsUpdated: string | null;
    updatedAt: string | null;
}

/**
 * Player runtime versions and startup times for a license.
 *
 * @remarks Distinct from {@link PlayerInfo} on the licenses service — this shape also carries
 * `previousStartup`/`currentStartup` and reports every timestamp as an ISO string.
 */
export interface ApiDealerLicensePlayerInfo {
    licenseId: string;
    piSocketId: string | null;
    serverVersion: string | null;
    uiVersion: string | null;
    nodeVersion: string | null;
    chromiumVersion: string | null;
    updatedAt: string | null;
    previousStartup: string | null;
    currentStartup: string | null;
}

/**
 * Latest internet speed-test reading for a license.
 *
 * @remarks Distinct from {@link InternetMetric} on the licenses service, which types the same
 * three measurements as strings — here they come back as numbers.
 */
export interface ApiDealerLicenseInternetMetric {
    internetMetricId: string;
    licenseId: string;
    downloadMbps: number;
    uploadMbps: number;
    pingMs: number;
    internetType: string;
    dateCreated: string;
}

/** AnyDesk remote-access credentials for a license's device. */
export interface ApiDealerLicenseAnyDesk {
    id: string;
    password: string;
}

/**
 * Query params for `GET /api/dealers/:id/licenses`.
 *
 * @remarks The dealer-licenses endpoint takes the same paging, sorting and filtering as the
 * licenses list, plus `licenseStatus` — see {@link LicenseStatusFilter} — and
 * `orderByLicenseStatus` — see {@link LicenseStatusOrderBy}.
 */
export interface DealerLicenseQueryParams extends BaseQueryParams {
    /** Narrows to the licenses matching any of these statuses. */
    licenseStatus?: LicenseStatusFilter[];

    /** Groups the licenses matching this status at the top of the list. */
    orderByLicenseStatus?: LicenseStatusOrderBy;
}

/** A license row returned by `GET /api/dealers/:id/licenses`. */
export interface ApiDealerLicense {
    licenseId: string;
    licenseKey: string;
    ownerId: string;
    hostLocationId: string | null;
    alias: string;
    installRequestDate: string | null;
    installDate: string | null;
    isActivated: boolean;
    isRegistered: boolean;
    statusId: number;
    screenshotUrl: string | null;
    createdAt: string;
    createdBy: string;
    updatedAt: string | null;
    updatedBy: string | null;
    deletedAt: string | null;
    deletedBy: string | null;
    /**
     * The license owner's user account, expanded.
     *
     * @remarks Same shape as the `user` block on {@link ApiDealerInformation} — it nests
     * `userClientAssignments`, `clientInformation` and `userSettings`, not the dealer record's
     * `licenses`/`hosts`/`advertisers` counts. The nested `clientInformation.metadata` can come
     * back as the string `'[Circular]'` where the serializer broke a reference cycle.
     */
    owner: DealerUserInfo | null;
    hostLocation: ApiDealerLicenseHostLocation | null;
    /** Expanded status lookup row, not a bare label — read `status.statusLabel` for display. */
    status: DealerStatusInformation | null;
    deviceStatus: ApiDealerLicenseDeviceStatus | null;
    deviceInfo: ApiDealerLicenseDeviceInfo | null;
    licenseTimestamp: ApiDealerLicenseTimestamp | null;
    playerInfo: ApiDealerLicensePlayerInfo | null;
    internetMetric: ApiDealerLicenseInternetMetric | null;
    tags: ApiDealerLicenseTag[];
    dealer: string | null;
    anyDesk: ApiDealerLicenseAnyDesk | null;
    /**
     * License lifecycle state, e.g. `online`, `unassigned`.
     *
     * @remarks
     * The filterable counterpart to {@link statusId}, and unrelated to the address `state`
     * on {@link ApiDealerLicenseHostLocation}.
     */
    state: string;
    /**
     * The screen this license drives, or null when none is assigned.
     *
     * @remarks The same block `/api/licenses` expands. `mapDealerLicenseToRow` reads `screenName`
     * off it for the table's Screen column, which the API sorts by `screen.screenName`.
     */
    screen: ApiLicenseScreen | null;
}

/**
 * Type alias for all possible response types stored in the Dealer cache.
 */
export type DealerCacheType =
    | ApiGetAllResponse<ApiDealerInformation>
    | ApiSingleResponse<ApiDealerInformation>
    | ApiDealerInformation
    | ApiDealerListResponse
    | ApiGetAllResponse<ApiDealerHost>
    | ApiGetAllResponse<ApiClientType>
    | ApiSingleResponse<ApiDealer>
    | ApiDealer
    | ApiGetAllResponse<ApiDealerLicense>
    | ApiGetAllResponse<ApiPlaylist>
    | ApiDealerSetupProgressStat[]
    | ApiDealerRiskStat[]
    | DealerStats;
