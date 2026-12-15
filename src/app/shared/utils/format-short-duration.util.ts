/**
 * Formats a duration in seconds compactly, e.g. `12m 52s` or `1h 2m 5s`.
 *
 * @param seconds - Duration in seconds; negative values count as zero.
 * @returns The duration without its leading zero units, or `0s` when there is none.
 *
 * @example
 * formatShortDuration(772); // '12m 52s'
 */
export function formatShortDuration(seconds: number): string {
    const total = Math.max(Math.round(seconds), 0);
    const units: Array<[number, string]> = [
        [Math.floor(total / 3600), 'h'],
        [Math.floor((total % 3600) / 60), 'm'],
        [total % 60, 's'],
    ];
    const first = units.findIndex(([value]) => value > 0);

    if (first < 0) return '0s';

    return units
        .slice(first)
        .map(([value, unit]) => `${value}${unit}`)
        .join(' ');
}
