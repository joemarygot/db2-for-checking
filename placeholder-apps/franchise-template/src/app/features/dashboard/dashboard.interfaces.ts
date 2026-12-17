/** Local Imports */
import { IconName } from '../../shared/icon/icon.constants';

/** One link of the side navigation. */
export interface UINavItem {
    /** Page id. */
    id: string;
    /** Text of the link. */
    label: string;
    /** Icon before the text. */
    icon: IconName;
    /** Unread count shown as a red badge. */
    badge?: number;
}

/** A titled group of side navigation links. */
export interface UINavSection {
    /** Heading of the group. */
    title: string;
    /** Links of the group. */
    items: UINavItem[];
}

/** Date range the dashboard counts over. */
export type UIRange = '7d' | '14d' | '30d' | 'all';

/** One button of the range picker. */
export interface UIRangeOption {
    /** Range id. */
    id: UIRange;
    /** Button text. */
    label: string;
    /** Suffix shown under the numbers, e.g. "Last 14 days". */
    caption: string;
}

/** Colour of a big stat tile. */
export type UIStatTone = 'navy' | 'magenta' | 'red' | 'orange';

/** One big coloured stat tile. */
export interface UIStatTile {
    /** Tile id, used to look up its number. */
    id: string;
    /** Heading of the tile. */
    label: string;
    /** Text before the range caption. */
    note: string;
    /** Icon at the top right. */
    icon: IconName;
    /** Background colour. */
    tone: UIStatTone;
}

/** One small dark stat tile. */
export interface UIQueueTile {
    /** Tile id, used to look up its number. */
    id: string;
    /** Heading of the tile. */
    label: string;
    /** Text before the range caption. */
    note: string;
    /** Icon at the top right. */
    icon: IconName;
}

/** Ticket status. */
export type UITicketStatus =
    | 'invited'
    | 'new'
    | 'needs-info'
    | 'in-progress'
    | 'deploying'
    | 'client-review'
    | 'live';

/** One tab of the tickets table. */
export interface UITicketTab {
    /** Tab id. */
    id: string;
    /** Tab text. */
    label: string;
    /** Statuses the tab shows; empty for all. */
    statuses: UITicketStatus[];
}

/** One ticket row. */
export interface UITicket {
    /** Ticket id. */
    id: string;
    /** Client business name. */
    client: string;
    /** Contact person at the client. */
    contact: string;
    /** Kind of client. */
    type: 'Dealer' | 'Franchise';
    /** Current status. */
    status: UITicketStatus;
    /** Template the site is built from. */
    template: string;
    /** Developer assigned, or empty. */
    developer: string;
    /** Relative time of the last change. */
    lastUpdate: string;
}
