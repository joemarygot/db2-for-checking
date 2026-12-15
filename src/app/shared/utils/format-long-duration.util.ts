/**
 * Formats a duration in seconds in words, e.g. `5 min and 30 sec` or `1 hr, 2 min and 5 sec`.
 *
 * @param seconds - Duration in seconds, when the item has one.
 * @returns The duration in words, or an em dash when there is none.
 *
 * @example
 * formatLongDuration(680); // '11 min and 20 sec'
 */
export function formatLongDuration(seconds: number | null | undefined): string {
    if (!seconds) return '—';

    const total = Math.round(seconds);
    const units: Array<[number, string]> = [
        [Math.floor(total / 3600), 'hr'],
        [Math.floor((total % 3600) / 60), 'min'],
        [total % 60, 'sec'],
    ];
    const parts = units.filter(([value]) => value > 0).map(([value, unit]) => `${value} ${unit}`);

    return parts.length > 1
        ? `${parts.slice(0, -1).join(', ')} and ${parts[parts.length - 1]}`
        : parts[0];
}
