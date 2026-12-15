/**
 * Formats a slice value for the legend, the tooltip and the centre.
 *
 * @param value - The value to format.
 * @returns The value as a locale-formatted string.
 */
export function formatDonutValue(value: number): string {
    return value.toLocaleString();
}

/**
 * Formats a slice's share of the total as a percentage.
 *
 * @param value - The slice value.
 * @param total - The total of every slice.
 * @param digits - Decimal places to keep.
 * @returns The share, e.g. `53%`, or `0%` when the total is zero.
 */
export function formatDonutPercent(value: number, total: number, digits: number): string {
    const share = total > 0 ? (value / total) * 100 : 0;
    return `${share.toFixed(digits)}%`;
}
