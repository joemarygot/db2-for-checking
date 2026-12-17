/** Local Imports */
import { IconName } from '../../shared/icon/icon.constants';

/** Link in the side navigation. */
export interface UINavItem {
    /** Page id. */
    id: string;
    /** Text shown in the menu. */
    label: string;
    /** Icon beside the text. */
    icon: IconName;
}

/** Tone of a number or a left border. */
export type UITone = 'default' | 'orange' | 'green' | 'red';

/** Small figure box inside a card. */
export interface UIStatBox {
    /** Uppercase caption. */
    label: string;
    /** Figure shown. */
    value: string;
    /** Colour of the figure and the left border. */
    tone: UITone;
    /** Whether an info icon follows the caption. */
    hasInfo?: boolean;
}

/** One bar of the top franchisees chart. */
export interface UIFranchiseeBar {
    /** Franchisee name. */
    name: string;
    /** Number of businesses. */
    count: number;
    /** Share of all businesses, in percent. */
    share: number;
}

/** Connection state of a business. */
export type UIBusinessStatus = 'healthy' | 'not-connected';

/** Row of the latest businesses list. */
export interface UILatestBusiness {
    /** Business name. */
    name: string;
    /** Franchisee that owns the business. */
    franchisee: string;
    /** Date the business was added. */
    addedOn: string;
    /** Connection state. */
    status: UIBusinessStatus;
}

/** Row of the Google connection health card. */
export interface UIHealthRow {
    /** Row caption. */
    label: string;
    /** Number of businesses. */
    count: number;
    /** Colour of the left border. */
    tone: UITone;
}

/** Backend the dashboard depends on. */
export interface UIService {
    /** Service name. */
    name: string;
    /** What the service does. */
    description: string;
    /** Last response time in milliseconds. */
    latencyMs: number;
    /** Time of the last check. */
    checkedAt: string;
}
