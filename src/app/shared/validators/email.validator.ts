/**
 * Requires a normal domain with a TLD. Angular's built-in `Validators.email` accepts
 * hostnames without one (`user@localhost`), which the API rejects downstream.
 */
export const EMAIL_WITH_TLD_PATTERN = /^[a-zA-Z0-9._%+-]+@[a-zA-Z0-9.-]+\.[a-zA-Z]{2,}$/;

/**
 * Tests a raw value against {@link EMAIL_WITH_TLD_PATTERN}.
 *
 * Use this for gating UI outside a reactive form — inside a form, prefer
 * `Validators.pattern(EMAIL_WITH_TLD_PATTERN)` so the error surfaces on the control.
 *
 * @param value - Raw email string; trimmed before testing. Nullish input is treated as empty,
 * so an untouched form control reads as invalid rather than throwing.
 * @returns True when the value is a well-formed address.
 */
export function isValidEmail(value: string | null | undefined): boolean {
    return EMAIL_WITH_TLD_PATTERN.test((value ?? '').trim());
}
