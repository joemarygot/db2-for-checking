/**
 * Formats a signed percentage change for display in a trend tag.
 *
 * @param value - The percentage change (positive or negative).
 * @returns `'0%'` when the value is zero, otherwise a `+`/`-` prefixed percentage.
 */
export function formatPercentageChange(value: number): string {
    if (value === 0) return '0%';
    return `${value > 0 ? '+' : ''}${value}%`;
}
