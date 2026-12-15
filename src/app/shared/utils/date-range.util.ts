/**
 * Represents an inclusive calendar week range.
 */
export interface WeekRange {
    start: Date;
    end: Date;
}

/**
 * Returns a Sunday–Saturday week range, optionally shifted back a number of weeks from
 * the week containing the given date.
 *
 * @param weeksAgo - How many weeks to shift back. `0` is the week containing `from`, `1` the week before it.
 * @param from - The source date used to anchor the calculation. Defaults to today.
 * @returns The inclusive week range.
 */
export function getWeekRange(weeksAgo: number = 0, from: Date = new Date()): WeekRange {
    const start = new Date(from);
    start.setDate(start.getDate() - start.getDay() - weeksAgo * 7);
    start.setHours(0, 0, 0, 0);

    const end = new Date(start);
    end.setDate(start.getDate() + 6);
    end.setHours(23, 59, 59, 999);

    return { start, end };
}

/**
 * Formats a week range as a short display label, e.g. `'Aug 2 - Aug 8'`.
 *
 * @param range - The week range to format.
 * @returns The formatted `start - end` label.
 */
export function formatWeekRangeLabel(range: WeekRange): string {
    const fmt = (date: Date) =>
        date.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });

    return `${fmt(range.start)} - ${fmt(range.end)}`;
}

/**
 * Formats the label of a week offset from the week containing the given date.
 *
 * @param weeksAgo - How many weeks to shift back. `0` is the week containing `from`, `1` the week before it.
 * @param from - The source date used to anchor the calculation. Defaults to today.
 * @returns The formatted `start - end` label, e.g. `'Aug 2 - Aug 8'`.
 */
export function getWeekRangeLabel(weeksAgo: number = 0, from: Date = new Date()): string {
    return formatWeekRangeLabel(getWeekRange(weeksAgo, from));
}

/**
 * Returns true when the supplied date falls within the current Sunday–Saturday week.
 *
 * @param date - The date string or Date instance to test.
 * @returns True when the value is within the current week.
 */
export function isWithinCurrentWeek(date: string | Date): boolean {
    const { start, end } = getWeekRange();
    const target = new Date(date);

    return target >= start && target <= end;
}
