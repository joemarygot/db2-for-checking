/** Local Imports */
import { IconName } from '../../shared/icon/icon.constants';

/** Pipeline status of a prospect. */
export type ProspectStatus = 'New' | 'Contacted' | 'Follow-up';

/** One business row in the Business Found table. */
export interface UIProspect {
    /** Stable id. */
    id: string;
    /** Business name. */
    name: string;
    /** Dealer alias chip shown before the name, if any. */
    tag?: string;
    /** City, state and ZIP. */
    address: string;
    /** Google rating out of 5. */
    rating: number;
    /** Business category. */
    category: string;
    /** Google Business Profile score out of 10. */
    gbp: number;
    /** Website score out of 10. */
    web: number;
    /** Change of the website score since the last analysis, in percent. */
    webDelta?: number;
    /** Social score out of 10. */
    soc: number;
    /** Change of the social score since the last analysis, in percent. */
    socDelta?: number;
    /** Overall score out of 10. */
    total: number;
    /** Change of the overall score since the last analysis, in percent. */
    totalDelta?: number;
    /** Pipeline status. */
    status: ProspectStatus;
    /** When the business was found, as an ISO date. */
    searchedAt: string;
    /** When the business was last analyzed, as an ISO date. */
    analyzedAt: string;
}

/** One summary card above the table. */
export interface UIStatCard {
    /** Card title. */
    title: string;
    /** Line under the title. */
    description: string;
    /** Number shown on the card. */
    value: number;
    /** Icon in the corner badge. */
    icon: IconName;
    /** Colour theme of the badge. */
    tone: 'blue' | 'red' | 'orange' | 'pink';
    /** Whether the card is highlighted. */
    isActive?: boolean;
}

/** One view tab above the table. */
export interface UIViewTab {
    /** Stable id. */
    id: 'list' | 'grid' | 'map' | 'archive';
    /** Tab label. */
    label: string;
    /** Tab icon. */
    icon: IconName;
}

/** One option of the Sort by menu. */
export interface UISortOption {
    /** Stable id. */
    id: 'searched' | 'name' | 'total' | 'analyzed';
    /** Menu label. */
    label: string;
}
