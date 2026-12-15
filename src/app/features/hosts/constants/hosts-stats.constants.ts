/** Local Imports */
import { HostStatsCardCopy, HostStatsCardKey } from '../interface/hosts-stats.interface';

/** Title, description and icon tint of each hosts stats card (Figma "Statistics Card Container"). */
export const HOST_STATS_CARDS: Record<HostStatsCardKey, HostStatsCardCopy> = {
    total: {
        title: 'Total Hosts',
        description: 'All registered Hosts',
        iconColor: '#3ADB30',
        bgColor: 'rgba(58, 219, 48, 0.12)',
    },
    thisWeek: {
        title: 'New Host Registered',
        description: 'Weekly Host registration comparison',
        iconColor: '#095AF3',
        bgColor: 'rgba(9, 90, 243, 0.12)',
    },
    lastWeek: {
        title: 'Last Week',
        description: 'Compared to two weeks ago',
        iconColor: '#E73535',
        bgColor: 'rgba(231, 53, 53, 0.12)',
    },
};

/** Sub-stat labels on the stats cards. */
export const HOST_STATS_LABELS: Readonly<
    Record<'active' | 'inactive' | 'thisWeek' | 'lastWeek', string>
> = {
    active: 'Active',
    inactive: 'Inactive',
    thisWeek: 'This Week',
    lastWeek: 'Last Week',
};

/** Colour classes for the Active / Inactive counts on the Total Hosts card. */
export const HOST_STATS_COLOR_CLASSES: Readonly<Record<'active' | 'inactive', string>> = {
    active: 'text-success-main',
    inactive: 'text-danger-main',
};
