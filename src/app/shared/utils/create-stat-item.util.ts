import { STAT_COLOR_CLASS } from '@shared/constants';
import { Stats, StatsData, TrendColorClass } from '@shared/interfaces';
import { getWeekRangeLabel } from './date-range.util';

/** Tailwind classes used for the muted week-range caption under a trend row. */
const WEEK_RANGE_COLOR_CLASS = 'text-slate-400 font-medium';

/**
 * Configuration object for building a single stats card via {@link createStatItem}.
 */
export interface StatItemConfig {
    /** Card heading. */
    title: string;
    /** Supporting caption shown under the title. */
    description: string;
    /** Key into the SVG icon sprite used for the card icon. */
    iconKey: string;
    /** Primary metric shown large on the card; coerced to a string. */
    total: string | number;
    /** Optional custom icon foreground color. */
    iconColor?: string;
    /** Optional custom icon background color. */
    bgColor?: string;
    /** Optional sub-stats (active/inactive rows, trend chips, etc.). */
    stats?: Stats[];

    /** Controls the visibility of the icon (left main icon) */
    showIcon?: boolean;
}

/**
 * A period-over-period change expressed as an absolute percentage plus a direction.
 */
export interface TrendResult {
    /** Absolute percentage change, rounded to one decimal place. */
    value: number;
    /** Whether the current period rose or fell against the previous one. */
    direction: 'up' | 'down';
}

/**
 * Configuration for {@link buildWeekTrendStats}.
 */
export interface WeekTrendStatsConfig {
    /** Row label for the trend chip, e.g. `'This Week'`. */
    label: string;
    /** The week being reported on. */
    current: number;
    /** The week compared against. */
    previous: number;
    /**
     * Which week the caption should show. `0` is the current week, `1` last week.
     * Defaults to `0`.
     */
    weeksAgo?: number;
    /** Source date used to anchor the week calculation. Defaults to today. */
    from?: Date;
}

/**
 * Assembles a {@link StatsData} object for the shared `<app-stats-card>`.
 * Extracted from the media-library page so any feature can build cards consistently.
 *
 * @param config - Card configuration.
 * @returns A StatsData object ready to bind to the stats card.
 */
export function createStatItem(config: StatItemConfig): StatsData {
    const { title, description, iconKey, total, iconColor, bgColor, stats = [], showIcon } = config;

    const item: StatsData = {
        title,
        description,
        iconKey,
        total: total.toString(),
        stats,
    };

    if (iconColor && bgColor) item.customColor = { iconColor, bgColor };

    if (showIcon !== undefined) item.showIcon = showIcon;

    return item;
}

/**
 * Builds a trend sub-stat (directional arrow + colored chip) for a stats card.
 *
 * @param label - Row label (e.g. `'This Week'`).
 * @param value - Display value (e.g. `'8.3'`); the card renders it as a percentage.
 * @param direction - Trend direction driving the arrow and color.
 * @param colorClasses - Badge color classes per direction. Defaults to {@link STAT_COLOR_CLASS}.
 * @returns A {@link Stats} entry with `variant: 'trend'`.
 */
export function createTrendStat(
    label: string,
    value: string,
    direction: 'up' | 'down',
    colorClasses: TrendColorClass = STAT_COLOR_CLASS,
): Stats {
    return {
        label,
        value,
        variant: 'trend',
        trend: {
            value: direction,
            colorClass: colorClasses[direction],
        },
    };
}

/**
 * Builds the week-over-week trend sub-stats (Last Week / This Week) for a content stat.
 *
 * @param stat - The content stat breakdown with weekly counts; `null` while loading returns no rows.
 * @param asPercentChange - Show each week's change from the week before instead of its count.
 * @returns The trend sub-stats consumed by {@link createStatItem}.
 */
export function buildWeeklyTrendStats(
    stat: {
        thisWeek: number;
        lastWeek: number;
        twoWeeksAgo: number;
    } | null,
    asPercentChange: boolean = false,
): Stats[] {
    if (!stat) return [];

    if (asPercentChange) {
        const lastWeek = computeTrend(stat.lastWeek, stat.twoWeeksAgo);
        const thisWeek = computeTrend(stat.thisWeek, stat.lastWeek);
        return [
            createTrendStat('Last Week', String(lastWeek.value), lastWeek.direction),
            createTrendStat('This Week', String(thisWeek.value), thisWeek.direction),
        ];
    }

    const thisWeekTrend = getTrendDirection(stat.thisWeek, stat.lastWeek);
    const lastWeekTrend = getTrendDirection(stat.lastWeek, stat.twoWeeksAgo);

    return [
        createTrendStat('Last Week', stat.lastWeek.toString(), lastWeekTrend),
        createTrendStat('This Week', stat.thisWeek.toString(), thisWeekTrend),
    ];
}

/**
 * Returns the correct trend value "up" or "down" based on the thisWeek and lastWeek value
 *
 * @param thisWeek - The number of items this week.
 * @param lastWeek - The number of items last week.
 * @returns "up" if this week is greater than last week, "down" otherwise.
 */
export function getTrendDirection(thisWeek: number, lastWeek: number): 'up' | 'down' {
    return thisWeek >= lastWeek ? 'up' : 'down';
}

/**
 * Computes a period-over-period trend percentage, pairing it with the direction from
 * {@link getTrendDirection}. Falls back to `0` when the previous period has no value
 * to divide by.
 *
 * @param current - The current period value.
 * @param previous - The prior period value used as the comparison base.
 * @returns The absolute percentage change and its direction.
 */
export function computeTrend(current: number, previous: number): TrendResult {
    const direction = getTrendDirection(current, previous);

    if (!previous) return { value: 0, direction };

    const diff = ((current - previous) / previous) * 100;

    return {
        value: Math.round(Math.abs(diff) * 10) / 10,
        direction,
    };
}

/**
 * Builds the two sub-stats of a weekly comparison card: the trend chip
 * (percentage + direction) and the muted `Aug 2 - Aug 8` week-range caption.
 *
 * Separate from {@link buildWeeklyTrendStats} because the two build different cards.
 * That one puts both weeks in a single card as raw counts with no date caption;
 * this one is for one week per card, showing the percentage change against the prior
 * week plus the range that week covers.
 */
export function buildWeekTrendStats(config: WeekTrendStatsConfig): Stats[] {
    const { label, current, previous, weeksAgo = 0, from } = config;
    const trend = computeTrend(current, previous);

    return [
        createTrendStat(label, String(trend.value), trend.direction),
        {
            label: '',
            value: getWeekRangeLabel(weeksAgo, from),
            colorClass: WEEK_RANGE_COLOR_CLASS,
        },
    ];
}
