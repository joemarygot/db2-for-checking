/** The three hosts stats cards. */
export type HostStatsCardKey = 'total' | 'thisWeek' | 'lastWeek';

/** Static copy and icon tint of one hosts stats card. */
export interface HostStatsCardCopy {
    title: string;
    description: string;
    iconColor: string;
    bgColor: string;
}
