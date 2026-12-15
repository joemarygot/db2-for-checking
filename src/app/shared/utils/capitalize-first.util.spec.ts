/** Local Imports */
import { capitalizeFirst } from './capitalize-first.util';

describe('capitalizeFirst', () => {
    it('upper-cases only the first letter', () => {
        expect(capitalizeFirst('wired')).toBe('Wired');
        expect(capitalizeFirst('LCD display')).toBe('LCD display');
    });

    it('returns an empty string unchanged', () => {
        expect(capitalizeFirst('')).toBe('');
    });
});
