import {
    DashboardDatasetKey,
    DashboardMonthPhase,
    DashboardTone,
} from '@features/dashboard/interfaces/dashboard.interfaces';
import { DropdownOption, MonthKey } from '@ntv360/component-pantry';
import { SVG_ICONS } from '@shared/constants';

/**
 * Chart display type for the switch-graph dropdown.
 */
export type DashboardChartType = 'line' | 'bar';

/**
 * All 12 calendar month keys as defined by the pantry component.
 */
export const MONTH_KEYS: MonthKey[] = [
    'jan',
    'feb',
    'mar',
    'apr',
    'may',
    'jun',
    'jul',
    'aug',
    'sep',
    'oct',
    'nov',
    'dec',
];

/**
 * All 12 calendar months for the Month dropdown.
 */
export const MONTH_OPTIONS: DropdownOption[] = [
    { label: 'Months', value: -1 },
    { label: 'January', value: 0 },
    { label: 'February', value: 1 },
    { label: 'March', value: 2 },
    { label: 'April', value: 3 },
    { label: 'May', value: 4 },
    { label: 'June', value: 5 },
    { label: 'July', value: 6 },
    { label: 'August', value: 7 },
    { label: 'September', value: 8 },
    { label: 'October', value: 9 },
    { label: 'November', value: 10 },
    { label: 'December', value: 11 },
];

/**
 * Switch Graph dropdown: Basic Line Chart / Group Bar Chart.
 */
export const CHART_TYPE_OPTIONS: DropdownOption[] = [
    { label: 'Line Graph', value: 'line' },
    { label: 'Bar Graph', value: 'bar' },
];

/**
 * Configuration structure for the overview statistics cards.
 */
export interface StatCardConfig {
    /** Human-readable title for the card. */
    title: string;
    /** The dataset key this card represents (used for lookup and selection). */
    datasetKey: DashboardDatasetKey;
    /** Identifier for the SVG icon to display. */
    iconKey: string;
    /** Optional color overrides; omit to use the default accent icon styling. */
    customColor?: { iconColor: string; bgColor: string };
}

/**
 * Configuration for the license status metrics displayed in the graph header.
 */
export interface LicenseMetricConfig {
    /** Target property key in the license metrics object. */
    key: 'online' | 'offline' | 'pending' | 'demo' | 'inactive' | 'assigned' | 'unassigned';
    /** Human-readable label for the metric. */
    label: string;
    /** Specific BEM modifier class for targeting colors. */
    modifier: string;
}

/**
 * Configuration for the legend items in the growth chart.
 */
export interface LegendItemConfig {
    /** Label to show in the legend. */
    label: string;
    /** Specific BEM modifier class for color application. */
    modifier: string;
}

/**
 * Icon treatment shared by every dashboard overview card: a saturated glyph over
 * the same hue at 12% alpha, matching the stat cards on the dealers page. The row
 * is a filter — one card is selected at a time — so all four carry one colour and
 * the selected-state wash stays the only thing telling them apart.
 */
export const STAT_CARD_ICON_COLOR: { iconColor: string; bgColor: string } = {
    iconColor: 'var(--accent-action)',
    bgColor: 'var(--accent-action-transparent)',
};

/**
 * Static configuration for the four primary dashboard overview cards.
 */
export const STAT_CARDS_CONFIG: StatCardConfig[] = [
    {
        title: 'Total Hosts',
        datasetKey: 'hosts',
        iconKey: SVG_ICONS.users,
        customColor: STAT_CARD_ICON_COLOR,
    },
    {
        title: 'Total Dealers',
        datasetKey: 'dealers',
        iconKey: SVG_ICONS.dealers,
        customColor: STAT_CARD_ICON_COLOR,
    },
    {
        title: 'Total Advertisers',
        datasetKey: 'advertisers',
        iconKey: SVG_ICONS.users,
        customColor: STAT_CARD_ICON_COLOR,
    },
    {
        title: 'Total Licenses',
        datasetKey: 'licenses',
        iconKey: SVG_ICONS.licenses,
        customColor: STAT_CARD_ICON_COLOR,
    },
];

/**
 * Ordered configuration for the detailed license status metrics.
 */
export const LICENSE_METRIC_CONFIGS: LicenseMetricConfig[] = [
    { key: 'online', label: 'Online', modifier: 'online' },
    { key: 'offline', label: 'Offline', modifier: 'offline' },
    { key: 'pending', label: 'Pending', modifier: 'pending' },
    { key: 'demo', label: 'Demo', modifier: 'demo' },
    { key: 'inactive', label: 'Inactive', modifier: 'inactive' },
    { key: 'assigned', label: 'Assigned', modifier: 'assigned' },
    { key: 'unassigned', label: 'Unassigned', modifier: 'unassigned' },
];

/**
 * List of legend items for the chart.
 */
export const GRAPH_LEGEND_ITEMS: LegendItemConfig[] = [
    { label: 'Growth', modifier: 'growth' },
    { label: 'Downturn', modifier: 'downturn' },
];

/** Number of dealers listed in the Top Dealers card. */
export const TOP_DEALERS_LIMIT: number = 10;

/**
 * Minimum share of the donut circumference any non-zero Raspberry Pi version slice is
 * padded up to, so single-license versions stay visible and hoverable.
 */
export const MIN_DONUT_SLICE_SHARE = 0.01;

/**
 * Delay before the padded donut series is pushed onto the chart. Must outlast the pantry
 * donut's own 100ms debounced options update, which would otherwise overwrite it.
 */
export const DONUT_SERIES_PAD_DELAY_MS = 200;

/** Icon, tint and description of each admin KPI card. */
export const KPI_CARD_PRESENTATION: Record<
    DashboardDatasetKey,
    { description: string; icon: string; tone: DashboardTone }
> = {
    hosts: { description: 'Venue partners on the network', icon: 'map', tone: 'blue' },
    dealers: { description: 'Dealer accounts on the network', icon: 'briefcase', tone: 'green' },
    advertisers: { description: 'Advertisers across all dealers', icon: 'ads', tone: 'teal' },
    licenses: { description: 'Licenses issued to players', icon: 'licenses', tone: 'purple' },
    users: { description: 'User accounts on the network', icon: 'users', tone: 'blue' },
    assets: { description: 'Files in the media library', icon: 'upload', tone: 'teal' },
};

/** Number of entries listed in Recent Activity. */
export const RECENT_ACTIVITY_LIMIT: number = 12;

/** Recent Activity icon per action badge label. */
export const ACTIVITY_ICON_BY_ACTION: Record<string, string> = {
    Added: 'plus',
    Created: 'plus',
    Generated: 'plus',
    Updated: 'pencil-edit',
    Deleted: 'trash',
    Removed: 'trash',
    Unassigned: 'trash',
    Uploaded: 'upload',
    Exported: 'file-excel',
    'Logged In': 'sign-in',
    Impersonated: 'users',
};

/** Recent Activity tint per action badge label. */
export const ACTIVITY_TONE_BY_ACTION: Record<string, DashboardTone> = {
    Added: 'green',
    Created: 'green',
    Generated: 'green',
    Updated: 'blue',
    Exported: 'blue',
    Assigned: 'orange',
    Impersonated: 'orange',
    Linked: 'orange',
    Deleted: 'red',
    Removed: 'red',
    Unassigned: 'red',
    Unlinked: 'red',
};

/** Months drawn in Total Installations, counted from the current month. */
export const INSTALLATION_MONTH_OFFSETS: number[] = [-3, -2, -1, 0, 1];

/** Tooltip wording of an installations bar per month phase. */
export const INSTALLATION_PHASE_LABELS: Record<DashboardMonthPhase, string> = {
    past: 'Installed',
    now: 'This Month',
    next: 'Upcoming',
};

/** Gauge colours of the Raspberry Pi versions, applied in order. */
export const PI_VERSION_COLORS: string[] = [
    '#f07b7b',
    '#8378cf',
    '#3db5a3',
    '#e73535',
    '#ffcbb8',
    '#ffc04d',
    '#709ff8',
];
