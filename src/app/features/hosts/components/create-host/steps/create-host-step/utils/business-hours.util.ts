import { BusinessDayHours, HourPeriod } from '@core';

/**
 * Converts an `HH:mm` string to minutes-since-midnight for interval maths.
 *
 * @param value - A 24-hour `HH:mm` string.
 * @returns Minutes since midnight, or `NaN` when the string is malformed.
 */
function toMinutes(value: string): number {
    const match = /^(\d{2}):(\d{2})$/.exec(String(value ?? ''));
    if (!match) return Number.NaN;
    return Number(match[1]) * 60 + Number(match[2]);
}

/**
 * Validates a single day's open windows.
 *
 * @remarks
 * Rules: every period must have `close > open`, and periods must not overlap once
 * sorted by start time. Disabled days and `is24Hours` days are always valid.
 *
 * @param day - The day to validate.
 * @returns A human-readable error message, or `null` when the day is valid.
 */
export function validateDayHours(day: BusinessDayHours): string | null {
    if (!day.enabled || day.is24Hours) return null;

    if (!day.periods.length) {
        return `${day.day}: add at least one time period`;
    }

    const intervals = day.periods
        .map((period: HourPeriod) => ({
            open: toMinutes(period.open),
            close: toMinutes(period.close),
        }))
        .sort((a, b) => a.open - b.open);

    for (const { open, close } of intervals) {
        if (Number.isNaN(open) || Number.isNaN(close)) {
            return `${day.day}: enter valid open and close times`;
        }
        if (close <= open) {
            return `${day.day}: close time must be after open time`;
        }
    }

    for (let i = 1; i < intervals.length; i++) {
        if (intervals[i].open < intervals[i - 1].close) {
            return `${day.day}: time periods cannot overlap`;
        }
    }

    return null;
}

/**
 * Validates the full seven-day business-hours configuration.
 *
 * @param days - The per-day hours to validate.
 * @returns An array of error messages (empty when every day is valid).
 */
export function validateBusinessHours(days: BusinessDayHours[]): string[] {
    return days.map(validateDayHours).filter((message): message is string => message !== null);
}
