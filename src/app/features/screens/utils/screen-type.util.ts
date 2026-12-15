/** Local Imports */
import { SELECTABLE_SCREEN_TYPE_NAMES } from '../constants/single-screen.constants';

/**
 * Whether a screen type is offered in the Screen Type dropdowns.
 *
 * @param name - The screen type's name, e.g. `ad` or `Projection`.
 * @returns True for Ad, Menu and Closed, in any letter case.
 */
export function isSelectableScreenType(name: string | null | undefined): boolean {
    return SELECTABLE_SCREEN_TYPE_NAMES.includes((name ?? '').trim().toLowerCase());
}
