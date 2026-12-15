/** Shared Imports */
import { QueryParams } from '@shared/utils/query-builder.util';

/**
 * Advertiser record returned by `GET /api/advertisers`.
 *
 * @remarks
 * The endpoint returns the advertiser's client-information row, so `advertiserId`
 * is the id written to `contentAssignments.advertiserId` on upload — not `ownerId`,
 * which is the owning user.
 */
export interface ApiAdvertiser {
    advertiserId: string;
    /** Client-information record id — what a folder stores as its `advertiserId` */
    clientInformationId: string;
    businessName: string;
    ownerId: string;
    alias?: string;
    region?: string;
    state?: string;
    city?: string;
    address?: string;
    zip?: string;
    logoUrl?: string;
    createdAt?: string;
    updatedAt?: string;
    /** Proposed. Business category, e.g. `Cafe`. */
    category?: string;
    /** Proposed. Whether the advertiser is active. */
    isActive?: boolean;
    /** Proposed. Images and videos the advertiser owns. */
    contentCount?: number;
    /** Proposed. Images and videos currently scheduled in at least one playlist. */
    activeContentCount?: number;
    /** Proposed. ISO date their content library was last updated. */
    lastContentUpdatedAt?: string | null;
    /** Proposed. Host locations their ads are scheduled at. */
    locationCount?: number;
    /** Proposed. Scheduled locations that are not playing. */
    downLocationCount?: number;
    /** Proposed. Plays so far this month. */
    monthlyPlays?: number;
    /** Proposed. ISO date the running deal ends; null when no ads run. */
    dealEndDate?: string | null;
    /** Proposed. Business phone read from their ads. */
    phone?: string;
    /** Proposed. Contact email supplied manually or read from an ad. */
    email?: string;
    /** Proposed. Website read from their ads; empty when none was found. */
    website?: string;
    /** Proposed. Social profile URLs supplied for the advertiser. */
    socialLinks?: string[];
    /** Proposed. Brand colours as hex codes, primary first, read by the AI Content Scan. */
    brandColors?: string[];
    /** Proposed. Names of the tags assigned to the advertiser, shown on its profile. */
    tags?: string[];
    /** Proposed. Latitude of the advertiser's location. */
    latitude?: number;
    /** Proposed. Longitude of the advertiser's location. */
    longitude?: number;
    /** Proposed. Whether the advertiser's dealer availed the Prospect Analyzer service. */
    hasProspectAnalyzer?: boolean;
    /** Proposed. ISO date a Prospect Analysis was requested; null or absent when none was. */
    prospectRequestedAt?: string | null;
    /** Proposed. Dealer assigned to the advertiser; each advertiser has exactly one. An admin assigns it. */
    dealer?: ApiAdvertiserDealer | null;
}

/** Proposed. A dealer assigned to an advertiser. */
export interface ApiAdvertiserDealer {
    /** Dealer id. */
    dealerId: string;
    /** Dealer business name. */
    businessName: string;
    /** Dealer region code; empty when unknown. */
    region: string;
}

/** Proposed. Body of `POST /api/advertisers`. */
export interface CreateAdvertiserDto {
    /** Dealer that owns the advertiser. */
    ownerId: string;
    /** Business name. */
    businessName: string;
    /** Business category. */
    category: string;
    /** Street address. */
    address?: string;
    /** City. */
    city?: string;
    /** Two-letter state code. */
    state?: string;
    /** Five-digit ZIP code. */
    zip?: string;
    /** Region label. */
    region?: string;
    /** Contact email. */
    email?: string;
    /** Profile image address after upload. */
    logoUrl?: string;
    /** Website. */
    website?: string;
    /** Phone number. */
    phone?: string;
    /** Social media links, five at most. */
    socialLinks?: string[];
    /** Proposed. Brand colours as hex codes, primary first. */
    brandColors?: string[];
    /** Latitude of the advertiser's location. */
    latitude?: number;
    /** Longitude of the advertiser's location. */
    longitude?: number;
    /** Proposed. Ads picked in the create-from-ads flow, attached to the new advertiser. */
    contentCount?: number;
    /** Proposed. Dealer to assign; sent only by admins. The owner is assigned when empty. */
    dealerId?: string;
}

/** Proposed. Body of `PATCH /api/advertisers/:id`. */
export type UpdateAdvertiserDto = Partial<
    Pick<
        CreateAdvertiserDto,
        | 'businessName'
        | 'category'
        | 'address'
        | 'city'
        | 'state'
        | 'zip'
        | 'region'
        | 'email'
        | 'logoUrl'
        | 'phone'
        | 'website'
        | 'socialLinks'
        | 'latitude'
        | 'longitude'
        | 'dealerId'
    >
>;

/** Proposed. One host location an advertiser's ads are scheduled at. */
export interface ApiAdvertiserPlayLocation {
    /** Host location id. */
    hostLocationId: string;
    /** Host name. */
    hostName: string;
    /** Screens showing their ads. */
    screens: number;
    /** Plays delivered this month to date. */
    plays: number;
    /** Plays scheduled this month to date. */
    scheduled: number;
    /** Whether the location is playing now. */
    isPlaying: boolean;
    /** Why the location is not playing; null while it plays. */
    gapReason: string | null;
    /** Proposed. Id of the dealer that owns the host. */
    dealerId?: string;
    /** Proposed. Business name of the dealer that owns the host. */
    dealerName?: string;
}

/** Proposed. A playlist or block that runs a file. */
export interface ApiAdvertiserContentLink {
    /** Record id. */
    id: string;
    /** Record name. */
    name: string;
}

/** Proposed. A host location a file plays at, with the dealer that owns the host. */
export interface ApiAdvertiserContentLocation {
    /** Host location id. */
    hostLocationId: string;
    /** Host name. */
    hostName: string;
    /** Id of the dealer that owns the host. */
    dealerId: string;
    /** Business name of the dealer that owns the host. */
    dealerName: string;
}

/** Proposed. One image or video of an advertiser. */
export interface ApiAdvertiserContent {
    /** Content id. */
    contentId: string;
    /** File title. */
    title: string;
    /** Media kind. */
    kind: 'image' | 'video';
    /** Thumbnail address. */
    thumbnailUrl: string;
    /** Length in seconds; null for images. */
    durationSeconds: number | null;
    /** File size in bytes. */
    sizeBytes: number;
    /** ISO upload date. */
    uploadedAt: string;
    /** Whether the file is scheduled anywhere. */
    isScheduled: boolean;
    /** Locations where this file is not playing. */
    downLocationCount: number;
    /** Plays over the last seven days. */
    weeklyPlays: number;
    /** Plays delivered in the picked period; the files add up to the host locations. */
    plays: number;
    /** Plays scheduled in the picked period. */
    scheduled: number;
    /** Playlists running the file. */
    playlists: ApiAdvertiserContentLink[];
    /** Blocks running the file. */
    blocks: ApiAdvertiserContentLink[];
    /** Proposed. Host locations the file plays at; empty when it is not scheduled. */
    locations?: ApiAdvertiserContentLocation[];
}

/** Proposed. A nearby host that fits an advertiser and does not show their ads. */
export interface ApiAdvertiserHostMatch {
    /** Host location id. */
    hostLocationId: string;
    /** Host name. */
    hostName: string;
    /** Host category. */
    category: string;
    /** Distance from the advertiser in miles. */
    distanceMiles: number;
    /** Why the host is suggested for this advertiser. */
    matchReason: string;
}

/** Proposed. One entry of an advertiser's change history. */
export interface ApiAdvertiserChange {
    /** Entry id. */
    changeId: string;
    /** ISO date of the change. */
    changedAt: string;
    /** What changed, e.g. `Phone`. */
    field: string;
    /** Description of the change, e.g. `old → new`. */
    change: string;
    /** Where the change came from. */
    source: string;
    /** Whether the dealer made the change. */
    isByDealer: boolean;
    /** Phone number the dealer can restore; null when the entry cannot be undone. */
    restorablePhone: string | null;
}

/** Proposed. Query of `GET /api/advertisers/:id/profile`; omit both for month to date. */
export interface AdvertiserProfileParams {
    /** First day of the plays period, `YYYY-MM-DD`. */
    from?: string;
    /** Last day of the plays period, `YYYY-MM-DD`. */
    to?: string;
}

/** Proposed. Plays of one day, for the Play count chart. */
export interface ApiAdvertiserDailyPlays {
    /** Day, `YYYY-MM-DD`. */
    date: string;
    /** Plays that day across all locations. */
    plays: number;
}

/** Proposed. Query of `GET /api/advertisers/analytics`. */
export interface AdvertiserAnalyticsQueryParams extends QueryParams {
    /** Four-digit year. */
    year: number;
    /** Month, 0 to 11; the chart then shows each day of that month instead of each month. */
    month?: number;
    /** Dealer to narrow to; the server forces the signed-in dealer for dealer roles. */
    dealerId?: string;
}

/** Proposed. Expected and actual ad plays of one chart period: a month, or a day of a month. */
export interface ApiPlaysThresholdPoint {
    /** Axis label, such as `Jan` or `Thu 03`. */
    label: string;
    /** Plays the advertisers should have had: Host open time ÷ playlist loop length, summed over their screens. */
    threshold: number;
    /** Plays the advertisers actually had, from the play logs. */
    plays: number;
}

/** Proposed. Totals of the requested year or month. */
export interface ApiPlaysThresholdSummary {
    /** Advertisers counted. */
    advertiserCount: number;
    /** Sum of the period thresholds. */
    threshold: number;
    /** Sum of the period plays. */
    plays: number;
    /** Plays ÷ threshold, as a whole percent. */
    deliveryPercent: number;
    /** Advertisers that got under 90% of their own threshold. */
    underDeliveredCount: number;
}

/** Proposed. One row of Top Categories: a general category and its share of the advertisers. */
export interface ApiCategoryShare {
    /** General category, such as `Home Services`. */
    generalCategory: string;
    /** Advertisers in the category. */
    advertiserCount: number;
    /** Share of all counted advertisers, as a whole percent. */
    sharePercent: number;
}

/** Proposed. Reply of `GET /api/advertisers/analytics`; dealers get only their own advertisers. */
export interface ApiAdvertiserAnalytics {
    /** One point per month of the year, or per day of the requested month, up to today. */
    points: ApiPlaysThresholdPoint[];
    /** Totals of the period. */
    summary: ApiPlaysThresholdSummary;
    /** General categories, most advertisers first. */
    categories: ApiCategoryShare[];
}

/** Proposed. Reply of `GET /api/advertisers/:id/profile`. */
export interface ApiAdvertiserProfile {
    /** The advertiser's list record. */
    advertiser: ApiAdvertiser;
    /** Name of the ad the profile details were last read from. */
    lastAdTitle: string | null;
    /** ISO date the profile details were last read from that ad. */
    lastAdReadAt: string | null;
    /** ISO date play logs were last received. */
    logsUpdatedAt: string;
    /** Plays in the prior comparison window, using the same elapsed time and log cutoff. */
    previousPeriodPlays: number;
    /** Proposed. Plays per day over the requested period, oldest first. */
    dailyPlays?: ApiAdvertiserDailyPlays[];
    /** ISO date the last proof report was generated; null when never. */
    proofReportSentAt: string | null;
    /** Scheduled locations. */
    locations: ApiAdvertiserPlayLocation[];
    /** Their images and videos. */
    content: ApiAdvertiserContent[];
    /** Hosts that fit and do not show their ads. */
    hostMatches: ApiAdvertiserHostMatch[];
    /** Change history, newest first. */
    history: ApiAdvertiserChange[];
}

/** Proposed. Body of `POST /api/advertisers/:id/proof-report`. */
export interface AdvertiserProofReportDto {
    /** First day of the report period, as `YYYY-MM-DD`. */
    from: string;
    /** Last day of the report period, as `YYYY-MM-DD`. */
    to: string;
    /** Plays the advertiser aimed for in the period; null when no goal is added. */
    goalPlays: number | null;
}

/** Proposed. Plays of one month, or of one period when the report spans several months. */
export interface ApiProofReportMonth {
    /** Short month name such as `Nov`, or `Previous period` when the report spans several months. */
    label: string;
    /** Plays that month across all locations. */
    plays: number;
}

/** Proposed. Play goal of the report; null when the request added no goal. */
export interface ApiProofReportGoal {
    /** Plays the goal aims for, as asked for in the request. */
    targetPlays: number;
    /** ISO date the campaign starts. */
    campaignStart: string;
    /** ISO date the campaign ends and renews. */
    campaignEnd: string;
}

/** Proposed. One location row of the report. */
export interface ApiProofReportLocation {
    /** Host name. */
    hostName: string;
    /** City and state, such as `Austin, TX`. */
    place: string;
    /** Screens that showed the ads. */
    screens: number;
    /** Plays in the period. */
    plays: number;
    /** Hours the ads were on screen in the period. */
    hoursOnScreen: number;
}

/** Proposed. One ad of the report. */
export interface ApiProofReportAd {
    /** File title. */
    title: string;
    /** Media kind. */
    kind: 'image' | 'video';
    /** Seconds one play lasts. */
    durationSeconds: number;
    /** Thumbnail address. */
    thumbnailUrl: string;
    /** Plays in the period. */
    plays: number;
    /** Hours the ad was on screen in the period. */
    hoursOnScreen: number;
    /** Locations that played the ad. */
    locationCount: number;
}

/** Proposed. Reply of `POST /api/advertisers/:id/proof-report`: everything the PDF report shows. */
export interface ApiAdvertiserProofReport {
    /** Report number, such as `PoP-2026-11-PC`. */
    reportNumber: string;
    /** ISO date the report was generated. */
    issuedAt: string;
    /** ISO date the play logs are current to. */
    dataAsOf: string;
    /** Business name of the advertiser the report is for. */
    advertiserName: string;
    /** Business name of the dealer that prepared the report. */
    preparedBy: string;
    /** First day of the period, as `YYYY-MM-DD`. */
    periodStart: string;
    /** Last day of the period, as `YYYY-MM-DD`. */
    periodEnd: string;
    /** Plays in the period. */
    totalPlays: number;
    /** Plays in the month before the period. */
    previousPlays: number;
    /** Hours the ads were on screen in the period. */
    hoursOnScreen: number;
    /** Plays of the period and the two months, or periods, before it, oldest first. */
    months: ApiProofReportMonth[];
    /** Play goal; null when the request added none. */
    goal: ApiProofReportGoal | null;
    /** Plays per day over the period, oldest first. */
    dailyPlays: ApiAdvertiserDailyPlays[];
    /** Locations that played the ads, most plays first. */
    locations: ApiProofReportLocation[];
    /** Ads that played, most plays first. */
    ads: ApiProofReportAd[];
}

/** Proposed. Body of `POST /api/advertisers/:id/prospect-requests`, which emails marketing. */
export interface AdvertiserProspectRequestDto {
    /** Note from the dealer to marketing; may be empty. */
    note: string;
}

/** Client-information record of an advertiser, as `GET /api/advertisers/:id` nests it. */
export interface ApiAdvertiserClientInformation {
    clientInformationId: string;
    clientTypeId?: string;
    businessName: string;
    region?: string;
    state?: string;
    city?: string;
    address?: string;
    zip?: string;
    alias?: string;
    dateActivated?: string;
    logoUrl?: string;
    ownerId?: string;
    profileId?: string;
    createdAt?: string;
    updatedAt?: string;
    createdBy?: string;
    updatedBy?: string;
}

/** A single advertiser, as `GET /api/advertisers/:id` returns it in `data`. */
export interface ApiAdvertiserDetail {
    /** The advertiser's business details, including its `businessName` */
    clientInformation: ApiAdvertiserClientInformation;
    /** Whether the advertiser is active */
    isActive: boolean;
}

/**
 * Detailed information regarding an advertiser location.
 */
export interface ApiAdvertiserLocation {
    advertiserLocationId: string;
    /** Host location this advertiser is placed under */
    hostLocationId: string;
    ownerId: string;
    advertiserLocationName: string;
}
