/** Core Imports */
import { ApiScreensStats } from '@core';

/** Shared Imports */
import { SVG_ICONS } from '@shared/constants';
import { StatsData } from '@shared/interfaces';
import { createStatItem, createTrendStat } from '@shared/utils';

/** Local Imports */
import { SCREENS_TREND_COLOR_CLASS } from '../constants/screens-stats.constants';

/** Placeholder for counts the stats endpoint does not return yet. */
const PENDING_VALUE: string = '—';

/**
 * Maps GET /api/screens/stats into the Screens stats cards; Active / Inactive stay `—` until the API returns them.
 * @param stats - The raw stats response
 * @returns The cards bound to `<app-stats-card>`
 */
export function mapScreensStatsToUi(stats: ApiScreensStats): StatsData[] {
    const { totalScreens } = stats;

    return [
        createStatItem({
            title: 'Total screens',
            description: 'All screens ever created',
            iconKey: SVG_ICONS.tv,
            iconColor: '#E73535',
            bgColor: 'rgba(231, 53, 53, 0.12)',
            total: totalScreens.overall,
            stats: [
                { label: 'Active', value: PENDING_VALUE, colorClass: 'text-success-main' },
                { label: 'Inactive', value: PENDING_VALUE, colorClass: 'text-danger-main' },
            ],
        }),
        createStatItem({
            title: 'New this week',
            description: 'Screen(s)',
            iconKey: SVG_ICONS.tv,
            showIcon: false,
            total: totalScreens.thisWeek,
            stats: [
                createTrendStat(
                    'This Week',
                    formatChangePercent(totalScreens.thisWeekChangePercent),
                    totalScreens.thisWeekTrend,
                    SCREENS_TREND_COLOR_CLASS,
                ),
            ],
        }),
        createStatItem({
            title: 'Last week',
            description: 'Screen(s)',
            iconKey: SVG_ICONS.tv,
            showIcon: false,
            total: totalScreens.lastWeek,
            stats: [
                createTrendStat(
                    'Last Week',
                    formatChangePercent(totalScreens.lastWeekChangePercent),
                    totalScreens.lastWeekTrend,
                    SCREENS_TREND_COLOR_CLASS,
                ),
            ],
        }),
    ];
}

/**
 * Rounds a signed percent change to one decimal and drops the sign; the trend arrow carries it.
 * @param percent - The signed percent change, e.g. `-68.57142857142857`
 * @returns The absolute value as a string, e.g. `'68.6'`
 */
function formatChangePercent(percent: number): string {
    return String(Math.round(Math.abs(percent) * 10) / 10);
}
