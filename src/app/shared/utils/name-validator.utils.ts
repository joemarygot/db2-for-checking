/** Angular Imports */
import { AbstractControl, ValidationErrors, ValidatorFn } from '@angular/forms';

/** Local Imports */
import { BLOCKED_NAME_CHARS } from './slug.utils';

/**
 * User-facing hint shown alongside the invalidChars error.
 * Lists the characters that are blocked.
 */
export const INVALID_NAME_CHARS_MSG = 'Name cannot contain: [ ] { } < > * + = ^ ~ | \\ % $ ; `';

/**
 * @description Angular ValidatorFn that rejects channel / content names containing
 * characters which are silently stripped by the slug pipeline, causing different
 * names to resolve to the same URL (e.g. "[Harrold]" vs "[][]Harrold" → "harrold").
 *
 * Attach to any FormControl that drives a slugged route:
 *   channelName: new FormControl('', [nameCharValidator()])
 *
 * @returns ValidationErrors { invalidChars: true } when blocked chars are present.
 */
export function nameCharValidator(): ValidatorFn {
    return (control: AbstractControl): ValidationErrors | null => {
        if (!control.value) return null;
        return BLOCKED_NAME_CHARS.test(String(control.value)) ? { invalidChars: true } : null;
    };
}

/**
 * @description Synchronous ValidatorFn that checks a channel name against a pre-loaded
 * list of existing names. Skips validation when the value matches the originalName (edit
 * scenario — the channel's own current name is always valid).
 *
 * @param existingNames - List of channel names already in use
 * @param originalName  - The channel's current name (excluded from the duplicate check)
 * @returns ValidationErrors { duplicate: true } when a case-insensitive match is found.
 */
export function duplicateNameValidator(existingNames: string[], originalName: string): ValidatorFn {
    return (control: AbstractControl): ValidationErrors | null => {
        const value = (control.value ?? '').toString().trim();
        if (!value) return null;
        if (value.toLowerCase() === originalName.toLowerCase()) return null;
        const isDuplicate = existingNames.some(
            (name) => name.toLowerCase() === value.toLowerCase(),
        );
        return isDuplicate ? { duplicate: true } : null;
    };
}
