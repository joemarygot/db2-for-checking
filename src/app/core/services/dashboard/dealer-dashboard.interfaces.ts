/** Proposed. Reply of `GET /api/dashboard/dealer`. */
export interface ApiDealerDashboard {
    /** Totals shown on the three summary cards. */
    summary: ApiDealerDashboardSummary;
    /** ISO time the license states were last read. */
    licensesUpdatedAt: string;
    /** Hosts with licenses offline for more than 24 hours. */
    offlineHosts: ApiDealerOfflineHost[];
    /** Files uploaded but in no playlist; only the first few are listed. */
    unusedContent: ApiDealerUnusedContent;
    /** Licenses that are turned off. */
    disabledLicenses: ApiDealerDisabledLicense[];
    /** Figures on the Installations, Reports and Market Trend cards. */
    insights: ApiDealerInsights;
    /** Content Status card. */
    content: ApiDealerContentStatus;
}

/** Proposed. Summary card totals. */
export interface ApiDealerDashboardSummary {
    /** Assigned screens by state. */
    screens: ApiDealerScreenCounts;
    /** Hosts now and at the end of last month. */
    hosts: ApiDealerMonthlyTotal;
    /** Advertisers now and at the end of last month. */
    advertisers: ApiDealerMonthlyTotal;
}

/** Proposed. Assigned screens by state. */
export interface ApiDealerScreenCounts {
    /** Screens playing. */
    online: number;
    /** Screens offline. */
    offline: number;
    /** Screens waiting to be installed. */
    pending: number;
}

/** Proposed. A running total compared with last month. */
export interface ApiDealerMonthlyTotal {
    /** Total now. */
    total: number;
    /** Total at the end of last month. */
    lastMonth: number;
}

/** Proposed. A host with offline licenses. */
export interface ApiDealerOfflineHost {
    /** Host location id. */
    hostLocationId: string;
    /** Host name. */
    hostName: string;
    /** Hours the licenses have been offline. */
    offlineHours: number;
    /** Offline licenses. */
    licenses: ApiDealerLicenseRef[];
}

/** Proposed. A license named on the dashboard. */
export interface ApiDealerLicenseRef {
    /** License id. */
    licenseId: string;
    /** Short label, e.g. the license alias. */
    label: string;
}

/** Proposed. Unused uploads. */
export interface ApiDealerUnusedContent {
    /** Number of unused files. */
    total: number;
    /** The first files, newest first. */
    items: ApiDealerContentFile[];
}

/** Proposed. An uploaded file. */
export interface ApiDealerContentFile {
    /** Content id. */
    contentId: string;
    /** File name. */
    title: string;
}

/** Proposed. A turned-off license. */
export type ApiDealerDisabledLicense = ApiDealerLicenseRef;

/** Proposed. Insight card figures. */
export interface ApiDealerInsights {
    /** Installations card. */
    installations: ApiDealerInstallationInsight;
    /** Reports card. */
    reports: ApiDealerReportInsight;
    /** Market Trend card. */
    market: ApiDealerMarketInsight;
}

/** Proposed. Installations needing attention. */
export interface ApiDealerInstallationInsight {
    /** One-line summary. */
    headline: string;
    /** Overdue installations. */
    overdue: number;
    /** Installations due this week. */
    dueThisWeek: number;
}

/** Proposed. Proof-of-play report readiness. */
export interface ApiDealerReportInsight {
    /** One-line summary. */
    headline: string;
    /** Complete reports. */
    complete: number;
    /** Reports with missing plays. */
    withMissingPlays: number;
}

/** Proposed. A category trend across the network. */
export interface ApiDealerMarketInsight {
    /** One-line summary. */
    headline: string;
    /** Change against last quarter, in percent. */
    changePercent: number;
    /** Advertisers network-wide last quarter. */
    previousAdvertisers: number;
    /** Advertisers network-wide now. */
    currentAdvertisers: number;
}

/** Proposed. What plays on each Ad license, on average. */
export interface ApiDealerContentStatus {
    /** Items per license by source. */
    groups: ApiDealerContentGroup[];
    /** Average main show playlist length in seconds. */
    averageSeconds: number;
    /** Longest main show playlist length in seconds. */
    longestSeconds: number;
    /** Shortest main show playlist length in seconds. */
    shortestSeconds: number;
}

/** Proposed. Items from one source. */
export interface ApiDealerContentGroup {
    /** Source name, e.g. `Advertiser`. */
    label: string;
    /** Items. */
    count: number;
}

/** Proposed. Query of `GET /api/dashboard/dealer/network-growth`. */
export interface DealerNetworkGrowthParams {
    /** Calendar year. */
    year: number;
    /** Month 1 to 12 for a weekly view; omit for the whole year. */
    month?: number;
}

/** Proposed. Reply of `GET /api/dashboard/dealer/network-growth`. */
export interface ApiDealerNetworkGrowth {
    /** Years that have data, oldest first. */
    years: number[];
    /** Last month of the year that has data, 1 to 12. */
    lastMonth: number;
    /** Points in time order. */
    points: ApiDealerNetworkPoint[];
}

/** Proposed. Running totals at one point. */
export interface ApiDealerNetworkPoint {
    /** Axis label, e.g. `Mar` or `Week 2`. */
    label: string;
    /** Full label for the tooltip. */
    title: string;
    /** Hosts. */
    hosts: number;
    /** Advertisers. */
    advertisers: number;
}

/** Proposed. Query of `GET /api/dashboard/dealer/ad-plays`. */
export interface DealerAdPlaysParams {
    /** First day, `YYYY-MM-DD`. */
    from: string;
    /** Last day, `YYYY-MM-DD`. */
    to: string;
}

/** Proposed. Reply of `GET /api/dashboard/dealer/ad-plays`. */
export interface ApiDealerAdPlays {
    /** Total play time in seconds. */
    playSeconds: number;
    /** Advertisers added this month. */
    newAdvertisers: number;
    /** Every advertiser with plays in this period and the one before. */
    advertisers: ApiDealerAdvertiserPlays[];
}

/** Proposed. One advertiser's plays. */
export interface ApiDealerAdvertiserPlays {
    /** Advertiser id. */
    advertiserId: string;
    /** Business name. */
    businessName: string;
    /** Plays in the period. */
    plays: number;
    /** Plays in the period of equal length just before. */
    previousPlays: number;
}

/** Proposed. Reply of `POST /api/dashboard/dealer/offline-hosts/:id/restart`. */
export interface ApiDealerRestartResult {
    /** Whether the host's licenses came back online. */
    isOnline: boolean;
}
