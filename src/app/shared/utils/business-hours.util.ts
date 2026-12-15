import {
    BusinessHourClock,
    BusinessHourDay,
    BusinessHourPeriod,
    BusinessHoursScheduleRow,
} from '@core/services/licenses/licenses.interfaces';
import { canonicalTimezone } from './format-date.util';

/** Rendered when a host has no usable business-hours payload. */
const EMPTY_PLACEHOLDER: string = '—';

/** Label used when a day's windows span the whole day. */
const OPEN_ALL_DAY_LABEL: string = 'Open 24 hours';

/** Label used when a day is switched off or carries no windows. */
const CLOSED_LABEL: string = 'Closed';

/** Short day keys of the API's keyed `businessHours` map, paired with their full names. */
const DAY_KEYS: [string, string][] = [
    ['sun', 'Sunday'],
    ['mon', 'Monday'],
    ['tue', 'Tuesday'],
    ['wed', 'Wednesday'],
    ['thu', 'Thursday'],
    ['fri', 'Friday'],
    ['sat', 'Saturday'],
];

/**
 * Narrows an unknown `businessHours` payload into the weekly array.
 *
 * @remarks The field arrives either already parsed or as the JSON string the backend stores it
 * as, so both shapes are accepted. Two layouts exist: the weekly array, and the day-keyed map
 * hosts are saved with (`{"mon":{"open":"08:00","close":"17:00"}}`), which is converted. Anything
 * else — `null`, a malformed string, an empty map — resolves to an empty week rather than throwing.
 *
 * @param value - The raw `businessHours` value off the license or host location.
 * @returns The weekly business hours, or an empty array when the payload is unusable.
 */
export function parseBusinessHours(value: unknown): BusinessHourDay[] {
    let parsed: unknown = value;

    if (typeof value === 'string') {
        if (!value.trim()) return [];
        try {
            parsed = JSON.parse(value);
        } catch {
            return [];
        }
    }

    if (Array.isArray(parsed)) return parsed as BusinessHourDay[];
    if (parsed && typeof parsed === 'object') {
        return fromDayKeyedHours(parsed as Record<string, unknown>);
    }

    return [];
}

/**
 * Converts the day-keyed hours map into the weekly array; missing days come back closed.
 *
 * @param hours - The map keyed by short day name.
 * @returns All seven days, Sunday first, or an empty array when no day is set.
 */
function fromDayKeyedHours(hours: Record<string, unknown>): BusinessHourDay[] {
    if (!DAY_KEYS.some(([key]) => hours[key])) return [];

    return DAY_KEYS.map(([key, day], index) => {
        const entry = hours[key] as { open?: unknown; close?: unknown } | undefined;
        const opening = typeof entry?.open === 'string' ? toClock(entry.open) : null;
        const closing = typeof entry?.close === 'string' ? toClock(entry.close) : null;
        const periods: BusinessHourPeriod[] =
            opening && closing
                ? [
                      {
                          id: `${key}-0`,
                          open: formatClock(opening),
                          close: formatClock(closing),
                          day_id: index,
                          openingHourData: opening,
                          closingHourData: closing,
                      },
                  ]
                : [];

        return { id: index, day, label: day.slice(0, 3), status: periods.length > 0, periods };
    });
}

/**
 * Parses an `HH:mm` string into clock parts.
 *
 * @param value - The 24-hour time, e.g. `"19:00"`.
 * @returns The clock parts, or null when the string is not a valid time.
 */
function toClock(value: string): BusinessHourClock | null {
    const match = /^(\d{1,2}):(\d{2})/.exec(value.trim());
    if (!match) return null;

    const hour = Number(match[1]);
    const minute = Number(match[2]);
    if (hour > 23 || minute > 59) return null;

    return { hour, minute, second: 0 };
}

/**
 * Formats clock parts as a 12-hour label.
 *
 * @param clock - The clock parts.
 * @returns The label, e.g. `"07:00 PM"`.
 */
function formatClock(clock: BusinessHourClock): string {
    const hour12 = clock.hour % 12 || 12;
    const period = clock.hour < 12 ? 'AM' : 'PM';

    return `${String(hour12).padStart(2, '0')}:${String(clock.minute).padStart(2, '0')} ${period}`;
}

/**
 * Detects whether a day's windows cover the full 24 hours.
 *
 * @remarks Reads the numeric clock objects where present — a single window opening at midnight
 * and closing at either `23:59` or midnight is a full day. Falls back to matching the display
 * strings for payloads that omit the clock objects.
 *
 * @param periods - The day's open windows.
 * @returns `true` when the day should render as "Open 24 hours".
 */
function isOpenAllDay(periods: BusinessHourPeriod[]): boolean {
    if (periods.length !== 1) return false;

    const [period] = periods;
    const opening = period?.openingHourData;
    const closing = period?.closingHourData;

    if (opening && closing) {
        const opensAtMidnight = opening.hour === 0 && opening.minute === 0;
        const closesAtDayEnd =
            (closing.hour === 23 && closing.minute === 59) ||
            (closing.hour === 0 && closing.minute === 0);
        return opensAtMidnight && closesAtDayEnd;
    }

    const open = period?.open?.toUpperCase();
    const close = period?.close?.toUpperCase();
    return open === '12:00 AM' && (close === '11:59 PM' || close === '12:00 AM');
}

/**
 * Formats one day's hours as a display string.
 *
 * @param day - The day to format.
 * @returns `"Open 24 hours"`, `"Closed"`, or the day's windows joined with a comma
 * (e.g. `"10:00 AM - 07:00 PM"`).
 */
export function formatBusinessDayHours(day: BusinessHourDay): string {
    const periods = day.periods ?? [];
    if (!day.status || !periods.length) return CLOSED_LABEL;
    if (isOpenAllDay(periods)) return OPEN_ALL_DAY_LABEL;

    return periods.map((period) => `${period.open} - ${period.close}`).join(', ');
}

/**
 * Maps the weekly payload into day/hours pairs for list rendering.
 *
 * @param days - The weekly business hours.
 * @returns One entry per day, in the order the payload lists them.
 */
export function formatBusinessHoursWeek(days: BusinessHourDay[]): { day: string; hours: string }[] {
    return days.map((day) => ({ day: day.day, hours: formatBusinessDayHours(day) }));
}

/**
 * @public
 * @description Sorts Sunday first, since array payloads may list days in any order.
 * @param days - The weekly business hours
 * @param timezone - Host's zone, so today is picked in the host's local time
 * @returns One row per day, or an empty array when the week is empty
 */
export function buildBusinessHoursSchedule(
    days: BusinessHourDay[],
    timezone?: string | null,
): BusinessHoursScheduleRow[] {
    const today = findBusinessHoursToday(days, timezone);
    const dayOrder = (day: BusinessHourDay): number =>
        DAY_KEYS.findIndex(([, name]) => name.toLowerCase() === day.day?.toLowerCase());

    return [...days]
        .sort((a, b) => dayOrder(a) - dayOrder(b))
        .map((day) => ({
            day: day.day?.slice(0, 3) ?? EMPTY_PLACEHOLDER,
            hours: formatBusinessDayHours(day),
            isToday: day === today,
        }));
}

/**
 * Resolves the weekday name for the current instant.
 *
 * @param timezone - Zone to read the current day in; falls back to the browser's zone when
 * omitted or unresolvable.
 * @returns The full weekday name (e.g. `"Monday"`).
 */
function currentWeekday(timezone?: string | null): string {
    const options: Intl.DateTimeFormatOptions = { weekday: 'long' };
    if (timezone) options.timeZone = canonicalTimezone(timezone);

    return new Date().toLocaleDateString('en-US', options);
}

/**
 * Builds the single-line summary of today's hours.
 *
 * @param days - The weekly business hours.
 * @param timezone - Zone the host sits in, so the day is picked in the host's local time rather
 * than the viewer's.
 * @returns A label such as `"Monday: Open 24 hours"`, or the empty placeholder when the week
 * carries no entry for today.
 */
export function formatTodayBusinessHours(
    days: BusinessHourDay[],
    timezone?: string | null,
): string {
    const today = findBusinessHoursToday(days, timezone);
    if (!today) return EMPTY_PLACEHOLDER;

    return `${today.day}: ${formatBusinessDayHours(today)}`;
}

/**
 * Picks the weekly entry for the current day.
 *
 * @param days - The weekly business hours.
 * @param timezone - Zone the host sits in, so the day is picked in the host's local time rather
 * than the viewer's.
 * @returns Today's entry, or `null` when the week is empty or carries no entry for today.
 */
export function findBusinessHoursToday(
    days: BusinessHourDay[],
    timezone?: string | null,
): BusinessHourDay | null {
    if (!days.length) return null;

    const weekday = currentWeekday(timezone);
    return days.find((day) => day.day?.toLowerCase() === weekday.toLowerCase()) ?? null;
}
