/** Core Imports */
import type {
    ApiDealerRiskCounts,
    ApiDealerRiskStat,
    ApiDealerSetupProgressCounts,
    ApiDealerSetupProgressStat,
} from '@core/services/dealer/dealer.interface';

/** Third Party Imports */
import type { DropdownOption } from '@ntv360/component-pantry';

/** Local Imports */
import type { DealerAnalyticsSeries, DealerAnalyticsYear } from '../interfaces';

/** Months plotted by the analytics cards. */
const MONTHS_PER_YEAR = 12;

/** Weekly buckets per month in the analytics payloads. */
const WEEKS_PER_MONTH = 4;

/** Series colours of the analytics cards, matching the Tailwind tokens named on each key. */
const DEALER_ANALYTICS_COLORS = {
    informationMain: '#095AF3',
    successMain: '#3ADB30',
    warningMain: '#FFA500',
    dangerMain: '#E83E3E',
};

/** Height of the graph inside each analytics card, as on the Advertiser Analytics card. */
export const DEALER_ANALYTICS_CHART_HEIGHT = '360px';

/** Years the analytics year dropdown offers, this year first. */
export const DEALER_ANALYTICS_YEAR_COUNT = 4;

/** Short month names on the analytics x-axis. */
export const DEALER_ANALYTICS_MONTH_LABELS: string[] = [
    'Jan',
    'Feb',
    'Mar',
    'Apr',
    'May',
    'Jun',
    'Jul',
    'Aug',
    'Sep',
    'Oct',
    'Nov',
    'Dec',
];

/** Options of the analytics month dropdown: the whole year, then each month by index. */
export const DEALER_ANALYTICS_MONTH_OPTIONS: DropdownOption[] = [
    { label: 'Month', value: 'all' },
    ...[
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
    ].map((label, index) => ({ label, value: `${index}` })),
];

/** Series of the Dealer Setup Progress Overview line chart, in legend order. */
export const SETUP_PROGRESS_SERIES: DealerAnalyticsSeries[] = [
    { key: 'onboarding', label: 'Onboarding', color: DEALER_ANALYTICS_COLORS.informationMain },
    { key: 'active', label: 'Active', color: DEALER_ANALYTICS_COLORS.successMain },
];

/** Series of the Risk Status Overview bar chart, in legend order. */
export const RISK_STATUS_SERIES: DealerAnalyticsSeries[] = [
    { key: 'onTrack', label: 'On Track', color: DEALER_ANALYTICS_COLORS.successMain },
    { key: 'atRisk', label: 'At Risk', color: DEALER_ANALYTICS_COLORS.warningMain },
    { key: 'highRisk', label: 'High Risk', color: DEALER_ANALYTICS_COLORS.dangerMain },
];

/**
 * Splits a monthly total into four weekly values.
 *
 * @param total - The month's total, kept exactly as the sum of the result.
 * @returns Four weekly values, with the remainder on the last week.
 */
function toWeeklyValues(total: number): number[] {
    const base = Math.floor(total / WEEKS_PER_MONTH);
    return [base, base, base, total - base * (WEEKS_PER_MONTH - 1)];
}

/**
 * Turns monthly API entries into the current year's analytics values.
 *
 * @param stats - Monthly entries, 1-based `month`, with a `week` breakdown.
 * @param series - Series to read from each entry.
 * @returns One year of values; months the API omits count as zero.
 */
function toAnalyticsYears<TCounts extends object>(
    stats: (TCounts & { month: number; week: Record<string, TCounts> })[],
    series: DealerAnalyticsSeries[],
): DealerAnalyticsYear[] {
    const byMonth = new Map(stats.map((entry) => [entry.month, entry]));
    const read = (counts: TCounts | undefined, key: string): number =>
        Number((counts as Record<string, number | null> | undefined)?.[key] ?? 0);
    const values: DealerAnalyticsYear['values'] = {};

    for (const { key } of series) {
        const monthly: number[] = [];
        const weekly: number[][] = [];

        for (let month = 1; month <= MONTHS_PER_YEAR; month++) {
            const entry = byMonth.get(month);
            const total = read(entry, key);
            const weeks = Array.from({ length: WEEKS_PER_MONTH }, (_, week) =>
                read(entry?.week?.[String(week + 1)], key),
            );

            monthly.push(total);
            weekly.push(weeks.some((value) => value !== 0) ? weeks : toWeeklyValues(total));
        }

        values[key] = { monthly, weekly };
    }

    return [{ year: new Date().getFullYear(), values }];
}

/**
 * Builds the Dealer Setup Progress Overview values from the API response.
 *
 * @param stats - Monthly entries returned by `GET /api/dealers/setup-progress-stats`.
 * @returns The values the line chart plots.
 */
export function buildSetupProgressYears(
    stats: ApiDealerSetupProgressStat[],
): DealerAnalyticsYear[] {
    return toAnalyticsYears<ApiDealerSetupProgressCounts>(stats, SETUP_PROGRESS_SERIES);
}

/**
 * Builds the Risk Status Overview values from the API response.
 *
 * @param stats - Monthly entries returned by `GET /api/dealers/risk-stats`.
 * @returns The values the bar chart plots.
 */
export function buildRiskStatusYears(stats: ApiDealerRiskStat[]): DealerAnalyticsYear[] {
    return toAnalyticsYears<ApiDealerRiskCounts>(stats, RISK_STATUS_SERIES);
}
