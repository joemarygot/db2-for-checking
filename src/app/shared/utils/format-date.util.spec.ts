import { formatFileNameDate } from './format-date.util';

describe('formatFileNameDate', () => {
    it('formats the date the US way, as MM-DD-YYYY', () => {
        expect(formatFileNameDate(new Date(2026, 9, 29))).toBe('10-29-2026');
    });

    it('pads a single-digit month and day with a zero', () => {
        expect(formatFileNameDate(new Date(2026, 0, 5))).toBe('01-05-2026');
    });

    it('uses the local calendar day, not the UTC one', () => {
        expect(formatFileNameDate(new Date(2026, 11, 31, 23, 59))).toBe('12-31-2026');
    });

    it('defaults to today', () => {
        const now = new Date();
        const expected = formatFileNameDate(now);

        expect(formatFileNameDate()).toBe(expected);
    });
});
