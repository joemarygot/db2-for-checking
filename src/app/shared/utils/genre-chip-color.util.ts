/** Only plain hex colours from the genre API are written into a generated chip stylesheet. */
const HEX_COLOR_PATTERN = /^#[0-9a-f]{3,8}$/i;

/** A genre option carrying its own chip colours. */
export interface GenreChipColorOption {
    /** Genre name, shown as the chip label. */
    label: string;
    /** Chip background colour from the genre API. */
    bgColor?: string;
    /** Chip text colour from the genre API. */
    textColor?: string;
}

/**
 * Builds one CSS rule per genre that sets `--genre-chip-bg` and `--genre-chip-text` on the
 * matching `ntv-autocomplete` chip, found through the `title` on the chip's label.
 *
 * @param scopeSelector - Selector of the element wrapping the autocomplete.
 * @param options - Genre options with their colours.
 * @returns The stylesheet text.
 */
export function buildGenreChipColorRules(
    scopeSelector: string,
    options: GenreChipColorOption[],
): string {
    return options
        .filter(
            (option) =>
                HEX_COLOR_PATTERN.test(option.bgColor ?? '') &&
                HEX_COLOR_PATTERN.test(option.textColor ?? ''),
        )
        .map((option) => {
            const label = option.label.replace(/\\/g, '\\\\').replace(/"/g, '\\"');
            return (
                `${scopeSelector} .selected-chip:has(.chip-label[title="${label}"]) ` +
                `{ --genre-chip-bg: ${option.bgColor}; --genre-chip-text: ${option.textColor}; }`
            );
        })
        .join('\n');
}
