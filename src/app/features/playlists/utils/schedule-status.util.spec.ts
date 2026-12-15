/** Core Imports */
import { ApiPlaylistContentSchedule } from '@core';

/** Local Imports */
import {
    getScheduleTone,
    PLAYLIST_TONE_COLORS,
    SCHEDULE_TONE_COLORS,
} from './schedule-status.util';

describe('getScheduleTone', () => {
    /** Wednesday 21 October 2026, 10:00 local time */
    const now = new Date(2026, 9, 21, 10, 0, 0);

    /** A custom schedule with the given overrides */
    const custom = (overrides: Partial<ApiPlaylistContentSchedule>): ApiPlaylistContentSchedule =>
        ({
            isCustomSchedule: true,
            doNotPlay: false,
            startDatetime: '',
            endDatetime: '',
            daysOfWeek: [],
            ...overrides,
        }) as ApiPlaylistContentSchedule;

    it('is default with no schedule, or one that plays by default', () => {
        expect(getScheduleTone(undefined, now)).toBe('default');
        expect(getScheduleTone(custom({ isCustomSchedule: false }), now)).toBe('default');
    });

    it('is do-not-play when set to Do Not Play, even with no custom schedule', () => {
        expect(getScheduleTone(custom({ isCustomSchedule: false, doNotPlay: true }), now)).toBe(
            'do-not-play',
        );
    });

    it('is expired once the custom schedule has ended', () => {
        const ended = custom({ endDatetime: new Date(2026, 9, 20, 18, 0).toISOString() });
        expect(getScheduleTone(ended, now)).toBe('expired');
    });

    it('counts an end date with no time of day as the whole of that day', () => {
        const endsToday = custom({ endDatetime: new Date(2026, 9, 21).toISOString() });
        expect(getScheduleTone(endsToday, now)).toBe('active');
    });

    it('is in queue before the custom schedule starts', () => {
        const later = custom({ startDatetime: new Date(2026, 9, 25).toISOString() });
        expect(getScheduleTone(later, now)).toBe('in-queue');
    });

    it('is in queue on a weekday the schedule skips, and active on one it plays', () => {
        expect(getScheduleTone(custom({ daysOfWeek: [1, 5] }), now)).toBe('in-queue');
        expect(getScheduleTone(custom({ daysOfWeek: [3] }), now)).toBe('active');
    });

    it('is active while the custom schedule runs', () => {
        const running = custom({
            startDatetime: new Date(2026, 9, 1).toISOString(),
            endDatetime: new Date(2026, 9, 31).toISOString(),
        });
        expect(getScheduleTone(running, now)).toBe('active');
    });
});

describe('schedule tone colours', () => {
    it('paints Default Play white, Expired red and Do Not Play grey on the single playlist', () => {
        expect(PLAYLIST_TONE_COLORS).toEqual({
            default: 'white',
            active: 'green',
            'in-queue': 'orange',
            expired: 'red',
            'do-not-play': 'gray',
        });
    });

    it('keeps Expired and Do Not Play red on the other screens', () => {
        expect(SCHEDULE_TONE_COLORS.expired).toBe('red');
        expect(SCHEDULE_TONE_COLORS['do-not-play']).toBe('red');
        expect(SCHEDULE_TONE_COLORS.default).toBe('gray');
    });
});
