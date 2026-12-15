/**
 * This file contains the constants for the move files modal
 */

import { ButtonConfig } from '@ntv360/component-pantry';

/** Width handed to the pantry modal. */
export const MOVE_FILES_MODAL_WIDTH: string = '900px';

/** Neutral fill for the cancel action, matching the folder form modal's cancel. */
export const MOVE_FILES_CANCEL_BUTTON: Partial<ButtonConfig> = {
    variant: 'primary',
    color: 'custom',
    customColor: '#e6e7ea',
    gradient: false,
};

/** Brand-gradient fill for the confirm action, disabled until a destination is picked. */
export const MOVE_FILES_MOVE_BUTTON: Partial<ButtonConfig> = { variant: 'primary' };

/**
 * How long the "duplicate files were found" toast stays up. Undo is only possible inside
 * this window; once it runs out the "Replacement undone" toast follows.
 */
export const DUPLICATE_REPLACE_UNDO_MS: number = 5000;

/**
 * Quiet time after the last upload into a folder before the "assets added" toast shows,
 * so one multi-file upload reports once rather than per file.
 */
export const FOLDER_ADD_TOAST_BATCH_MS: number = 800;

/** Neutral fill for the confirm action while no destination is selected yet. */
export const MOVE_FILES_MOVE_BUTTON_DISABLED: Partial<ButtonConfig> = {
    variant: 'primary',
    color: 'custom',
    customColor: '#e5e7eb',
    gradient: false,
};
