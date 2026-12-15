import { formatActivityDateTime, formatActivityTimestamp } from './dealer-activity-tab.utils';

describe('formatActivityTimestamp', () => {
    it('[NTV-762 AC3] formats as "Mon DD, YYYY, h:mm AM/PM (Zone)" without the Time suffix', () => {
        const local = new Date(2026, 9, 1, 16, 41);

        expect(formatActivityTimestamp(local.toISOString())).toMatch(
            /^Oct 01, 2026, 4:41 PM \(.+\)$/,
        );
        expect(formatActivityTimestamp(local.toISOString())).not.toMatch(
            /(Standard|Daylight) Time/,
        );
    });

    it('returns the em dash placeholder for a missing or invalid value', () => {
        expect(formatActivityTimestamp(undefined)).toBe('—');
        expect(formatActivityTimestamp('not-a-date')).toBe('—');
    });
});

describe('formatActivityDateTime', () => {
    it('[NTV-762 AC2] formats as MM/DD/YY hh:mm AM/PM with zero-padded parts', () => {
        const local = new Date(2026, 9, 1, 16, 41);

        expect(formatActivityDateTime(local.toISOString())).toBe('10/01/26 04:41 PM');
    });

    it('[NTV-762 AC2] pads single-digit hours and renders morning times as AM', () => {
        const local = new Date(2026, 4, 5, 9, 5);

        expect(formatActivityDateTime(local.toISOString())).toBe('05/05/26 09:05 AM');
    });

    it('returns the em dash placeholder for a missing or invalid value', () => {
        expect(formatActivityDateTime(undefined)).toBe('—');
        expect(formatActivityDateTime('not-a-date')).toBe('—');
    });
});
