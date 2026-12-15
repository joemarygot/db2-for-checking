/** Local Imports */
import {
    describeSchedule,
    formatMinutes,
    getNextShowing,
    getPlayWindow,
    getPreviewCells,
    getScheduleStatus,
    isPlayingAt,
    parseIsoDay,
    readContentSchedule,
    shortScheduleText,
    UiScheduleWindow,
    windowFromSettings,
    windowToSettings,
} from './content-schedule.util';

/** Thursday, Dec 10 2026, 8:00 AM. */
const NOW: Date = new Date(2026, 11, 10, 8, 0);

/** Business hours on weekdays from Thursday, Dec 10 2026. */
const WEEKDAYS: UiScheduleWindow = {
    start: '2026-12-10',
    end: '2026-12-10',
    t1: '09:00',
    t2: '17:00',
    repeat: 'weekdays',
};

describe('content-schedule.util', () => {
    it('spells minutes as 12-hour times, short on the hour', () => {
        expect(formatMinutes(540)).toBe('9:00 AM');
        expect(formatMinutes(540, true)).toBe('9 AM');
        expect(formatMinutes(1020 + 30, true)).toBe('5:30 PM');
        expect(formatMinutes(1440)).toBe('12:00 AM');
    });

    it('describes each repeat the way the design spells it', () => {
        expect(describeSchedule(WEEKDAYS)).toBe(
            'Plays every weekday (Mon–Fri), 9:00 AM – 5:00 PM, starting Dec 10, 2026.',
        );
        expect(describeSchedule({ ...WEEKDAYS, repeat: 'none' })).toBe(
            'Plays once on Thursday, Dec 10, 2026, 9:00 AM – 5:00 PM.',
        );
        expect(describeSchedule({ ...WEEKDAYS, repeat: 'weekly' })).toBe(
            'Plays every Thursday, 9:00 AM – 5:00 PM, starting Dec 10, 2026.',
        );
        expect(describeSchedule({ ...WEEKDAYS, repeat: 'monthly' })).toBe(
            'Plays on day 10 of every month, 9:00 AM – 5:00 PM, starting Dec 10, 2026.',
        );
    });

    it('plays weekdays only on Monday to Friday', () => {
        expect(getPlayWindow(WEEKDAYS, parseIsoDay('2026-12-11'))).toEqual({ from: 540, to: 1020 });
        expect(getPlayWindow(WEEKDAYS, parseIsoDay('2026-12-12'))).toBeNull();
        expect(getPlayWindow(WEEKDAYS, parseIsoDay('2026-12-09'))).toBeNull();
    });

    it('skips the off weeks of an alternate-weeks range', () => {
        const range: UiScheduleWindow = {
            start: '2026-12-07',
            end: '2026-12-31',
            t1: '00:00',
            t2: '24:00',
            repeat: 'range',
            days: [true, true, true, true, true, true, true],
            alt: true,
        };
        expect(getPlayWindow(range, parseIsoDay('2026-12-08'))).not.toBeNull();
        expect(getPlayWindow(range, parseIsoDay('2026-12-15'))).toBeNull();
        expect(getPlayWindow(range, parseIsoDay('2026-12-22'))).not.toBeNull();
    });

    it('builds a two-week preview from the Monday of the start week', () => {
        const cells = getPreviewCells(WEEKDAYS, NOW);
        expect(cells).toHaveLength(14);
        expect(cells[0].key).toBe('2026-12-07');
        expect(cells[0].state).toBe('before');
        expect(cells[3]).toMatchObject({
            key: '2026-12-10',
            state: 'on',
            time: '9 AM',
            isToday: true,
        });
        expect(cells[5].state).toBe('off');
    });

    it('finds the next showing and the status', () => {
        const next = getNextShowing(WEEKDAYS, NOW);
        expect(next?.day.getDate()).toBe(10);
        expect(getScheduleStatus(WEEKDAYS, NOW)).toBe('upcoming');
        expect(getScheduleStatus(WEEKDAYS, new Date(2026, 11, 11))).toBe('active');
        expect(getScheduleStatus({ ...WEEKDAYS, repeat: 'none' }, new Date(2026, 11, 11))).toBe(
            'expired',
        );
    });

    it('writes a window in the settings shape the savers send', () => {
        const settings = windowToSettings(WEEKDAYS, 'sch-1');
        expect(settings.type).toBe('custom');
        expect(settings.repeat).toBe('weekdays');
        expect(settings.contentScheduleId).toBe('sch-1');
        expect(settings.playTime).toEqual({ start: '09:00:00', end: '17:00:00', is24hours: false });
        expect(settings.daysToPlay.selectedDays).toEqual(['Mon', 'Tue', 'Wed', 'Thu', 'Fri']);
    });

    it('sends a window ending at midnight as 23:59:59', () => {
        const settings = windowToSettings({ ...WEEKDAYS, t1: '21:00', t2: '24:00' });
        expect(settings.playTime.end).toBe('23:59:59');
    });

    it('reads its own settings back as the same window', () => {
        expect(windowFromSettings(windowToSettings(WEEKDAYS))).toEqual(WEEKDAYS);
        expect(windowFromSettings(windowToSettings({ ...WEEKDAYS, repeat: 'none' }))).toEqual({
            ...WEEKDAYS,
            repeat: 'none',
        });
    });

    it('reads an older custom schedule as a range with its days', () => {
        const window = windowFromSettings({
            type: 'custom',
            alternateWeeks: true,
            dateRange: { start: new Date(2026, 11, 1), end: new Date(2026, 11, 31) },
            playTime: { start: null, end: null, is24hours: true },
            daysToPlay: { selectedDays: ['Mon', 'Wed'], playAllDays: false },
        });
        expect(window).toEqual({
            start: '2026-12-01',
            end: '2026-12-31',
            t1: '00:00',
            t2: '24:00',
            repeat: 'range',
            days: [true, false, true, false, false, false, false],
            alt: true,
        });
    });
});

describe('readContentSchedule', () => {
    it('reads no schedule, Do Not Play and a saved weekday window', () => {
        expect(readContentSchedule(undefined)).toEqual({ kind: 'none' });
        expect(readContentSchedule({ doNotPlay: true } as never)).toEqual({ kind: 'off' });

        const state = readContentSchedule({
            isCustomSchedule: true,
            doNotPlay: false,
            startDatetime: new Date(2026, 11, 10, 21).toISOString(),
            endDatetime: new Date(2031, 11, 10).toISOString(),
            startTime: '21:00',
            endTime: '23:59',
            daysOfWeek: [1, 2, 3, 4, 5],
            metadata: { repeat: 'weekdays', contentScheduleId: 'sch-ln' },
        } as never);
        expect(state).toEqual({
            kind: 'window',
            contentScheduleId: 'sch-ln',
            window: { ...WEEKDAYS, t1: '21:00', t2: '24:00' },
        });
    });

    it('reads an older schedule as a range with Monday-first days', () => {
        const state = readContentSchedule({
            isCustomSchedule: true,
            startDatetime: new Date(2026, 11, 1).toISOString(),
            endDatetime: new Date(2026, 11, 31).toISOString(),
            startTime: '00:00',
            endTime: '23:59',
            daysOfWeek: [0, 1],
            metadata: null,
        } as never);
        expect(state.kind === 'window' && state.window.days).toEqual([
            true,
            false,
            false,
            false,
            false,
            false,
            true,
        ]);
    });

    it('spells short captions and whether it plays now', () => {
        expect(shortScheduleText(WEEKDAYS)).toBe('Mon–Fri, 9 AM – 5 PM');
        expect(shortScheduleText({ ...WEEKDAYS, t1: '00:00', t2: '24:00', repeat: 'daily' })).toBe(
            'daily, all day',
        );
        const state = { kind: 'window' as const, window: WEEKDAYS, contentScheduleId: null };
        expect(isPlayingAt(state, new Date(2026, 11, 10, 10))).toBe(true);
        expect(isPlayingAt(state, new Date(2026, 11, 12, 10))).toBe(false);
        expect(isPlayingAt({ kind: 'none' }, NOW)).toBe(true);
    });
});
