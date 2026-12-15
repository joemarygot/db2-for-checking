import { ApiDealer } from '@core/services/dealer/dealer.interface';
import { ApiLicense } from '@core/services/licenses/licenses.interfaces';
import { ApiContent } from '@core/services/media-library/media-library.interface';
import { ApiUser } from '@core/services/users/users.interface';
import { StatsData } from '@shared/interfaces';

/**
 * Keys for the different datasets available on the dashboard.
 * @typedef {'hosts' | 'dealers' | 'advertisers' | 'licenses' | 'users' | 'assets'} DashboardDatasetKey
 */
export type DashboardDatasetKey =
    'hosts' | 'dealers' | 'advertisers' | 'licenses' | 'users' | 'assets';

/**
 * Union type representing the primary entities processed by the dashboard.
 */
export type DashboardEntity = ApiDealer | ApiLicense | ApiUser | ApiContent;

/**
 * Internal interface for storing resolved client type IDs.
 *
 * @interface ClientTypeIds
 * @property {string | null} dealerTypeId - The unique ID for the 'DEALER' client type.
 * @property {string | null} advertiserTypeId - The unique ID for the 'ADVERTISER' client type.
 */
export interface ClientTypeIds {
    dealerTypeId: string | null;
    advertiserTypeId: string | null;
}

/**
 * Keys for the different time ranges available for the dashboard chart.
 * @typedef {'year' | 'last-6'} DashboardRangeKey
 */
export type DashboardRangeKey = 'year' | 'last-6';

/**
 * Represents the data structure for a single card in the dashboard overview.
 *
 * @interface DashboardOverviewCard
 * @property {number} totalCount - The total number of items in the dataset.
 * @property {number} thisWeekCount - The number of items added during the current week.
 * @property {number} lastWeekCount - The number of items added during the previous week.
 */
export interface DashboardOverviewCard {
    totalCount: number;
    thisWeekCount: number;
    lastWeekCount: number;
}

/**
 * Represents a single recent activity item on the dashboard.
 *
 * @interface DashboardActivityItem
 * @property {string} id - Unique identifier for the activity item.
 * @property {DashboardDatasetKey} type - The category of the activity.
 * @property {string} title - The display title for the activity.
 * @property {string} description - A detailed description of the activity.
 * @property {string} createdAt - ISO string of when the activity occurred.
 */
export interface DashboardActivityItem {
    id: string;
    type: DashboardDatasetKey;
    title: string;
    description: string;
    createdAt: string;
}

/**
 * The complete overview data for the dashboard.
 *
 * @interface DashboardOverview
 * @property {Record<DashboardDatasetKey, DashboardOverviewCard>} cards - Map of dataset keys to their card data.
 * @property {DashboardActivityItem[]} recentActivity - List of the latest activities across all datasets.
 */
export interface DashboardOverview {
    cards: Record<DashboardDatasetKey, DashboardOverviewCard>;
    recentActivity: DashboardActivityItem[];
}

/**
 * Data structure required to render the dashboard chart.
 *
 * @interface DashboardChartData
 * @property {string[]} categories - Labels for the X-axis (e.g., month names).
 * @property {number[]} cumulative - Array of cumulative growth values.
 * @property {number[]} monthly - Array of monthly new entry values.
 * @property {number} totalActive - The final cumulative count for the period.
 */
export interface DashboardChartData {
    categories: string[];
    cumulative: number[];
    monthly: number[];
    totalActive: number;
}

/**
 * Data needed for the overall dashboard view.
 *
 * @interface DashboardViewModel
 * @property {StatsData[]} statsCards - Mapped data for the stat card components.
 * @property {DashboardChartData} chart - Data for the growth chart.
 * @property {DashboardActivityItem[]} recentActivity - List of recent historical activities.
 */
export interface DashboardViewModel {
    statsCards: StatsData[];
    chart: DashboardChartData;
    recentActivity: DashboardActivityItem[];
}

/**
 * Data structure for Raspberry Pi model version distribution.
 *
 * @interface DashboardPiVersions
 * @property {string} rpiModel - The model name of the Raspberry Pi.
 * @property {number} count - The number of devices using this model.
 */
export interface DashboardPiVersions {
    rpiModel: string;
    count: number;
}

/**
 * A ranked row in the Top Dealers card.
 *
 * @interface DashboardTopDealer
 * @property {string | null} dealerId - Dealer owner id for the `/dealers/:id` route; null disables the row button.
 * @property {string} name - The display name of the dealer.
 * @property {number} activeLicenses - The dealer's active license count.
 * @property {number} share - Dealer's active licenses / total active licenses (0–1).
 */
export interface DashboardTopDealer {
    dealerId: string | null;
    name: string;
    activeLicenses: number;
    share: number;
}

/**
 * Summary of installation metrics over different time windows.
 *
 * @interface DashboardInstallations
 * @property {number} total - The cumulative number of installations.
 * @property {number} lastMonth - The number of installations in the last 30 days.
 * @property {number} last3Months - The number of installations in the last 90 days.
 */
export interface DashboardInstallations {
    total: number;
    currentMonth: number;
    upcomingMonth: number;
    lastMonth: number;
    last3Months: number;
}

/**
 * Breakdown of user roles across the platform.
 *
 * @interface DashboardUsersDistribution
 * @property {number} total - The total count of registered users.
 * @property {number} user - Count of standard users.
 * @property {number} dealerAdmin - Count of dealer administrators.
 * @property {number} dealer - Count of standard dealer users.
 * @property {number} administrator - Count of system administrators.
 */
export interface DashboardUsersDistribution {
    total: number;
    user: number;
    dealerAdmin: number;
    dealer: number;
    administrator: number;
}

/**
 * Breakdown of license statuses for the dashboard header.
 *
 * @interface DashboardLicenseMetrics
 * @property {number} online - Count of licenses with active devices.
 * @property {number} offline - Count of licenses with inactive devices.
 * @property {number} pending - Count of licenses waiting for activation.
 * @property {number} demo - Count of licenses in demo mode.
 * @property {number} inactive - Count of deactivated licenses.
 * @property {number} assigned - Count of licenses assigned to a host location.
 * @property {number} unassigned - Count of licenses without a host location.
 */
export interface DashboardLicenseMetrics {
    online: number;
    offline: number;
    pending: number;
    demo: number;
    inactive: number;
    assigned: number;
    unassigned: number;
}

/**
 * Auth traits stored in session storage after login/validation.
 */
export interface DashboardUserTraits {
    data: {
        userId: string;
        organizationId: string;
        roleId: string;
        userName: string;
        emailAddress: string;
        firstName: string;
        lastName: string;
        contactNumber: string;
        lastLoginAt: string;
        roleName: string;
        roleCode: string;
        clientTypeName?: string;
        message: string;
    };
}

/**
 * Stat card model used by the dashboard overview.
 */
export type DashboardStatCard = StatsData & {
    datasetKey: DashboardDatasetKey;
};

/**
 * Parameters used for batch-fetching chart growth data.
 */
export interface ChartBatchParams {
    start?: string;
    end?: string;
    clientTypeId?: string | null;
}

/** Tint of an icon tile on the admin dashboard. */
export type DashboardTone = 'blue' | 'green' | 'teal' | 'red' | 'orange' | 'purple';

/** One KPI card of the admin dashboard. */
export interface DashboardKpiCard {
    /** Dataset the card selects in the chart. */
    datasetKey: DashboardDatasetKey;
    /** Card title. */
    title: string;
    /** Line under the title. */
    description: string;
    /** Sprite icon id. */
    icon: string;
    /** Icon tile tint. */
    tone: DashboardTone;
    /** Formatted overall total. */
    total: string;
    /** Records created this week. */
    thisWeek: number;
    /** Records created last week. */
    lastWeek: number;
    /** This week minus last week with its sign, e.g. `+4` or `-2`. */
    thisWeekDelta: string;
    /** Whether this week is at least last week. */
    isRising: boolean;
    /** Whether the chart is showing this dataset. */
    isSelected: boolean;
}

/** One Raspberry Pi version on the gauge and its tile. */
export interface DashboardPiSegment {
    /** Model name. */
    label: string;
    /** Formatted player count. */
    total: string;
    /** Share of all players, e.g. `42%`. */
    percent: string;
    /** Colour of the arc and tile. */
    color: string;
    /** SVG path of the arc. */
    arc: string;
}

/** Where a month sits relative to the current one. */
export type DashboardMonthPhase = 'past' | 'now' | 'next';

/** One bar of the Total Installations card. */
export interface DashboardInstallationBar {
    /** Short month name shown under the bar. */
    label: string;
    /** Month and year shown in the tooltip. */
    period: string;
    /** Wording of the tooltip row. */
    status: string;
    /** Formatted installation count. */
    value: string;
    /** Whether the month is past, current or upcoming. */
    phase: DashboardMonthPhase;
    /** Bar height as a percentage of the tallest bar. */
    height: string;
}

/** One bar of the Users by Role card. */
export interface DashboardRoleBar {
    /** Role name. */
    label: string;
    /** Formatted account count. */
    value: string;
    /** Share of all user accounts, e.g. `8%`. */
    share: string;
    /** Bar width as a percentage of the axis. */
    width: string;
}

/** One number on a chart axis. */
export interface DashboardAxisTick {
    /** Formatted number. */
    label: string;
    /** Distance from the start of the axis, as a percentage. */
    offset: string;
}

/** One row of the Recent Activity card. */
export interface DashboardRecentActivity {
    /** Event id. */
    id: string;
    /** What happened. */
    text: string;
    /** Who did it and when. */
    meta: string;
    /** Sprite icon id. */
    icon: string;
    /** Icon tile tint. */
    tone: DashboardTone;
}
