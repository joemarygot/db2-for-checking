/**
 * Parses an API timestamp into a Date.
 *
 * @param value - ISO timestamp, possibly nullish.
 * @returns The date, or null when missing or unparsable.
 */
export function toValidDate(value: string | null | undefined): Date | null {
    if (!value) return null;

    const date = new Date(value);
    return Number.isNaN(date.getTime()) ? null : date;
}

/**
 * Formats a Date object into a `YYYY-MM-DD` string suitable for API query parameters.
 * Uses local time to avoid UTC offset issues where dates near midnight could
 * shift to the previous or next day when converted to UTC.
 *
 * @param date - The Date object to format
 * @returns A string in `YYYY-MM-DD` format (e.g. `"2025-03-20"`)
 *
 * @example
 * formatDateOnly(new Date('2025-03-20')) // "2025-03-20"
 */
export function formatDateOnly(date: Date): string {
    const y = date.getFullYear();
    const m = String(date.getMonth() + 1).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
}

/**
 * Formats a Date object into a `MM-DD-YYYY` string safe to use in a file name.
 * Uses local time, so the name carries the date the admin sees on their own calendar.
 *
 * @param date - The Date object to format, defaults to now
 * @returns A string in `MM-DD-YYYY` format (e.g. `"10-29-2026"`)
 *
 * @example
 * formatFileNameDate(new Date(2026, 9, 29)) // "10-29-2026"
 */
export function formatFileNameDate(date: Date = new Date()): string {
    const m = String(date.getMonth() + 1).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');
    return `${m}-${day}-${date.getFullYear()}`;
}

/**
 * Formats a Date object into a human-readable `MM/DD/YY` string for display purposes.
 * Uses the `en-US` locale to ensure consistent formatting regardless of the user's
 * browser locale settings.
 *
 * @param date - The Date object to format
 * @returns A string in `MM/DD/YY` format (e.g. `"03/20/25"`)
 *
 * @example
 * formatDateDisplay(new Date('2025-03-20')) // "03/20/25"
 *
 * @remarks
 * This is intended for display only — do not use this format for API calls or
 * date comparisons. Use `formatDateOnly` instead for API query parameters.
 */
export function formatDateDisplay(date: Date): string {
    return date.toLocaleDateString('en-US', {
        month: '2-digit',
        day: '2-digit',
        year: '2-digit',
    });
}

/**
 * Calculates the start of the week for a given date (Monday).
 *
 * @param date - Source date to calculate from.
 * @returns A new Date object set to Monday 00:00:00 of the same week.
 */
export function startOfWeek(date: Date): Date {
    const clone = new Date(date);
    const day = clone.getDay();
    const diff = (day + 6) % 7;
    clone.setHours(0, 0, 0, 0);
    clone.setDate(clone.getDate() - diff);
    return clone;
}

/**
 * Sets the time of a date to the very start of the day (00:00:00.000).
 *
 * @param date - Source date to modify.
 * @returns A new Date object set to the start of the same day.
 */
export function startOfDay(date: Date): Date {
    const clone = new Date(date);
    clone.setHours(0, 0, 0, 0);
    return clone;
}

/**
 * Sets the time of a date to the very end of the day (23:59:59.999).
 *
 * @param date - Source date to modify.
 * @returns A new Date object set to the end of the same day.
 */
export function endOfDay(date: Date): Date {
    const clone = new Date(date);
    clone.setHours(23, 59, 59, 999);
    return clone;
}

/**
 * Adds or subtracts a specified number of days from a date.
 *
 * @param date - Source date.
 * @param days - Number of days to add (can be negative).
 * @returns A new Date object with the adjusted date.
 */
export function addDays(date: Date, days: number): Date {
    const clone = new Date(date);
    clone.setDate(clone.getDate() + days);
    return clone;
}

/**
 * Builds a UTC ISO date string from discrete date parts.
 *
 * @param year - Four-digit year.
 * @param monthIndex - 0-based month index.
 * @param day - Day of the month.
 * @param hours - UTC hours.
 * @param minutes - UTC minutes.
 * @param seconds - UTC seconds.
 * @param milliseconds - UTC milliseconds.
 * @returns ISO-formatted UTC date string.
 */
export function toUtcIso(
    year: number,
    monthIndex: number,
    day: number,
    hours = 0,
    minutes = 0,
    seconds = 0,
    milliseconds = 0,
): string {
    return new Date(
        Date.UTC(year, monthIndex, day, hours, minutes, seconds, milliseconds),
    ).toISOString();
}

/**
 * Formats a given year and month index into a short UTC month string (e.g., "Jan").
 *
 * @param year - The year.
 * @param monthIndex - 0-based month index.
 * @returns Formatted month string in UTC.
 */
export function formatUtcMonth(year: number, monthIndex: number): string {
    return new Date(Date.UTC(year, monthIndex, 1)).toLocaleString('en-US', {
        month: 'short',
        timeZone: 'UTC',
    });
}

/**
 * Formats an ISO date string into a long human-readable date.
 * (e.g., "October 14, 2025")
 *
 * @param date - ISO date string or Date object
 * @param timezone - Zone to render the date in; falls back to the viewer's zone when omitted.
 * @returns A formatted date string with full month name.
 */
export function formatDateLong(date: string | Date, timezone?: string | null): string {
    const options: Intl.DateTimeFormatOptions = {
        month: 'long',
        day: 'numeric',
        year: 'numeric',
    };
    if (timezone) options.timeZone = canonicalTimezone(timezone);

    return new Date(date).toLocaleDateString('en-US', options);
}

/**
 * Formats an ISO date string or Date object into a 12-hour time-only string.
 * (e.g., "09:45 AM")
 *
 * @remarks
 * Unlike {@link formatDateTime} and {@link formatDateTimeWithSeconds}, this drops the date
 * entirely — use it wherever only the time of day is meaningful, e.g. a "Time Posted" label
 * next to a date already shown elsewhere.
 *
 * @param date - ISO date string or Date object. Returns `'--'` when nullish or unparsable.
 * @returns A formatted time string (e.g. `"09:45 AM"`), or `'--'` when the date is unusable.
 */
export function formatTimeOnly(date: string | Date | null | undefined): string {
    if (!date) return '--';

    const value = new Date(date);
    if (Number.isNaN(value.getTime())) return '--';

    return value.toLocaleTimeString('en-US', {
        hour: '2-digit',
        minute: '2-digit',
        hour12: true,
    });
}

/**
 * Formats an ISO date string into a human-readable activity description date.
 * (e.g., "Mar 20, 2025, 14:00")
 *
 * @param createdAt - The ISO creation date.
 * @returns A formatted description string.
 */
export function formatDateTime(createdAt: string): string {
    return new Date(createdAt).toLocaleString('en-US', {
        month: 'short',
        day: 'numeric',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
        hour12: false,
    });
}

/**
 * Formats a date as a 12-hour table timestamp without seconds (e.g., "Sep 04, 2025 9:10 PM").
 *
 * @description Joins date and time itself, since `en-US` adds a comma after the year.
 * @param date - ISO date string or Date object.
 * @returns The formatted timestamp, or `'—'` when nullish or unparsable.
 */
export function formatDateTimeShort(date: string | Date | null | undefined): string {
    if (!date) return '—';

    const value = new Date(date);
    if (Number.isNaN(value.getTime())) return '—';

    const time = value.toLocaleTimeString('en-US', {
        hour: 'numeric',
        minute: '2-digit',
        hour12: true,
    });
    return `${formatDateMedium(value)} ${time}`;
}

/**
 * Formats a date as short month, zero-padded day and year (e.g., "Sep 04, 2025").
 *
 * @param date - ISO date string or Date object.
 * @returns The formatted date, or `'—'` when nullish or unparsable.
 */
export function formatDateMedium(date: string | Date | null | undefined): string {
    if (!date) return '—';

    const value = new Date(date);
    if (Number.isNaN(value.getTime())) return '—';

    return value.toLocaleDateString('en-US', {
        month: 'short',
        day: '2-digit',
        year: 'numeric',
    });
}

/**
 * Formats an ISO date string into a 12-hour timestamp down to the second.
 * (e.g., "Sep 25, 2025, 03:08:55 AM")
 *
 * @remarks
 * Differs from {@link formatDateTime} in carrying seconds and using AM/PM — meant for
 * device clock readouts, where the exact second is the point.
 *
 * @param date - ISO date string or Date object.
 * @returns A formatted timestamp string.
 */
export function formatDateTimeWithSeconds(date: string | Date): string {
    return new Date(date).toLocaleString('en-US', {
        month: 'short',
        day: 'numeric',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
        hour12: true,
    });
}

/**
 * Formats a date as a full timestamp with weekday, 24-hour time, and the short timezone name.
 * (e.g., "Mon, Nov 4, 2024 00:02:26 PST")
 *
 * @remarks
 * Assembled from `formatToParts` rather than a single `toLocaleString` so the comma `en-US`
 * inserts before the time is left out. The zone is the short name `Intl` offers for the
 * viewer's locale, so it reads `PST` where one exists and `GMT+8` where it doesn't.
 *
 * @param date - ISO date string or Date object.
 * @param timeZone - IANA zone to render in; defaults to the viewer's.
 * @returns The formatted timestamp, or `'—'` when the date is unusable.
 */
export function formatFullTimestamp(
    date: string | Date | null | undefined,
    timeZone?: string,
): string {
    if (!date) return '—';

    const value = new Date(date);
    if (Number.isNaN(value.getTime())) return '—';

    const base: Intl.DateTimeFormatOptions = {
        weekday: 'short',
        month: 'short',
        day: 'numeric',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
        hour12: false,
        ...(timeZone ? { timeZone: canonicalTimezone(timeZone) } : {}),
    };

    const parts = new Intl.DateTimeFormat('en-US', base).formatToParts(value);
    const part = (type: Intl.DateTimeFormatPartTypes): string =>
        parts.find((entry) => entry.type === type)?.value ?? '';

    const zone =
        new Intl.DateTimeFormat('en-US', { ...base, timeZoneName: 'short' })
            .formatToParts(value)
            .find((entry) => entry.type === 'timeZoneName')?.value ?? '';

    const day = `${part('weekday')}, ${part('month')} ${part('day')}, ${part('year')}`;
    const time = `${part('hour')}:${part('minute')}:${part('second')}`;

    return `${day} ${time} ${zone}`;
}

/**
 * Resolves a timezone string to the canonical IANA zone `Intl` recognizes, so a legacy or
 * loosely-formatted value (e.g. `US/Mountain`) still resolves to a zone `Intl.DateTimeFormat`
 * accepts.
 *
 * @param tz - Timezone string to resolve, IANA or otherwise.
 * @returns The canonical IANA zone name, or the original string unchanged if it cannot be
 * resolved.
 */
export function canonicalTimezone(tz: string): string {
    try {
        return new Intl.DateTimeFormat('en-US', { timeZone: tz }).resolvedOptions().timeZone;
    } catch (err) {
        console.error(`Invalid timezone: ${tz}`);
        return tz; // fallback to whatever was passed in
    }
}

/**
 * Formats the current moment as a timestamp down to the second, rendered in the given timezone.
 * (e.g., "Aug 12, 2026, 05:23:01 AM")
 *
 * @remarks
 * Reads `new Date()` at call time rather than taking a date parameter, so the caller is
 * responsible for re-invoking this on an interval if the display needs to keep advancing —
 * a single call only ever reflects the instant it ran.
 *
 * @param rawTimezone - Timezone to render in; resolved through {@link canonicalTimezone} first,
 * so both IANA and legacy zone strings are accepted.
 * @returns The formatted timestamp.
 */
export function formatTimezoneLabel(rawTimezone: string): string {
    const timezone = canonicalTimezone(rawTimezone);

    return new Date().toLocaleString('en-US', {
        timeZone: timezone,
        month: 'short',
        day: '2-digit',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
        hour12: true,
    });
}
