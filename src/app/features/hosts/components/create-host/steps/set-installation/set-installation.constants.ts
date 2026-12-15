/** Status of another host's installation shown on the Step 3 calendar. */
export type OtherInstallStatus = 'overdue' | 'scheduled' | 'installed';

/** A made-up installation belonging to another host, placed relative to today. */
export interface OtherHostInstall {
    /** Days from today the installation falls on (negative = in the past). */
    dayOffset: number;
    /** Host display name. */
    host: string;
    /** Number of licenses installed that day. */
    licenses: number;
    /** Whether the player came online (only meaningful for past dates). */
    installed?: boolean;
}

/** Sample installations of other hosts (dummy data) so the calendar shows neighbouring workload. */
export const OTHER_HOST_INSTALLS: OtherHostInstall[] = [
    { dayOffset: -34, host: 'Riverside Diner', licenses: 1 },
    { dayOffset: -26, host: 'Hillcrest Market', licenses: 3 },
    { dayOffset: -19, host: 'Alder Street Cafe', licenses: 2 },
    { dayOffset: -14, host: 'Maple Fitness', licenses: 1, installed: true },
    { dayOffset: -12, host: 'Harbor Bakery', licenses: 4 },
    { dayOffset: -12, host: 'Riverside Diner', licenses: 1, installed: true },
    { dayOffset: -9, host: 'Foxglove Salon', licenses: 1, installed: true },
    { dayOffset: -9, host: 'Lakeview Hardware', licenses: 2 },
    { dayOffset: -9, host: 'Northgate Pharmacy', licenses: 1 },
    { dayOffset: -6, host: 'Crescent Books', licenses: 2, installed: true },
    { dayOffset: -3, host: 'Maple Fitness', licenses: 1, installed: true },
    { dayOffset: -3, host: 'Quarry Pizza', licenses: 1 },
    { dayOffset: -1, host: 'Summit Optical', licenses: 2, installed: true },
    { dayOffset: 0, host: 'Riverside Diner', licenses: 2 },
    { dayOffset: 0, host: 'Iron Oak Brewing', licenses: 6 },
    { dayOffset: 0, host: 'Linden Dental', licenses: 1 },
    { dayOffset: 0, host: 'Cobalt Cleaners', licenses: 1 },
    { dayOffset: 0, host: 'Willow Florist', licenses: 3 },
    { dayOffset: 2, host: 'Harbor Bakery', licenses: 1 },
    { dayOffset: 3, host: 'Sunrise Yoga', licenses: 2 },
    { dayOffset: 3, host: 'Granite Gym', licenses: 1 },
    { dayOffset: 7, host: 'Bluebird Cafe', licenses: 1 },
    { dayOffset: 7, host: 'Cedar Auto', licenses: 2 },
    { dayOffset: 7, host: 'Delta Tires', licenses: 1 },
    { dayOffset: 10, host: 'Fern Boutique', licenses: 1 },
    { dayOffset: 13, host: 'Lakeview Hardware', licenses: 1 },
    { dayOffset: 13, host: 'Maple Fitness', licenses: 3 },
    { dayOffset: 14, host: 'Orchard Grocer', licenses: 2 },
    { dayOffset: 18, host: 'Quarry Pizza', licenses: 2 },
    { dayOffset: 21, host: 'Hillcrest Market', licenses: 1 },
    { dayOffset: 21, host: 'Alder Street Cafe', licenses: 1 },
    { dayOffset: 21, host: 'Crescent Books', licenses: 2 },
    { dayOffset: 24, host: 'Summit Optical', licenses: 1 },
    { dayOffset: 27, host: 'Foxglove Salon', licenses: 1 },
    { dayOffset: 31, host: 'Northgate Pharmacy', licenses: 4 },
    { dayOffset: 35, host: 'Willow Florist', licenses: 1 },
    { dayOffset: 42, host: 'Linden Dental', licenses: 2 },
];

/** Sort order of the other-host tag groups inside a day cell. */
export const OTHER_INSTALL_STATUS_ORDER: readonly (OtherInstallStatus | 'mine')[] = [
    'mine',
    'overdue',
    'scheduled',
    'installed',
];

/** Legend entries shown above the calendar (the first is replaced by the host's name). */
export const INSTALL_LEGEND: readonly { key: OtherInstallStatus | 'mine'; label: string }[] = [
    { key: 'mine', label: 'This host' },
    { key: 'overdue', label: 'Due/Overdue' },
    { key: 'scheduled', label: 'Scheduled' },
    { key: 'installed', label: 'Installed' },
];

/** Weekday headers of the month calendar. */
export const INSTALL_WEEKDAYS: readonly string[] = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

/** Maximum host tags shown in a day cell before the "+N more" line. */
export const MAX_DAY_TAGS = 2;
