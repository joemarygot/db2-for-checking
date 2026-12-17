/** Local Imports */
import { IconName } from '../../shared/icon/icon.constants';

/** One link in the side navigation. */
export interface UINavItem {
    /** Stable id. */
    id: string;
    /** Link label. */
    label: string;
    /** Link icon. */
    icon: IconName;
    /** Count shown in a badge after the label, if any. */
    badge?: number;
}

/** One entity card in the top row (Dealers, Hosts, Advertisers, Licenses). */
export interface UIEntityCard {
    /** Card title. */
    title: string;
    /** Title icon. */
    icon: IconName;
    /** Number in the green tile. */
    primaryValue: number;
    /** Label under the green tile number. */
    primaryLabel: string;
    /** Number in the grey tile. */
    secondaryValue: number;
    /** Label under the grey tile number. */
    secondaryLabel: string;
    /** Total shown under the tiles. */
    total: number;
    /** Label under the total. */
    totalLabel: string;
    /** Red warning line under the total, if any. */
    alert?: string;
    /** Items added this week. */
    newThisWeek: number;
    /** Items added last week. */
    newLastWeek: number;
}

/** One figure inside a stat card. */
export interface UIStatFigure {
    /** Number shown. */
    value: number;
    /** Label under the number. */
    label: string;
    /** Icon before the label. */
    icon: IconName;
    /** Icon colour. */
    tone?: 'green' | 'red' | 'grey';
}

/** One stat card with one or more figures. */
export interface UIStatCard {
    /** Card title. */
    title: string;
    /** Title icon. */
    icon: IconName;
    /** Figures in the card. */
    figures: UIStatFigure[];
}
