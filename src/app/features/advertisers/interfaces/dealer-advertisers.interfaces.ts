/** Shared Imports */
import { NameListItem } from '@shared/components/name-list-cell/name-list-cell.component';

/** Whether an advertiser's ads are playing. */
export type AdvertiserPlayState = 'playing' | 'down' | 'none';

/** Kinds of advertiser details, content or delivery that may need attention. */
export type AdvertiserSuggestionKey = 'website' | 'social' | 'address' | 'content' | 'stale';

/** A signal that may help the dealer support an advertiser. */
export interface AdvertiserSuggestionTag {
    /** Kind of suggestion. */
    key: AdvertiserSuggestionKey;
    /** Tag text. */
    label: string;
}

/** One row of the dealer's advertisers table. */
export interface DealerAdvertiserListRow {
    /** Advertiser id. */
    id: string;
    /** Business name. */
    name: string;
    /** Region code. */
    region: string;
    /** State code. */
    state: string;
    /** City. */
    city: string;
    /** Business category. */
    category: string;
    /** Images and videos. */
    contentCount: number;
    /** Scheduled locations. */
    locationCount: number;
    /** Locations that are not playing. */
    downCount: number;
    /** Suggestion tags. */
    suggestions: AdvertiserSuggestionTag[];
    /** Whether the dealer availed the Prospect Analyzer. */
    hasProspectAnalyzer: boolean;
    /** Whether a Prospect Analysis can be requested now: availed and not yet requested. */
    canRequestProspect: boolean;
    /** Suggestion names, used for export. */
    suggestionLabels: string;
    /** Plays this month. */
    plays: number;
    /** `Active` while their ads are scheduled. */
    status: 'Active' | 'Inactive';
    /** Whether their ads are playing. */
    playState: AdvertiserPlayState;
    /** ISO creation date. */
    createdAt: string;
    /** Assigned dealer with its region, as a one-item list for the name-list cell; shown to admins. */
    dealers: NameListItem[];
    /** Assigned dealer name, used for search and export. */
    dealerNames: string;
    /** Phone number. */
    phone: string;
    /** Website; empty when none. */
    website: string;
}

/** How the Play count chart groups days. */
export type AdvertiserChartGranularity = 'day' | 'week' | 'month';

/** Shape of the Play count chart. */
export type AdvertiserChartType = 'bar' | 'line';

/** Tabs of the advertiser profile. */
export type AdvertiserProfileTab = 'delivery' | 'content' | 'opportunities' | 'history';

/** Whether the Delivery table lists plays by host or by content. */
export type AdvertiserDeliveryView = 'host' | 'content';
