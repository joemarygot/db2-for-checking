/**
 * This file contains the constants for the duplicate files modal
 */

import { ButtonConfig } from '@ntv360/component-pantry';

/** Width handed to the pantry modal. */
export const DUPLICATE_FILES_MODAL_WIDTH: string = '480px';

/** Neutral fill for the cancel action. */
export const DUPLICATE_FILES_CANCEL_BUTTON: Partial<ButtonConfig> = {
    variant: 'primary',
    color: 'custom',
    customColor: '#e6e7ea',
    gradient: false,
};

/** Brand-gradient fill for the confirm/move action. */
export const DUPLICATE_FILES_MOVE_BUTTON: Partial<ButtonConfig> = { variant: 'primary' };
