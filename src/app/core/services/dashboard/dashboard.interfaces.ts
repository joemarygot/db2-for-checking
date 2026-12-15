/**
 * Dashboard service interfaces and types
 */

import { ApiGetAllResponse } from '../interfaces';

/**
 * Weekly bucket counts used across all dashboard statistics.
 */
export interface DashboardStatsBucket extends Partial<ApiDashboardInstallation> {
    thisWeek: number;
    lastWeek: number;
    twoWeeksAgo: number;
    overall: number;
}

/**
 * Dealers statistics response shape for GET /api/dashboard/dealers.
 */
export interface ApiDashboardDealers {
    totalDealers: DashboardStatsBucket;
    activeDealers: DashboardStatsBucket;
    inactiveDealers: DashboardStatsBucket;
}

/**
 * Advertisers statistics response shape for GET /api/dashboard/advertisers.
 */
export interface ApiDashboardAdvertisers {
    totalAdvertisers: DashboardStatsBucket;
    activeAdvertisers: DashboardStatsBucket;
    inactiveAdvertisers: DashboardStatsBucket;
}

/**
 * Application version information for license statistics.
 */
export interface ApplicationVersion {
    appDescription: string;
    currentVersion: string;
    dateCreated: string;
    dateUpdated: string | null;
}

/**
 * Licenses statistics response shape for GET /api/dashboard/licenses.
 */
export interface ApiDashboardLicenses {
    totalLicenses: DashboardStatsBucket;
    totalAds: DashboardStatsBucket;
    totalMenu: DashboardStatsBucket;
    totalClosed: DashboardStatsBucket;
    totalUnassigned: DashboardStatsBucket;
    playerUi: ApplicationVersion;
    playerServer: ApplicationVersion;
}

/**
 * Users statistics response shape for GET /api/dashboard/users.
 */
export interface ApiDashboardUsers {
    all: DashboardStatsBucket;
    superAdmin: DashboardStatsBucket;
    dealer: DashboardStatsBucket;
    host: DashboardStatsBucket;
    advertiser: DashboardStatsBucket;
    subDealer: DashboardStatsBucket;
    dealerAdmin: DashboardStatsBucket;
    technicalSupport: DashboardStatsBucket;
}

/**
 * Hosts statistics response shape for GET /api/dashboard/hosts.
 */
export interface ApiDashboardHosts {
    totalHosts: DashboardStatsBucket;
    activeHosts: DashboardStatsBucket;
    inactiveHosts: DashboardStatsBucket;
}

/**
 * Contents statistics response shape for GET /api/dashboard/contents.
 */
export interface ApiDashboardContents {
    totalContents: DashboardStatsBucket;
    totalImages: DashboardStatsBucket;
    totalVideos: DashboardStatsBucket;
}

/**
 * Single Raspberry Pi model bucket for GET /api/dashboard/raspi.
 */
export interface ApiDashboardRaspiItem {
    model: string;
    count: string | number;
}

/**
 * Raspberry Pi version distribution for GET /api/dashboard/raspi.
 */
export type ApiDashboardRaspi = ApiGetAllResponse<ApiDashboardRaspiItem>;

/**
 * Single ranked dealer row for GET /api/dashboard/top-dealers.
 */
export interface ApiDashboardTopDealer {
    /** 1-based rank, highest share first. */
    rank: number;
    /** Dealer owner id. Not returned by the API yet; the row button stays disabled without it. */
    dealerId?: string;
    /** Dealer display name. */
    dealerName: string;
    /** Dealer's active license count. */
    activeLicenseCount: number;
    /** Dealer's share of all active licenses, as a percentage (0–100). */
    percentage: number;
}

/**
 * Entity type the dashboard graph is scoped to.
 */
export type DashboardGraphType = 'hosts' | 'dealers' | 'advertisers' | 'licenses';

/**
 * Query parameters for GET /api/dashboard/graph.
 */
export interface DashboardGraphParams {
    /** Entity the graph is scoped to (driven by the stats card clicked). */
    type: DashboardGraphType;
    /** Month number (1 = January). */
    month?: number;
    /** Four-digit year. */
    year?: number;
}

/**
 * Single monthly data point for the dashboard graph.
 */
export interface ApiDashboardGraphPoint {
    /** Month number (1 = January). */
    month: number;
    /** Growth count for the month. */
    growth: number;
    /** Downturn count for the month. */
    downturn: number;
    /** Weekly breakdown when a specific month is requested. */
    week?: Record<string, { growth: number; downturn: number }>;
}

/**
 * Graph statistics response shape for GET /api/dashboard/graph.
 */
export interface ApiDashboardGraph {
    /** Monthly growth/downturn series. */
    dataPoints: ApiDashboardGraphPoint[];
    /** Active count. */
    active: number;
    /** Online count. */
    online: number;
    /** Offline count. */
    offline: number;
    /** Pending count. */
    pending: number;
    /** Demo count. */
    demo: number;
    /** Inactive count. */
    inactive: number;
    /** Assigned count. */
    assigned: number;
    /** Unassigned count. */
    unassigned: number;
}

/** Installations counted in one calendar month. **Proposed**, not agreed with the API. */
export interface ApiDashboardInstallationMonth {
    /** Calendar month as `YYYY-MM`. */
    month: string;
    /** Installations in that month; for a future month, the number scheduled. */
    count: number;
}

/** Represents the API response for the installations block */
export interface ApiDashboardInstallation {
    overall: number;
    thisMonth: number;
    nextMonth: number;
    lastMonth: number;
    threeMonthsAgo: number;
    /** **Proposed** per-month series; the Admin Dashboard needs it for the two oldest bars. */
    monthly?: ApiDashboardInstallationMonth[];
}

/**
 * Combined global dashboard statistics response shape for GET /api/dashboard/global.
 * Returns a combined object of all dashboard statistics.
 */
export interface ApiDashboardGlobal {
    dealers: ApiDashboardDealers;
    advertisers: ApiDashboardAdvertisers;
    licenses: ApiDashboardLicenses;
    users: ApiDashboardUsers;
    hosts: ApiDashboardHosts;
    contents: ApiDashboardContents;
    installations: ApiDashboardInstallation;
}
