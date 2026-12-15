/** Third Party Imports */
import { TimeValue } from '@ntv360/component-pantry';

/** Core Imports */
import { BusinessHourClock, BusinessHourDay, BusinessHourPeriod } from '@core';

/** Local Imports */
import {
    CLOSE_ALL_DAY,
    DEFAULT_CLOSE_TIME,
    DEFAULT_OPEN_TIME,
    MINUTES_PER_DAY,
    OPEN_ALL_DAY,
    WEEK_DAYS,
} from '../constants';
import { BusinessHourRow, HourRange } from '../interface';

/**
 * @public
 * @description Builds the default range a newly opened day or an added range starts with.
 * @returns A fresh range.
 */
export function makeDefaultHourRange(): HourRange {
    return { open: DEFAULT_OPEN_TIME, close: DEFAULT_CLOSE_TIME };
}

/**
 * @public
 * @description Builds the seven Sunday-first Hours tab rows, a day with no saved periods coming back closed.
 * @param saved - The host's saved weekly hours.
 * @returns One editable row per weekday.
 */
export function makeBusinessHourRows(saved: BusinessHourDay[]): BusinessHourRow[] {
    return WEEK_DAYS.map(({ code, name }) => {
        const entry = saved.find((day) => day.day?.slice(0, 3).toUpperCase() === code);
        const ranges = (entry?.periods ?? [])
            .map(toHourRange)
            .filter((range): range is HourRange => range !== null);

        const isOpen = !!entry?.status && ranges.length > 0;

        if (!isOpen)
            return { day: code, name, isOpen, is24h: false, ranges: [makeDefaultHourRange()] };
        return { day: code, name, isOpen, is24h: isAllDayRange(ranges), ranges };
    });
}

/**
 * @public
 * @description Serializes the Hours tab rows into the Sunday-first weekly business hours JSON.
 * @param rows - The Hours tab rows.
 * @returns The JSON string for the `businessHours` update field.
 */
export function toBusinessHoursJson(rows: BusinessHourRow[]): string {
    const week: BusinessHourDay[] = WEEK_DAYS.map(({ code, name }, dayId) => {
        const row = rows.find((candidate) => candidate.day === code);
        const ranges = row?.is24h ? [{ open: OPEN_ALL_DAY, close: CLOSE_ALL_DAY }] : row?.ranges;
        const periods: BusinessHourPeriod[] = row?.isOpen
            ? (ranges ?? []).map((range, index) => toPeriod(range, code, dayId, index))
            : [];

        return {
            id: dayId,
            day: name,
            label: name.slice(0, 3),
            status: periods.length > 0,
            periods,
        };
    });

    return JSON.stringify(week);
}

/**
 * @public
 * @description Whether a range has a real span; a closing time earlier than the opening runs past midnight.
 * @param range - The range to check.
 * @returns True when the range can be saved.
 */
export function isValidHourRange(range: HourRange): boolean {
    return toMinutes(range.open) !== toMinutes(range.close);
}

/**
 * @public
 * @description Whether a range closes after midnight, i.e. its closing time is earlier than its opening.
 * @param range - The range to check.
 * @returns True for an overnight range.
 */
export function isOvernightRange(range: HourRange): boolean {
    return toMinutes(range.close) < toMinutes(range.open);
}

/**
 * @public
 * @description Finds the ranges of one day that overlap another, running overnight ranges past midnight.
 * @param ranges - The day's ranges.
 * @returns Indexes of every range that overlaps another.
 */
export function findOverlappingRanges(ranges: HourRange[]): Set<number> {
    const spans = ranges.map((range) => {
        const close = toMinutes(range.close);
        return {
            open: toMinutes(range.open),
            close: isOvernightRange(range) ? close + MINUTES_PER_DAY : close,
        };
    });
    const overlapping = new Set<number>();

    spans.forEach((span, index) => {
        spans.slice(index + 1).forEach((other, offset) => {
            if (span.open >= other.close || other.open >= span.close) return;
            overlapping.add(index);
            overlapping.add(index + offset + 1);
        });
    });
    return overlapping;
}

/**
 * @public
 * @description Formats a time as a 12-hour label, e.g. `9:00 AM`.
 * @param time - The time to format.
 * @returns The display label.
 */
export function formatTime12h(time: TimeValue): string {
    const period: string = time.hours < 12 ? 'AM' : 'PM';
    const hours: number = time.hours % 12 || 12;
    return `${hours}:${String(time.minutes).padStart(2, '0')} ${period}`;
}

/**
 * @public
 * @description Converts a time to minutes since midnight, for ordering checks.
 * @param time - The time to convert.
 * @returns Minutes since midnight.
 */
export function toMinutes(time: TimeValue): number {
    return time.hours * 60 + time.minutes;
}

/**
 * @public
 * @description Keeps an update field only when it differs from the host's current value.
 * @param formValue - Value the form holds
 * @param savedValue - Value the host was loaded with
 * @returns `next`, or `undefined` when unchanged so the key drops out of the request body
 */
export function valueIfChanged<T>(formValue: T, savedValue: T): T | undefined {
    return formValue === savedValue ? undefined : formValue;
}

/**
 * @public
 * @description Parses a coordinate field into the number the API takes.
 * @param value - The raw field text.
 * @returns The coordinate, or null when the field is blank or not a number.
 */
export function parseCoordinate(value: string): number | null {
    if (!value.trim()) return null;
    const coordinate = Number(value);
    return Number.isFinite(coordinate) ? coordinate : null;
}

/**
 * @private
 * @description Reads a saved period as a range, from its clock objects or else its `hh:mm AM` strings.
 * @param period - The saved period.
 * @returns The range, or null when neither form parses.
 */
function toHourRange(period: BusinessHourPeriod): HourRange | null {
    const open = period.openingHourData ? fromClock(period.openingHourData) : parse12h(period.open);
    const close = period.closingHourData
        ? fromClock(period.closingHourData)
        : parse12h(period.close);
    return open && close ? { open, close } : null;
}

/**
 * @public
 * @description Whether a day's ranges are a single midnight-to-midnight window.
 * @param ranges - The day's ranges.
 * @returns True when the day is open 24 hours.
 */
export function isAllDayRange(ranges: HourRange[]): boolean {
    if (ranges.length !== 1) return false;
    const [{ open, close }] = ranges;
    const closesAtDayEnd = toMinutes(close) === toMinutes(CLOSE_ALL_DAY) || toMinutes(close) === 0;
    return toMinutes(open) === 0 && closesAtDayEnd;
}

/**
 * @private
 * @description Builds a saved period from an editable range.
 * @param range - The range to save.
 * @param dayCode - Three-letter day code, e.g. `MON`.
 * @param dayId - Sunday-first day index.
 * @param index - Position of the range within its day.
 * @returns The saved period.
 */
function toPeriod(
    range: HourRange,
    dayCode: string,
    dayId: number,
    index: number,
): BusinessHourPeriod {
    return {
        id: `${dayCode.toLowerCase()}-${index}`,
        open: formatPaddedTime12h(range.open),
        close: formatPaddedTime12h(range.close),
        day_id: dayId,
        openingHourData: { hour: range.open.hours, minute: range.open.minutes, second: 0 },
        closingHourData: { hour: range.close.hours, minute: range.close.minutes, second: 0 },
    };
}

/**
 * @private
 * @description Converts saved clock parts into a time.
 * @param clock - The saved clock parts.
 * @returns The time.
 */
function fromClock(clock: BusinessHourClock): TimeValue {
    return { hours: clock.hour, minutes: clock.minute };
}

/**
 * @private
 * @description Parses a `hh:mm AM` display string.
 * @param value - The display string, e.g. `07:00 PM`.
 * @returns The time, or null when the string does not parse.
 */
function parse12h(value: string | undefined): TimeValue | null {
    const match = /^(\d{1,2}):(\d{2})\s*(AM|PM)$/i.exec(value?.trim() ?? '');
    if (!match) return null;

    const hour = Number(match[1]) % 12;
    const isPm = match[3].toUpperCase() === 'PM';
    return { hours: isPm ? hour + 12 : hour, minutes: Number(match[2]) };
}

/**
 * @private
 * @description Formats a time as the zero-padded 12-hour label saved periods carry, e.g. `07:00 PM`.
 * @param time - The time to format.
 * @returns The display label.
 */
function formatPaddedTime12h(time: TimeValue): string {
    const period = time.hours < 12 ? 'AM' : 'PM';
    const hours = String(time.hours % 12 || 12).padStart(2, '0');
    return `${hours}:${String(time.minutes).padStart(2, '0')} ${period}`;
}
