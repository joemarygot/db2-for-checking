/** Core Imports */
import { ApiDealerAdvertiserPlays } from '@core/services/dashboard/dealer-dashboard.interfaces';

/** Local Imports */
import { OVERVIEW_AD_BAR_COUNT } from '../constants/dealer-overview.constants';
import {
    DealerAdChart,
    DealerAdPeriod,
    DealerDateRange,
} from '../interfaces/dealer-overview.interfaces';

/** Axis step multipliers, per power of ten. */
const STEPS: number[] = [0.1, 0.2, 0.25, 0.5, 1, 2, 2.5, 5, 10];

/** Number of intervals on the plays axis. */
const INTERVALS = 4;

/**
 * Formats the change between two play counts as a signed whole percentage.
 *
 * @param current - Plays now.
 * @param previous - Plays before.
 * @returns For example `+4%`, `−9%` or `0%`.
 */
export function formatPlayChange(current: number, previous: number): string {
    const percent = previous ? Math.round(((current - previous) / previous) * 100) : 0;
    if (percent === 0) return '0%';
    return `${percent > 0 ? '+' : '−'}${Math.abs(percent)}%`;
}

/**
 * Returns the first and last day of a preset period.
 *
 * @param period - Preset period.
 * @param today - Today.
 * @returns The range; `custom` falls back to the last seven days.
 */
export function periodRange(period: DealerAdPeriod, today: Date): DealerDateRange {
    const day = (offset: number): Date =>
        new Date(today.getFullYear(), today.getMonth(), today.getDate() + offset);

    switch (period) {
        case 'last-week':
            return { start: day(-13), end: day(-7) };
        case 'month':
            return { start: new Date(today.getFullYear(), today.getMonth(), 1), end: day(0) };
        case 'last-30':
            return { start: day(-29), end: day(0) };
        default:
            return { start: day(-6), end: day(0) };
    }
}

/**
 * Formats seconds of play time as hours and minutes.
 *
 * @param seconds - Play time in seconds.
 * @returns For example `820h 22m`.
 */
export function formatPlayTime(seconds: number): string {
    const hours = Math.floor(seconds / 3600);
    const minutes = Math.floor((seconds % 3600) / 60);
    return `${hours.toLocaleString('en-US')}h ${minutes}m`;
}

/**
 * Builds the bars of the Ad plays chart.
 *
 * @param rows - Plays per advertiser.
 * @param isDrops - Show the biggest falls instead of the most plays.
 * @param comparison - What the period is compared with, e.g. `vs last week`.
 * @returns The chart.
 */
export function buildAdChart(
    rows: ApiDealerAdvertiserPlays[],
    isDrops: boolean,
    comparison: string,
): DealerAdChart {
    const ratio = (row: ApiDealerAdvertiserPlays): number =>
        row.previousPlays ? (row.plays - row.previousPlays) / row.previousPlays : 0;
    const ordered = isDrops
        ? rows.filter((row) => ratio(row) < 0).sort((a, b) => ratio(a) - ratio(b))
        : [...rows].sort((a, b) => b.plays - a.plays);
    const shown = ordered.slice(0, OVERVIEW_AD_BAR_COUNT);
    const largest = Math.max(1, ...shown.map((row) => row.plays));
    const magnitude = Math.pow(10, Math.floor(Math.log10(largest)));
    const step =
        STEPS.map((multiplier) => multiplier * magnitude).find(
            (value) => value * INTERVALS >= largest,
        ) ?? magnitude * 10;
    const short = (value: number): string => (value >= 1000 ? `${value / 1000}K` : String(value));
    const rest = isDrops ? [] : ordered.slice(OVERVIEW_AD_BAR_COUNT);
    const restPlays = rest.reduce((sum, row) => sum + row.plays, 0);
    const restPrevious = rest.reduce((sum, row) => sum + row.previousPlays, 0);
    const bigFalls = ordered.filter((row) => ratio(row) < -0.05).length;

    return {
        bars: shown.map((row) => ({
            id: row.advertiserId,
            name: row.businessName,
            width: `${Math.max(1, (row.plays / (step * INTERVALS)) * 100).toFixed(1)}%`,
            value: row.plays.toLocaleString('en-US'),
            change: formatPlayChange(row.plays, row.previousPlays),
            isDown: row.plays < row.previousPlays,
            tooltip: `${row.businessName} · ${row.plays.toLocaleString('en-US')} plays, ${row.previousPlays.toLocaleString('en-US')} before`,
        })),
        ticks: Array.from({ length: INTERVALS + 1 }, (_, index) => ({
            offset: `${(index / INTERVALS) * 100}%`,
            label: short(index * step),
        })),
        footnote: isDrops
            ? `Top ${shown.length} biggest drops ${comparison}. ${ordered.length} of ${rows.length} advertisers dropped; ${bigFalls} by more than 5%.`
            : `Top ${shown.length} of ${rows.length} advertisers by plays`,
        summary: isDrops
            ? `Showing the ${shown.length} biggest drops`
            : `+${rest.length} other advertisers: ${restPlays.toLocaleString('en-US')} plays`,
        summaryChange: rest.length ? formatPlayChange(restPlays, restPrevious) : '',
        isSummaryDown: restPlays < restPrevious,
    };
}
