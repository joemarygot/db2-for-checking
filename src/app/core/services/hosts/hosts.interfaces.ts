/** Angular Imports */
import { Observable } from 'rxjs';

/** Shared Imports */
import { BaseQueryParams } from '@shared/interfaces/base-query-params.interface';
import { QueryFilter } from '@shared/interfaces/filter-operator.interface';

/** Local Imports */
import { MetadataRecord } from '../licenses/licenses.interfaces';

/** Weekly business hours keyed by day */
export type BusinessHours = MetadataRecord;

/** Host location record from the hosts API */
export interface ApiHostLocation {
    /** Host location UUID */
    hostLocationId: string;
    /** Where the host was sourced from, e.g. Google Places or manual */
    sourceType: string;
    /** Google Places id, null for manual hosts */
    googlePlaceId: string | null;
    /** Dealer user id that owns the host */
    ownerId: string;
    /** Free-form tags */
    tags: string[];
    /** Business display name */
    hostLocationName: string;
    /** Business category name */
    category: string;
    /** Contact person at the location */
    contactPerson: string | null;
    /** Contact phone number */
    contactNumber: string;
    /** Contact email address */
    emailAddress: string | null;
    /** Primary address line */
    addressLine1: string;
    /** Secondary address line */
    addressLine2: string | null;
    /** City name */
    city: string;
    /** State or province code */
    state: string;
    /** Region code */
    region: string;
    /** ZIP or postal code */
    zip: string;
    /** Country name */
    country: string;
    /** Latitude in decimal degrees */
    latitude: string;
    /** Longitude in decimal degrees */
    longitude: string;
    /** Territory boundary id */
    boundaryId: string;
    /** Timezone id (`timezones.timezone_id`) */
    timezoneId: number;
    /** Free-text notes */
    notes: string | null;
    /** Installation date, ISO-8601 */
    installDate: string | null;
    /** Status id, `1` active */
    statusId: number;
    /** Profile image URL */
    logo: string | null;
    /** Weekly business hours */
    businessHours: BusinessHours | null;
    /** Extra metadata */
    metadata: MetadataRecord | null;
    /** Id of the user who created the host */
    createdBy: string;
    /** Creation time, ISO-8601 */
    createdAt: string;
    /** Id of the user who last updated the host */
    updatedBy: string;
    /** Last update time, ISO-8601 */
    updatedAt: string | null;
    /** Deletion time, ISO-8601 */
    deletedAt: string | null;
    /** Id of the user who deleted the host */
    deletedBy: string;
    /** License count from the list endpoint, sortable via `sortBy=totalLicenses` */
    totalLicenses?: number;
    /** Owner's display name from the list endpoint */
    dealerName?: string;
    /** Timezone display name from the list endpoint */
    timezoneName?: string;
}

/** Host block of the create-host payload; optional fields are omitted, never sent empty */
export interface CreateHostDetailsDto {
    /** Dealer user id that owns the host */
    ownerId: string;
    /** Business display name */
    businessName: string;
    /** Latitude in decimal degrees */
    latitude: string;
    /** Longitude in decimal degrees */
    longitude: string;
    /** Street address */
    address: string;
    /** City name */
    city: string;
    /** State or province code */
    state: string;
    /** Region code */
    region: string;
    /** ZIP or postal code */
    postalCode: string;
    /** General business category */
    generalCategory: string;
    /** Business category name */
    category: string;
    /** Timezone name */
    timezone: string;
    /** JSON-encoded weekly hours, e.g. `{"mon":{"open":"08:00","close":"17:00"}}` */
    businessHours: string;
    /** Contact person, empty string when left blank */
    contactPerson: string;
    /** Contact number, empty string when left blank */
    contactNumber: string;
    /** Logo URL, empty string when the place had none or the host was entered manually */
    logo: string;
    /** Google Places id, omitted for manual hosts */
    googlePlaceId?: string;
}

/** Partial update payload of `PATCH /api/hosts/:id`; only the keys sent are changed */
export interface UpdateHostDto {
    /** Profile image URL */
    logo?: string;
    /** Dealer user id; changing it also reassigns the host's dealer ownership */
    ownerId?: string;
    /** Display name of the business */
    hostLocationName?: string;
    /** Business category name, e.g. `Music Store`; null clears it */
    category?: string | null;
    /** Contact person at the location; null clears it */
    contactPerson?: string | null;
    /** Contact phone number; null clears it */
    contactNumber?: string | null;
    /** Primary address line */
    addressLine1?: string;
    /** City name */
    city?: string | null;
    /** State or province code */
    state?: string | null;
    /** Region code, e.g. `SW` */
    region?: string | null;
    /** ZIP or postal code */
    zip?: string | null;
    /** Latitude in decimal degrees */
    latitude?: number;
    /** Longitude in decimal degrees */
    longitude?: number;
    /** Timezone id (`timezones.timezone_id`) */
    timezoneId?: number;
    /** Status id, `1` active */
    statusId?: number;
    /** JSON-encoded weekly business hours */
    businessHours?: string;
}

/** License slot submitted with the host, with its scheduled installation date */
export interface CreateHostLicenseDto {
    /** License UUID */
    licenseId: string;
    /** License alias */
    alias: string;
    /** ISO timestamp, e.g. `2025-10-15T00:00:00.000Z` */
    installDate: string;
    /** Slot background color */
    bgColor: string;
    /** Whether the slot was generated inside the wizard rather than pre-existing */
    isGenerated: boolean;
}

/** Content item assigned to a zone's playlist */
export interface CreateHostZoneContentDto {
    /** Media-library `contentId` */
    contentId: string;
    /** Display title of the content */
    contentTitle: string;
    /** Playlist content type; the API stores every zone content as `media` */
    contentType: 'media';
    /** When the content was added to the media library, ISO date-time */
    dateCreated: string;
    /** User who uploaded the content */
    createdBy: string;
    /** Full-size media URL */
    src: string;
    /** Thumbnail URL */
    thumbnail: string;
    /** Stored file name, e.g. `vrde1YcaQL6XUED1QBLI_IMG_9466.jpg` */
    filename: string;
    /** File extension without the dot, e.g. `jpg` */
    fileType: string;
    /** Play duration in whole seconds */
    duration: number;
    /** Original capture date from the file's metadata, ISO date-time */
    originalDateCreated: string;
    /** 1-based position within the zone's playlist */
    sequence: number;
}

/** Template zone to playlist assignment, with the playlist's contents */
export interface CreateHostScreenZoneDto {
    /** Template zone UUID */
    templateZoneId: string;
    /** Existing playlist UUID, or null to have the backend create one */
    playlistId: string | null;
    /** Playlist name */
    playlistName: string;
    /** Playlist description */
    playlistDescription: string;
    /** Zone contents, omitted when empty and never sent as `[]` */
    contents?: CreateHostZoneContentDto[];
}

/** Screen block of the create-host payload */
export interface CreateHostScreenDto {
    /** Screen name */
    screenName: string;
    /** Screen description */
    description: string;
    /** Screen type */
    screenType: string;
    /** Template UUID */
    templateId: string;
    /** Zone to playlist assignments */
    zones: CreateHostScreenZoneDto[];
}

/** Body of `POST /api/hosts`; creates the host, its licenses and its screen in one call */
export interface CreateHostDto {
    /** Host details */
    host: CreateHostDetailsDto;
    /** License slots */
    licenses: CreateHostLicenseDto[];
    /** Screen with its zones */
    screen: CreateHostScreenDto;
}

/** Weekly bucket counts used in host statistics */
export interface HostStatsBucket {
    /** Count for this week */
    thisWeek: number;
    /** Count for last week */
    lastWeek: number;
    /** Count for two weeks ago */
    twoWeeksAgo: number;
    /** Overall count */
    overall: number;
}

/** Proposed. One advertiser placed at a host, from GET /api/hosts/:id/advertisers. */
export interface ApiHostAdvertiser {
    /** Advertiser id. */
    advertiserId: string;
    /** Business name of the advertiser. */
    businessName: string;
    /** Business category, e.g. `Cafe`. */
    category: string | null;
    /** City of the advertiser. */
    city: string | null;
    /** State code of the advertiser. */
    state: string | null;
    /** Whether the advertiser is active. */
    isActive: boolean;
    /** Images and videos the advertiser owns. */
    contentCount: number;
    /** ISO date the advertiser was created. */
    createdAt: string;
}

/** Response of GET /api/hosts/:id/stats, one host's license stat cards */
export interface ApiHostLicenseStats {
    /** Online and offline license counts */
    statusCount: { online: number; offline: number };
    /** Usage trend buckets */
    usageTrend: HostStatsBucket;
    /** Newly activated license buckets */
    newlyActivated: HostStatsBucket;
}

/** Query params of GET /api/hosts/analytics */
export interface HostAnalyticsParams {
    /** Four-digit year */
    year: number;
    /** Month number (1 = January); adds the weekly breakdown for that month */
    month?: number;
}

/** Host totals for one month, or one week within it */
export interface HostAnalyticsCounts {
    /** Running total of hosts at the end of the period */
    totalHost: number;
    /** Hosts created during the period */
    newHost: number;
}

/** Monthly point of GET /api/hosts/analytics */
export interface ApiHostAnalyticsPoint extends HostAnalyticsCounts {
    /** Month number (1 = January) */
    month: number;
    /** Weekly breakdown keyed `'1'`…`'5'`, present when a month is requested */
    week?: Record<string, HostAnalyticsCounts>;
}

/** Response of GET /api/hosts/analytics */
export interface ApiHostAnalytics {
    /** Monthly data points */
    dataPoints: ApiHostAnalyticsPoint[];
}

/** Response of GET /api/hosts/stats */
export interface ApiHostStats {
    /** Total hosts buckets */
    totalHosts: HostStatsBucket;
    /** Active hosts buckets */
    activeHosts: HostStatsBucket;
    /** Inactive hosts buckets */
    inactiveHosts: HostStatsBucket;
}

/** Selection of the hosts filter dropdown, as emitted to the Hosts page */
export interface HostFilterParams {
    /** License-count preset of the chosen bucket; `null` when none is picked */
    totalLicenses: HostLicensePreset | null;
    /** Entity-age preset of the chosen bucket; `null` when none is picked */
    monthAsHost: HostAgePreset | null;
    /** Owner ids of the dealers whose hosts to keep; empty narrows nothing */
    dealerIds: string[];
}

/** Dealer that can be picked in the hosts filter */
export interface HostFilterDealer {
    /** Owner id the hosts carry as `ownerId` */
    dealerId: string;
    /** Dealer display name */
    dealerName: string;
}

/** License-count preset used as query params value for host filtering */
export type HostLicensePreset = 'licenses_0_5' | 'licenses_6_10' | 'licenses_11_plus';

/** Entity-age preset used as query params value for host filtering */
export type HostAgePreset = 'months_0_3' | 'months_4_9' | 'months_10_plus';

/** Query params of GET /api/hosts: paging, sort and search plus the host filter presets */
export interface HostListQueryParams extends BaseQueryParams {
    /** License-count preset; hosts without licenses match `licenses_0_5` */
    totalLicenses?: HostLicensePreset;
    /** Full months since the host was created (UTC) preset */
    monthAsHost?: HostAgePreset;
    /** Dealer user UUIDs to scope hosts to */
    dealerIds?: string[];
}

/** Streams that drive a dealer's hosts table */
export interface DealerHostsStreamConfig {
    /** Dealer id, null skips the request */
    dealerId$: Observable<string | null>;
    /** Raw search term, debounced by the stream */
    searchTerm$: Observable<string>;
    /** Emits to reload the current query */
    refreshTrigger$: Observable<number>;
    /** Query filters */
    filters$: Observable<QueryFilter>;
    /** 1-based page to load */
    page$: Observable<number>;
    /** Page size */
    limit$: Observable<number>;
    /** Sort field and direction */
    sort$: Observable<Pick<BaseQueryParams, 'sortBy' | 'sortOrder'>>;
    /** Fields the search matches */
    searchFields: readonly string[];
    /** Fields to return, all when omitted */
    fields?: readonly string[];
    /** Search debounce in milliseconds, 300 when omitted */
    searchDebounceMs?: number;
}

/** Media type GET /api/hosts/{id}/contents filters by */
export type HostContentMediaType = 'image' | 'video';

/** Query params of GET /api/hosts/{id}/contents */
export interface HostContentsQueryParams extends BaseQueryParams {
    /** Media type to return, omitted for all */
    mediaType?: HostContentMediaType;
}

/** Streams that drive the host Contents grid */
export interface HostContentsStreamConfig {
    /** Host location id */
    hostId$: Observable<string>;
    /** Debounced search term */
    searchTerm$: Observable<string>;
    /** Media type, null for all */
    mediaType$: Observable<HostContentMediaType | null>;
    /** 1-based page to load */
    page$: Observable<number>;
    /** Page size */
    limit: number;
    /** Fields the search matches */
    searchFields: readonly string[];
}
