import { formatShortDuration } from './format-short-duration.util';

describe('formatShortDuration', () => {
    it('shows only seconds under a minute', () => {
        expect(formatShortDuration(58)).toBe('58s');
    });

    it('shows minutes and seconds under an hour', () => {
        expect(formatShortDuration(772)).toBe('12m 52s');
    });

    it('keeps a zero seconds part once minutes are shown', () => {
        expect(formatShortDuration(120)).toBe('2m 0s');
    });

    it('shows hours, minutes and seconds from an hour up', () => {
        expect(formatShortDuration(3725)).toBe('1h 2m 5s');
    });

    it('keeps the inner zero units of a whole hour', () => {
        expect(formatShortDuration(3600)).toBe('1h 0m 0s');
    });

    it('rounds fractions of a second', () => {
        expect(formatShortDuration(59.6)).toBe('1m 0s');
    });

    it('shows 0s for zero and for negative values', () => {
        expect(formatShortDuration(0)).toBe('0s');
        expect(formatShortDuration(-5)).toBe('0s');
    });
});
