/** Core Imports */
import { ApiScreensStats } from '@core';

/** Shared Imports */
import { TrendColorClass } from '@shared/interfaces';

/** Trend badge colors from the Figma KPI widget: main color text on a 12% tint of it. */
export const SCREENS_TREND_COLOR_CLASS: TrendColorClass = {
    up: 'text-success-main bg-success-main/[0.12]',
    down: 'text-danger-550 bg-danger-550/[0.12]',
};

/** Zeroed stats used when GET /api/screens/stats fails, so the cards still render. */
export const EMPTY_SCREENS_STATS: ApiScreensStats = {
    totalScreens: {
        thisWeek: 0,
        lastWeek: 0,
        twoWeeksAgo: 0,
        overall: 0,
        thisWeekChangePercent: 0,
        thisWeekTrend: 'up',
        lastWeekChangePercent: 0,
        lastWeekTrend: 'up',
    },
};
