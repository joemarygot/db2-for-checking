/** Local Imports */
import { formatLabel } from './string.util';

describe('formatLabel', () => {
    it('[NTV-678 E3] capitalizes the first letter and keeps the rest of the label as is', () => {
        expect(formatLabel('ad')).toBe('Ad');
        expect(formatLabel('LCD Display')).toBe('LCD Display');
        expect(formatLabel('  menu  ')).toBe('Menu');
    });

    it('[NTV-678 E4] returns an empty string for a missing or blank label', () => {
        expect(formatLabel(undefined)).toBe('');
        expect(formatLabel(null)).toBe('');
        expect(formatLabel('   ')).toBe('');
    });
});
