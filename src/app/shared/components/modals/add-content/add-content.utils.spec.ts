/** Angular Imports */
import { HttpErrorResponse } from '@angular/common/http';

/** Core Imports */
import { AssignPlaylistContentScheduleDto } from '@core/dto';

/** Local Imports */
import { getApiErrorMessage, getScheduleError } from './add-content.utils';

describe('getScheduleError', () => {
    /** A valid custom schedule with the given overrides */
    const custom = (
        overrides: Partial<AssignPlaylistContentScheduleDto> = {},
    ): AssignPlaylistContentScheduleDto => ({
        isCustomSchedule: true,
        doNotPlay: false,
        startDatetime: '2026-10-21T00:00:00.000Z',
        endDatetime: '2026-10-31T23:59:59.000Z',
        startTime: '08:00',
        endTime: '17:00',
        daysOfWeek: [1, 3, 5],
        ...overrides,
    });

    it('passes Default Play, Do Not Play and a valid custom schedule', () => {
        expect(getScheduleError(undefined)).toBeNull();
        expect(getScheduleError({ isCustomSchedule: false, doNotPlay: false })).toBeNull();
        expect(getScheduleError({ isCustomSchedule: false, doNotPlay: true })).toBeNull();
        expect(getScheduleError(custom())).toBeNull();
    });

    it('asks for dates when either is missing or unreadable', () => {
        expect(getScheduleError(custom({ startDatetime: undefined }))).toContain(
            'start and an end date',
        );
        expect(getScheduleError(custom({ endDatetime: 'not a date' }))).toContain(
            'start and an end date',
        );
    });

    it('refuses an end date before the start date', () => {
        expect(getScheduleError(custom({ endDatetime: '2026-10-20T00:00:00.000Z' }))).toContain(
            'end on or after',
        );
    });

    it('refuses a missing or malformed play time', () => {
        expect(getScheduleError(custom({ startTime: undefined }))).toContain('play time');
        expect(getScheduleError(custom({ endTime: '25:00' }))).toContain('play time');
        expect(getScheduleError(custom({ startTime: '08:00:00' }))).toBeNull();
    });

    it('asks for at least one valid day', () => {
        expect(getScheduleError(custom({ daysOfWeek: [] }))).toContain('at least one day');
        expect(getScheduleError(custom({ daysOfWeek: [7] }))).toContain('at least one day');
    });
});

describe('getApiErrorMessage', () => {
    /** An HTTP error whose body is the given value */
    const httpError = (error: unknown): HttpErrorResponse =>
        new HttpErrorResponse({ status: 400, error });

    it("reads the API's errors list", () => {
        expect(
            getApiErrorMessage(httpError({ errors: ['A valid custom schedule is required'] })),
        ).toBe('A valid custom schedule is required');
    });

    it('falls back to the message, and to null when the API gives no reason', () => {
        expect(getApiErrorMessage(httpError({ message: 'Bad request' }))).toBe('Bad request');
        expect(getApiErrorMessage(httpError({ errors: [] }))).toBeNull();
        expect(getApiErrorMessage(httpError(null))).toBeNull();
        expect(getApiErrorMessage(new Error('offline'))).toBeNull();
    });
});
