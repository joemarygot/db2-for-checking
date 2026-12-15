/** Local Imports */
import { isSelectableScreenType } from './screen-type.util';

describe('screen-type.util', () => {
    it('[UAC 6] offers only Ad, Menu and Closed, in any letter case', () => {
        expect(['ad', 'Menu', 'CLOSED', ' closed '].every(isSelectableScreenType)).toBe(true);
    });

    it('[UAC 6] hides Projection, LCD Display and LED Display', () => {
        expect(['Projection', 'LCD Display', 'LED Display'].some(isSelectableScreenType)).toBe(
            false,
        );
    });

    it('treats a missing name as not selectable', () => {
        expect(isSelectableScreenType(null)).toBe(false);
        expect(isSelectableScreenType(undefined)).toBe(false);
    });
});
