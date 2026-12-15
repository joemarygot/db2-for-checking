/**
 * Truncates text to a specified limit.
 *
 * @param text The text (string/number) to truncate.
 * @param limit The character limit. Defaults to 15.
 * @returns Truncated text with ellipsis if needed.
 */
export function truncateText(text: string | number | null | undefined, limit: number = 15): string {
    if (text === null || text === undefined) return '';
    const str = text.toString();
    return str.length > limit ? str.slice(0, limit) + '...' : str;
}

/**
 * Trims a label and capitalizes only its first letter, keeping the rest as is (`ad` → `Ad`).
 * @param text - The raw label.
 * @returns The formatted label, or an empty string when the label is missing or blank.
 */
export function formatLabel(text: string | null | undefined): string {
    const value = text?.trim() ?? '';
    return value.charAt(0).toUpperCase() + value.slice(1);
}
