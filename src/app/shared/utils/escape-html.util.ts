/**
 * Escapes a value for safe interpolation into an `innerHTML` string, e.g. a confirmation
 * modal message that bolds a user-supplied name.
 *
 * @param value - Raw text.
 * @returns The text with HTML special characters escaped.
 */
export function escapeHtml(value: string): string {
    return value
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
}
