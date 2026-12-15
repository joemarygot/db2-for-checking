/** Angular Imports */
import { maxLength, required, schema } from '@angular/forms/signals';

/** Core Imports */
import { ScreenDetails } from '@core';

/** Shared max length for the free-text screen fields (mirrors `LIMITED_LENGTH_FIELDS`). */
const MAX_TEXT_LENGTH = 100;

/**
 * Signal Forms schema for the Step 2 screen-details form.
 *
 * @remarks
 * Encodes the Phase 7 validation table for the combined details + template sub-step:
 * `screenName` required and `description` optional, both with 100-char limits, `screenType` required,
 * and `templateId` required (set by clicking a template card). Zone-playlist
 * completeness is validated by the Assign Playlist sub-step, not here.
 *
 * @example
 * const model = signal<ScreenDetails>(createEmptyScreenDetails());
 * const screenForm = form(model, screenFormSchema);
 */
export const screenFormSchema = schema<ScreenDetails>((path) => {
    /** Screen name — required, max 100. */
    required(path.screenName, { message: 'Enter a screen name' });
    maxLength(path.screenName, MAX_TEXT_LENGTH, {
        message: `Screen name must be at most ${MAX_TEXT_LENGTH} characters`,
    });

    /** Description — optional, max 100. */
    maxLength(path.description, MAX_TEXT_LENGTH, {
        message: `Description must be at most ${MAX_TEXT_LENGTH} characters`,
    });

    /** Screen type — required. */
    required(path.screenType, { message: 'Select a screen type' });

    /** Template — required; set by picking a card in the template grid. */
    required(path.templateId, { message: 'Pick a template' });
});
