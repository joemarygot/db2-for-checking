import { formatLongDuration } from './format-long-duration.util';

describe('formatLongDuration', () => {
    it('shows an em dash when there is no duration', () => {
        expect(formatLongDuration(null)).toBe('—');
        expect(formatLongDuration(undefined)).toBe('—');
        expect(formatLongDuration(0)).toBe('—');
    });

    it('shows seconds alone, and drops a unit that is zero', () => {
        expect(formatLongDuration(45)).toBe('45 sec');
        expect(formatLongDuration(120)).toBe('2 min');
    });

    it('joins minutes and seconds with "and"', () => {
        expect(formatLongDuration(680)).toBe('11 min and 20 sec');
    });

    it('lists hours, minutes and seconds with commas and a final "and"', () => {
        expect(formatLongDuration(3725)).toBe('1 hr, 2 min and 5 sec');
    });
});
