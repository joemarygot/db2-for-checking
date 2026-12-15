export interface Advertisers {
    id: string;
    name: string;
    region: string;
    state: string;
    status: string;
    dealer: string;
    dateCreated: string;
}

/** Counts behind the summary cards of the Super Admin advertisers list. */
export interface AdvertisersStatsSummary {
    /** Every advertiser. */
    total: number;
    /** Advertisers that are active. */
    active: number;
    /** Advertisers that are inactive. */
    inactive: number;
    /** Advertisers registered this week. */
    thisWeek: number;
    /** Advertisers registered last week. */
    lastWeek: number;
    /** Advertisers registered two weeks ago. */
    twoWeeksAgo: number;
}
