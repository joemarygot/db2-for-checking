/**
 * Upper-cases the first letter of a string, leaving the rest as it is.
 *
 * @param value - The text to capitalise, e.g. `wired` or `menu`.
 * @returns The text with its first letter upper-cased, e.g. `Wired` or `Menu`.
 */
export function capitalizeFirst(value: string): string {
    return value.charAt(0).toUpperCase() + value.slice(1);
}
