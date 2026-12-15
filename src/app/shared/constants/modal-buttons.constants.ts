/** Third Party Imports */
import { ButtonConfig } from '@ntv360/component-pantry';

/**
 * Button looks shared by every modal footer.
 *
 * - `cancel`: flat neutral grey for the dismissing action. Routed through `color: 'custom'` with
 *   the gradient off, since a CSS background cannot override the pantry's gradient.
 * - `confirm`: the brand gradient, with the pantry's primary hover, for the main action.
 * - `danger`: the red fill for destructive confirms such as delete.
 *
 * A disabled button keeps its look and takes the pantry's own disabled styling.
 */
export const MODAL_BUTTONS: Readonly<Record<'cancel' | 'confirm' | 'danger', Partial<ButtonConfig>>> =
    {
        cancel: { variant: 'primary', color: 'custom', customColor: '#e5e7eb', gradient: false },
        confirm: { variant: 'primary' },
        danger: { variant: 'danger' },
    };
