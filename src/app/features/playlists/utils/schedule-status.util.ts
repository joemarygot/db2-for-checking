/** Core Imports */
import { ApiPlaylistContentSchedule } from '@core';

/** Shared Imports */
import { BlockCardColor } from '@shared/components';

/**
 * Where a playlist item stands against its schedule:
 * - `default` — no custom schedule, so it plays by default (Active, gray)
 * - `active` — on a custom schedule that plays today (Active, green)
 * - `in-queue` — on a custom schedule that starts later or skips today (In Queue, orange)
 * - `expired` — its custom schedule has ended (Expired, red)
 * - `do-not-play` — set to Do Not Play, so it never plays (grey)
 */
export type UiScheduleTone = 'default' | 'active' | 'in-queue' | 'expired' | 'do-not-play';

/**
 * Colour each tone paints a card and a Block in on the license content and assign-playlist
 * screens, matching the Block's colour presets. Expired and Do Not Play share red there.
 */
export const SCHEDULE_TONE_COLORS: Record<UiScheduleTone, BlockCardColor> = {
    default: 'gray',
    active: 'green',
    'in-queue': 'orange',
    expired: 'red',
    'do-not-play': 'red',
};

/**
 * Colour each tone paints a card and a Block in on the single playlist: Default Play is white,
 * Expired red and Do Not Play grey.
 */
export const PLAYLIST_TONE_COLORS: Record<UiScheduleTone, BlockCardColor> = {
    default: 'white',
    active: 'green',
    'in-queue': 'orange',
    expired: 'red',
    'do-not-play': 'gray',
};

/**
 * Works out a playlist item's schedule tone.
 *
 * @remarks
 * An end date with no time of day counts as the whole of that day. Today's weekday is checked,
 * not the time of day.
 *
 * @param schedule - The item's schedule, when it has one.
 * @param now - The moment to judge against; defaults to the current time.
 * @returns The item's schedule tone.
 *
 * @example
 * getScheduleTone({ doNotPlay: true } as ApiPlaylistContentSchedule); // 'do-not-play'
 */
export function getScheduleTone(
    schedule: ApiPlaylistContentSchedule | null | undefined,
    now: Date = new Date(),
): UiScheduleTone {
    if (!schedule) return 'default';
    if (schedule.doNotPlay) return 'do-not-play';

    const isCustom =
        schedule.isCustomSchedule ?? !!(schedule.startDatetime || schedule.endDatetime);
    if (!isCustom) return 'default';

    const end = toDate(schedule.endDatetime);
    if (end) {
        if (isMidnight(end)) end.setHours(23, 59, 59, 999);
        if (now > end) return 'expired';
    }

    const start = toDate(schedule.startDatetime);
    if (start && now < start) return 'in-queue';

    const days = schedule.daysOfWeek ?? [];
    if (days.length && !days.includes(now.getDay())) return 'in-queue';

    return 'active';
}

/**
 * Parses a schedule date, ignoring a missing or unreadable one.
 *
 * @param value - The date the API sent.
 * @returns The date, or null.
 */
function toDate(value: string | null | undefined): Date | null {
    if (!value) return null;
    const date = new Date(value);
    return Number.isNaN(date.getTime()) ? null : date;
}

/**
 * Whether a date carries no time of day.
 *
 * @param date - The date to check.
 * @returns True at exactly local midnight.
 */
function isMidnight(date: Date): boolean {
    return (
        date.getHours() === 0 &&
        date.getMinutes() === 0 &&
        date.getSeconds() === 0 &&
        date.getMilliseconds() === 0
    );
}
