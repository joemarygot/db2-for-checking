/** Shared Imports */
import { STAT_ICON_COLORS } from '@shared/constants';
import { StatsData, TableColumn, TableTag } from '@shared/interfaces';

/** Feature Imports */
import { LICENSE_STATUS_META } from '@features/licenses/constants/licenses-table.constants';

/** Local Imports */
import {
    InstallationLegendItem,
    InstallationStatus,
    InstallationUpcomingChip,
} from '../interfaces/installations.interface';

/** Days past its date after which an unpaired installation counts as expired instead of overdue. */
export const INSTALLATION_EXPIRED_AFTER_DAYS = 30;

/** Host tags a calendar day shows before the rest collapse behind a "more" line. */
export const INSTALLATION_DAY_TAG_LIMIT = 2;

/** Weekday headers of the month grid, Sunday first. */
export const INSTALLATION_WEEKDAYS: string[] = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

/** Month names, for the calendar header and the day panel title. */
export const INSTALLATION_MONTHS: string[] = [
    'January',
    'February',
    'March',
    'April',
    'May',
    'June',
    'July',
    'August',
    'September',
    'October',
    'November',
    'December',
];

/** Full weekday names, for the day panel title. */
export const INSTALLATION_WEEKDAY_NAMES: string[] = [
    'Sunday',
    'Monday',
    'Tuesday',
    'Wednesday',
    'Thursday',
    'Friday',
    'Saturday',
];

/** Order statuses are listed in, in the legend and the table's default sort. */
export const INSTALLATION_STATUS_ORDER: InstallationStatus[] = [
    'scheduled',
    'overdue',
    'installed',
    'expired',
];

/** Order host cards are listed in inside the day panel. */
export const INSTALLATION_PANEL_ORDER: InstallationStatus[] = ['scheduled', 'installed', 'overdue'];

/** Readable label of each status, as shown in the table, legend and cards. */
export const INSTALLATION_STATUS_LABELS: Record<InstallationStatus, string> = {
    scheduled: 'Scheduled',
    overdue: 'Due/Overdue',
    installed: 'Installed',
    expired: 'Expired',
};

/** Label of each status in the Filter by dropdown and its chips. */
export const INSTALLATION_FILTER_STATUS_LABELS: Record<InstallationStatus, string> = {
    scheduled: 'Scheduled',
    overdue: 'Overdue',
    installed: 'Installed',
    expired: 'Expired',
};

/** License status colours by key, so installation statuses share the license palette. */
const LICENSE_COLOR_BY_KEY: Record<string, string> = Object.fromEntries(
    LICENSE_STATUS_META.map(({ key, color }) => [key, color]),
);

/** Colour of each status, for the table row rail and the legend dots. */
export const INSTALLATION_STATUS_COLORS: Record<InstallationStatus, string> = {
    scheduled: LICENSE_COLOR_BY_KEY['Pending Install'],
    overdue: LICENSE_COLOR_BY_KEY['Inactive'],
    installed: LICENSE_COLOR_BY_KEY['Active'],
    expired: LICENSE_COLOR_BY_KEY['Unassigned'],
};

/** Row rail colour keyed by the readable status label. */
export const INSTALLATION_ACCENT_COLORS: Record<string, string> = Object.fromEntries(
    INSTALLATION_STATUS_ORDER.map((status) => [
        INSTALLATION_STATUS_LABELS[status],
        INSTALLATION_STATUS_COLORS[status],
    ]),
);

/** Legend beside the table title. */
export const INSTALLATION_TABLE_TAGS: TableTag[] = INSTALLATION_STATUS_ORDER.map((status) => ({
    label: INSTALLATION_STATUS_LABELS[status],
    color: INSTALLATION_STATUS_COLORS[status],
}));

/** Legend entries of the calendar, which has no expired entries. */
export const INSTALLATION_CALENDAR_LEGEND: InstallationLegendItem[] = (
    ['overdue', 'scheduled', 'installed'] as InstallationStatus[]
).map((status) => ({ status, label: INSTALLATION_STATUS_LABELS[status] }));

/** Player states a license can report. */
export const INSTALLATION_PLAYER_STATUSES: string[] = [
    'Not Paired',
    'Online',
    'Offline',
    'Disabled',
];

/** Placeholder of the search box. */
export const INSTALLATION_SEARCH_PLACEHOLDER = 'Search Host, Dealer Alias, or License Key';

/** Placeholder of the search box for dealers, who have no Dealer Alias. */
export const INSTALLATION_DEALER_SEARCH_PLACEHOLDER = 'Search Host or License Key';

/** Sortable text header; the table sorts these rows itself, so the type must match the data. */
const SORTABLE_TEXT = { filter: true, filterType: 'text' } as const;

/** Sortable number header. */
const SORTABLE_NUMBER = { filter: true, filterType: 'number' } as const;

/** Sortable date header; the dates are `MM/DD/YYYY` text, which the table reads as dates. */
const SORTABLE_DATE = { filter: true, filterType: 'date' } as const;

/** Columns of the list view; Dealer Alias is dropped for dealers by the page. */
export const INSTALLATION_COLUMNS: TableColumn[] = [
    {
        field: 'licenseKey',
        header: 'License Key',
        width: '300px',
        noCapitalize: true,
        ...SORTABLE_TEXT,
    },
    { field: 'hostName', header: 'Host', width: '200px', noCapitalize: true, ...SORTABLE_TEXT },
    { field: 'address', header: 'Address', width: '300px', noCapitalize: true, ...SORTABLE_TEXT },
    {
        field: 'dealerAlias',
        header: 'Dealer Alias',
        width: '150px',
        noCapitalize: true,
        ...SORTABLE_TEXT,
    },
    { field: 'statusLabel', header: 'Installation', width: '130px', ...SORTABLE_TEXT },
    { field: 'progressPercent', header: 'Progress', width: '170px', ...SORTABLE_NUMBER },
    { field: 'playerStatus', header: 'Player Status', width: '150px', ...SORTABLE_TEXT },
    {
        field: 'installationDateLabel',
        header: 'Installation Date',
        width: '170px',
        ...SORTABLE_DATE,
    },
    { field: 'requestDateLabel', header: 'Installation Request', width: '180px', ...SORTABLE_DATE },
];

/** Quick chips above the list, narrowing it to upcoming or late installations. */
export const INSTALLATION_UPCOMING_CHIPS: InstallationUpcomingChip[] = [
    { key: 'all', label: 'All' },
    { key: 'next3', label: 'Next 3 days' },
    { key: 'week', label: 'This week' },
];

/** Icon colour of each stat card, one palette colour per card. */
const STAT_COLORS = {
    scheduled: STAT_ICON_COLORS.information,
    overdue: STAT_ICON_COLORS.danger,
    thisMonth: STAT_ICON_COLORS.success,
    nextMonth: STAT_ICON_COLORS.purple,
};

/**
 * Builds the four stat cards above the page.
 *
 * @param counts - Totals and month names to show.
 * @returns The cards, in display order.
 */
export function buildInstallationStats(counts: {
    scheduled: number;
    overdue: number;
    thisMonth: number;
    nextMonth: number;
    thisMonthName: string;
    nextMonthName: string;
}): StatsData[] {
    return [
        {
            title: 'Scheduled',
            customColor: STAT_COLORS.scheduled,
            description: 'Date set, not yet installed',
            iconKey: 'clock',
            total: String(counts.scheduled),
        },
        {
            title: 'Overdue',
            customColor: STAT_COLORS.overdue,
            description: 'Date passed, player not online',
            iconKey: 'circle-exclamation',
            total: String(counts.overdue),
        },
        {
            title: 'This Month',
            customColor: STAT_COLORS.thisMonth,
            description: `Installations in ${counts.thisMonthName}`,
            iconKey: 'calendar',
            total: String(counts.thisMonth),
        },
        {
            title: 'Next Month',
            customColor: STAT_COLORS.nextMonth,
            description: `Installations in ${counts.nextMonthName}`,
            iconKey: 'calendars',
            total: String(counts.nextMonth),
        },
    ];
}
