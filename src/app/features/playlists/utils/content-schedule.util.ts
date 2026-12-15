/** Core Imports */
import {
    ApiContentSchedule,
    ContentScheduleRepeat,
} from '@core/services/content-schedules/content-schedules.interfaces';
import { ApiPlaylistContentSchedule } from '@core/services/playlists/playlists.interface';

/** Local Imports */
import { PlaylistSettingsData } from '@features/playlists/interfaces';

/** How a schedule window repeats; `range` is an older schedule with picked days and alternate weeks. */
export type UiScheduleRepeat = ContentScheduleRepeat | 'range';

/** A play window as the Content Schedule field reads it; the first occurrence plus how it repeats. */
export interface UiScheduleWindow {
    /** First day, `YYYY-MM-DD`. */
    start: string;
    /** Last day, `YYYY-MM-DD`; only `none` and `range` stop on it. */
    end: string;
    /** Daily start, `HH:mm`. */
    t1: string;
    /** Daily end, `HH:mm`; `24:00` is midnight at the end of the day. */
    t2: string;
    /** How the window repeats. */
    repeat: UiScheduleRepeat;
    /** Days it plays, Monday first (`range` only). */
    days?: boolean[];
    /** Whether it plays every other week (`range` only). */
    alt?: boolean;
}

/** Where a schedule stands against now. */
export type UiScheduleStatus = 'active' | 'upcoming' | 'expired';

/** One day of the Schedule Preview calendar. */
export interface UiSchedulePreviewCell {
    /** The day, `YYYY-MM-DD`. */
    key: string;
    /** Day of the month. */
    date: number;
    /** `before` the schedule starts, `on` when it plays, `off` when it does not. */
    state: 'before' | 'on' | 'off';
    /** Short start time on a day it plays, eg. `9 AM`. */
    time: string;
    /** Whether the day is today. */
    isToday: boolean;
}

/** When a schedule next plays. */
export interface UiScheduleShowing {
    /** The day. */
    day: Date;
    /** Start, in minutes from midnight. */
    from: number;
    /** End, in minutes from midnight. */
    to: number;
}

/** One option of a schedule dropdown. */
export interface UiScheduleOption {
    /** Option id. */
    id: string;
    /** Label shown in the list. */
    name: string;
}

/** Repeat options, in the design's order. */
export const SCHEDULE_REPEATS: { key: ContentScheduleRepeat; label: string }[] = [
    { key: 'none', label: 'Does not repeat' },
    { key: 'daily', label: 'Daily' },
    { key: 'weekdays', label: 'Weekdays (Mon-Fri)' },
    { key: 'weekly', label: 'Weekly' },
    { key: 'monthly', label: 'Monthly' },
];

/** Short weekday names, Monday first. */
export const SCHEDULE_WEEK_DAYS: string[] = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

/** Full weekday names, Monday first. */
const DAYS_LONG: string[] = [
    'Monday',
    'Tuesday',
    'Wednesday',
    'Thursday',
    'Friday',
    'Saturday',
    'Sunday',
];

/** Short month names. */
const MONTHS: string[] = [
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

/** Minutes in a day. */
const DAY_MINUTES: number = 1440;

/**
 * Pads a number to two digits.
 *
 * @param n - The number.
 * @returns The padded number.
 */
function pad(n: number): string {
    return String(n).padStart(2, '0');
}

/**
 * Formats a date as `YYYY-MM-DD` in local time.
 *
 * @param date - The date.
 * @returns The day.
 */
export function toIsoDay(date: Date): string {
    return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
}

/**
 * Reads a `YYYY-MM-DD` day as local midnight.
 *
 * @param day - The day.
 * @returns The date.
 */
export function parseIsoDay(day: string): Date {
    return new Date(`${day}T00:00:00`);
}

/**
 * Moves a date by whole days, dropping its time.
 *
 * @param date - The date.
 * @param days - Days to add; negative to go back.
 * @returns The new date at local midnight.
 */
export function addDays(date: Date, days: number): Date {
    const next = new Date(date.getFullYear(), date.getMonth(), date.getDate());
    next.setDate(next.getDate() + days);
    return next;
}

/**
 * Weekday of a date, Monday first.
 *
 * @param date - The date.
 * @returns 0 for Monday through 6 for Sunday.
 */
export function dayOfWeek(date: Date): number {
    return (date.getDay() + 6) % 7;
}

/**
 * Reads an `HH:mm` time as minutes from midnight.
 *
 * @param time - The time.
 * @returns The minutes.
 */
export function toMinutes(time: string): number {
    const [hours, minutes] = String(time || '0:0').split(':');
    return (Number(hours) || 0) * 60 + (Number(minutes) || 0);
}

/**
 * Spells minutes from midnight as a 12-hour time.
 *
 * @param minutes - The minutes.
 * @param short - Drops `:00` on the hour, eg. `9 AM`.
 * @returns The time, eg. `9:00 AM`.
 */
export function formatMinutes(minutes: number, short: boolean = false): string {
    const value = minutes % DAY_MINUTES;
    const hours = Math.floor(value / 60);
    const mins = value % 60;
    const clock = hours % 12 || 12;
    return `${clock}${short && !mins ? '' : `:${pad(mins)}`} ${hours < 12 ? 'AM' : 'PM'}`;
}

/**
 * Spells an `HH:mm` time as a 12-hour time.
 *
 * @param time - The time.
 * @param short - Drops `:00` on the hour.
 * @returns The time, eg. `5:00 PM`.
 */
export function formatClock(time: string, short: boolean = false): string {
    return formatMinutes(Math.min(toMinutes(time), DAY_MINUTES), short);
}

/**
 * Spells a day as `Oct 27` or `Oct 27, 2026`.
 *
 * @param day - The day, `YYYY-MM-DD`.
 * @param withYear - Adds the year.
 * @returns The day.
 */
export function formatDay(day: string, withYear: boolean = false): string {
    const date = parseIsoDay(day);
    return `${MONTHS[date.getMonth()]} ${date.getDate()}${withYear ? `, ${date.getFullYear()}` : ''}`;
}

/**
 * Spells a day as `Thursday, Dec 10, 2026`.
 *
 * @param day - The day, `YYYY-MM-DD`.
 * @returns The day.
 */
function formatLongDay(day: string): string {
    const date = parseIsoDay(day);
    return `${DAYS_LONG[dayOfWeek(date)]}, ${MONTHS[date.getMonth()]} ${date.getDate()}, ${date.getFullYear()}`;
}

/**
 * Spells a date as `Thu, Dec 10`.
 *
 * @param date - The date.
 * @returns The day.
 */
export function formatShortDay(date: Date): string {
    return `${SCHEDULE_WEEK_DAYS[dayOfWeek(date)]}, ${MONTHS[date.getMonth()]} ${date.getDate()}`;
}

/**
 * Works out whether a schedule is playing, waiting to start or over.
 *
 * @param window - The schedule.
 * @param now - The moment to judge against.
 * @returns The status.
 */
export function getScheduleStatus(
    window: UiScheduleWindow,
    now: Date = new Date(),
): UiScheduleStatus {
    const startTime = window.t1 === '24:00' ? '23:59' : window.t1 || '00:00';
    if (now < new Date(`${window.start}T${startTime}:00`)) return 'upcoming';
    if (window.repeat !== 'none' && window.repeat !== 'range') return 'active';

    const endTime = window.t2 === '24:00' ? '23:59:59' : `${window.t2 || '23:59'}:59`;
    return now > new Date(`${window.end || window.start}T${endTime}`) ? 'expired' : 'active';
}

/**
 * The play window of a schedule on one day.
 *
 * @param window - The schedule.
 * @param date - The day.
 * @returns Start and end in minutes from midnight, or null when it does not play that day.
 */
export function getPlayWindow(
    window: UiScheduleWindow,
    date: Date,
): { from: number; to: number } | null {
    const day = toIsoDay(date);
    if (day < window.start) return null;

    const weekday = dayOfWeek(date);
    const first = parseIsoDay(window.start);
    const from = toMinutes(window.t1);
    let to = toMinutes(window.t2);
    if (to <= from) to = DAY_MINUTES;
    const slot = { from, to };

    switch (window.repeat) {
        case 'daily':
            return slot;
        case 'weekdays':
            return weekday < 5 ? slot : null;
        case 'weekly':
            return weekday === dayOfWeek(first) ? slot : null;
        case 'monthly':
            return date.getDate() === first.getDate() ? slot : null;
    }

    const end = window.end || window.start;
    if (day > end) return null;

    if (window.repeat === 'none') {
        if (end === window.start) return slot;
        return {
            from: day === window.start ? from : 0,
            to: day === end ? toMinutes(window.t2) || DAY_MINUTES : DAY_MINUTES,
        };
    }

    if (!window.days?.[weekday]) return null;
    if (window.alt) {
        const firstWeek = addDays(first, -dayOfWeek(first));
        const thisWeek = addDays(date, -weekday);
        const weeks = Math.floor(
            Math.round((thisWeek.getTime() - firstWeek.getTime()) / 864e5) / 7,
        );
        if (weeks % 2) return null;
    }
    return slot;
}

/**
 * Plain-language summary of a schedule, eg. `Plays every day, 9:00 AM – 5:00 PM, starting Oct 27, 2026.`
 *
 * @param window - The schedule.
 * @returns The summary.
 */
export function describeSchedule(window: UiScheduleWindow): string {
    const times = `${formatClock(window.t1)} – ${formatClock(window.t2)}`;
    const from = formatDay(window.start, true);
    const end = window.end || window.start;
    const first = parseIsoDay(window.start);

    switch (window.repeat) {
        case 'none':
            return end === window.start
                ? `Plays once on ${formatLongDay(window.start)}, ${times}.`
                : `Plays from ${from}, ${formatClock(window.t1)} to ${formatDay(end, true)}, ${formatClock(window.t2)}.`;
        case 'daily':
            return `Plays every day, ${times}, starting ${from}.`;
        case 'weekdays':
            return `Plays every weekday (Mon–Fri), ${times}, starting ${from}.`;
        case 'weekly':
            return `Plays every ${DAYS_LONG[dayOfWeek(first)]}, ${times}, starting ${from}.`;
        case 'monthly':
            return `Plays on day ${first.getDate()} of every month, ${times}, starting ${from}.`;
    }

    const days = window.days ?? [];
    const picked = SCHEDULE_WEEK_DAYS.filter((_, i) => days[i]);
    const dayText =
        picked.length === 7 ? 'every day' : picked.length ? picked.join(', ') : 'no days';
    return `Plays ${dayText}${window.alt ? ', every other week' : ''}, ${times}, ${from} – ${formatDay(end, true)}.`;
}

/**
 * The next time a schedule plays, looking up to 400 days ahead.
 *
 * @param window - The schedule.
 * @param now - The moment to look from.
 * @returns The next showing, or null when it never plays again.
 */
export function getNextShowing(
    window: UiScheduleWindow,
    now: Date = new Date(),
): UiScheduleShowing | null {
    const minutes = now.getHours() * 60 + now.getMinutes();
    for (let i = 0; i < 400; i++) {
        const day = addDays(now, i);
        const slot = getPlayWindow(window, day);
        if (slot && (i > 0 || minutes < slot.to)) return { day, from: slot.from, to: slot.to };
    }
    return null;
}

/**
 * The Schedule Preview calendar: two weeks, Monday first, from the week the schedule starts.
 *
 * @param window - The schedule.
 * @param now - Today.
 * @returns Fourteen day cells.
 */
export function getPreviewCells(
    window: UiScheduleWindow,
    now: Date = new Date(),
): UiSchedulePreviewCell[] {
    const start = parseIsoDay(window.start);
    const firstDay = addDays(start, -dayOfWeek(start));
    const today = toIsoDay(now);

    return Array.from({ length: 14 }, (_, i) => {
        const date = addDays(firstDay, i);
        const key = toIsoDay(date);
        const slot = getPlayWindow(window, date);
        return {
            key,
            date: date.getDate(),
            state: key < window.start ? 'before' : slot ? 'on' : 'off',
            time: slot ? formatMinutes(slot.from, true) : '',
            isToday: key === today,
        };
    });
}

/**
 * Reads a saved schedule as a play window.
 *
 * @param schedule - The saved schedule.
 * @returns The window.
 */
export function windowFromSaved(schedule: ApiContentSchedule): UiScheduleWindow {
    return {
        start: schedule.startDate,
        end: schedule.endDate || schedule.startDate,
        t1: schedule.startTime.slice(0, 5),
        t2: schedule.endTime.slice(0, 5),
        repeat: schedule.repeat,
    };
}

/**
 * Turns a stored `HH:mm[:ss]` play time into the window's `HH:mm`, reading the all-day end as `24:00`.
 *
 * @param time - The stored time.
 * @param fallback - Used when the time is missing.
 * @returns The time.
 */
function toWindowTime(time: string | null | undefined, fallback: string): string {
    const value = time?.slice(0, 5) || fallback;
    return value === '23:59' ? '24:00' : value;
}

/**
 * Reads the settings form's custom schedule as a play window.
 *
 * @param schedule - The schedule the form holds.
 * @returns The window, or null when it is not a custom schedule with a start date.
 */
export function windowFromSettings(
    schedule: PlaylistSettingsData['schedule'],
): UiScheduleWindow | null {
    if (schedule?.type !== 'custom' || !schedule.dateRange.start) return null;

    const start = toIsoDay(new Date(schedule.dateRange.start));
    const end = schedule.dateRange.end ? toIsoDay(new Date(schedule.dateRange.end)) : start;
    const allDay = schedule.playTime.is24hours;
    const repeat: UiScheduleRepeat = schedule.repeat ?? 'range';

    return {
        start,
        end: repeat === 'none' || repeat === 'range' ? end : start,
        t1: allDay ? '00:00' : toWindowTime(schedule.playTime.start, '00:00'),
        t2: allDay ? '24:00' : toWindowTime(schedule.playTime.end, '24:00'),
        repeat,
        ...(repeat === 'range'
            ? {
                  days: SCHEDULE_WEEK_DAYS.map((day) =>
                      schedule.daysToPlay.selectedDays.includes(day),
                  ),
                  alt: !!schedule.alternateWeeks,
              }
            : {}),
    };
}

/**
 * Writes a play window in the shape the settings form emits and the savers send.
 *
 * @param window - The window.
 * @param contentScheduleId - The saved schedule it came from, if any.
 * @returns The settings schedule, as a custom schedule.
 */
export function windowToSettings(
    window: UiScheduleWindow,
    contentScheduleId: string | null = null,
): NonNullable<PlaylistSettingsData['schedule']> {
    const start = parseIsoDay(window.start);
    const end = parseIsoDay(window.end || window.start);
    const endsAtMidnight = window.t2 === '24:00';
    const allDay = window.t1 === '00:00' && endsAtMidnight;
    const t2 = endsAtMidnight ? '23:59' : window.t2;

    const rangeEnd = new Date(end);
    if (window.repeat === 'none' || window.repeat === 'range') {
        rangeEnd.setHours(Number(t2.slice(0, 2)), Number(t2.slice(3, 5)), endsAtMidnight ? 59 : 0);
    } else {
        rangeEnd.setFullYear(rangeEnd.getFullYear() + 5);
    }

    const selectedDays =
        window.repeat === 'range'
            ? SCHEDULE_WEEK_DAYS.filter((_, i) => window.days?.[i])
            : window.repeat === 'weekdays'
              ? SCHEDULE_WEEK_DAYS.slice(0, 5)
              : window.repeat === 'weekly'
                ? [SCHEDULE_WEEK_DAYS[dayOfWeek(start)]]
                : [...SCHEDULE_WEEK_DAYS];

    const startAt = new Date(start);
    startAt.setHours(Number(window.t1.slice(0, 2)), Number(window.t1.slice(3, 5)), 0);

    return {
        type: 'custom',
        ...(window.repeat !== 'range' ? { repeat: window.repeat } : {}),
        contentScheduleId,
        alternateWeeks: window.repeat === 'range' && !!window.alt,
        dateRange: { start: startAt, end: rangeEnd },
        playTime: {
            start: allDay ? null : `${window.t1}:00`,
            end: allDay ? null : endsAtMidnight ? '23:59:59' : `${t2}:00`,
            is24hours: allDay,
        },
        daysToPlay: { selectedDays, playAllDays: selectedDays.length === 7 },
    };
}

/** How a playlist content is scheduled: no schedule, Do Not Play, or a play window. */
export type UiContentScheduleState =
    | { kind: 'none' }
    | { kind: 'off' }
    | { kind: 'window'; window: UiScheduleWindow; contentScheduleId: string | null };

/**
 * Reads a playlist content's stored schedule.
 *
 * @param schedule - The schedule row, when the content has one.
 * @returns No schedule, Do Not Play, or its play window.
 */
export function readContentSchedule(
    schedule: ApiPlaylistContentSchedule | null | undefined,
): UiContentScheduleState {
    if (!schedule) return { kind: 'none' };
    if (schedule.doNotPlay) return { kind: 'off' };
    if (schedule.isCustomSchedule === false || !schedule.startDatetime) return { kind: 'none' };

    const meta = schedule.metadata ?? {};
    const repeat = (meta['repeat'] as ContentScheduleRepeat | null | undefined) ?? 'range';
    const start = toIsoDay(new Date(schedule.startDatetime));
    const end = schedule.endDatetime ? toIsoDay(new Date(schedule.endDatetime)) : start;
    const days = schedule.daysOfWeek ?? [];

    return {
        kind: 'window',
        contentScheduleId: (meta['contentScheduleId'] as string | null | undefined) ?? null,
        window: {
            start,
            end: repeat === 'none' || repeat === 'range' ? end : start,
            t1: toWindowTime(schedule.startTime, '00:00'),
            t2: toWindowTime(schedule.endTime, '24:00'),
            repeat,
            ...(repeat === 'range'
                ? {
                      days: SCHEDULE_WEEK_DAYS.map((_, i) => days.includes((i + 1) % 7)),
                      alt: meta['alternateWeeks'] === true,
                  }
                : {}),
        },
    };
}

/**
 * Whether a content plays at a moment; no schedule always plays, Do Not Play never does.
 *
 * @param state - The content's schedule.
 * @param now - The moment.
 * @returns True when it is playing.
 */
export function isPlayingAt(state: UiContentScheduleState, now: Date = new Date()): boolean {
    if (state.kind === 'none') return true;
    if (state.kind === 'off') return false;

    const slot = getPlayWindow(state.window, now);
    const minutes = now.getHours() * 60 + now.getMinutes();
    return !!slot && minutes >= slot.from && minutes < slot.to;
}

/**
 * Short caption of a schedule, eg. `daily, 11 AM – 2 PM`.
 *
 * @param window - The schedule.
 * @returns The caption.
 */
export function shortScheduleText(window: UiScheduleWindow): string {
    const times =
        window.t1 === '00:00' && window.t2 === '24:00'
            ? 'all day'
            : `${formatClock(window.t1, true)} – ${formatClock(window.t2, true)}`;
    const first = parseIsoDay(window.start);
    const end = window.end || window.start;

    switch (window.repeat) {
        case 'daily':
            return `daily, ${times}`;
        case 'weekdays':
            return `Mon–Fri, ${times}`;
        case 'weekly':
            return `every ${SCHEDULE_WEEK_DAYS[dayOfWeek(first)]}, ${times}`;
        case 'monthly':
            return `monthly on the ${first.getDate()}, ${times}`;
        case 'none':
            return `${end !== window.start ? `${formatDay(window.start)} – ${formatDay(end)}` : formatDay(window.start)}, ${times}`;
    }
    return `${formatDay(window.start)} – ${formatDay(end)}, ${times}`;
}
