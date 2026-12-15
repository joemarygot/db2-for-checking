/** =================== Filter Chip Colors ==================== */

/**
 * Palette keys a filter chip can be painted with.
 */
export type FilterChipColor =
    'orange' | 'purple' | 'blue' | 'green' | 'red' | 'teal' | 'pink' | 'navy';

/**
 * Base colour per palette key, taken from the Tailwind theme ramps so chips stay on brand.
 *
 * @remarks
 * A chip paints its label and its border with this value flat, and its background with the
 * same value at {@link FILTER_CHIP_BG_OPACITY} — one hue per chip, three roles.
 */
export const FILTER_CHIP_COLORS: Record<FilterChipColor, string> = {
    orange: '#FF5900', // red_orange-main
    purple: '#6152B8', // purple-600
    blue: '#095AF3', // information-main
    green: '#279220', // success-500
    red: '#D10334', // accent-main
    teal: '#208D83', // info_alert-500
    pink: '#8E0064', // hot_pink-main
    navy: '#1A2643', // primary-800
};

/**
 * Opacity of a chip's background, as a fraction of its base colour.
 */
export const FILTER_CHIP_BG_OPACITY = 0.12;

/**
 * Filter group label, lowercased, mapped to the palette key its chips carry.
 *
 * @remarks
 * Keyed by the `groupLabel` a chip is built with — the parent node's label in a filter tree,
 * or the label an external chip declares. Add an entry only to pin a group to a specific hue;
 * anything left out falls back to {@link FILTER_CHIP_DEFAULT_COLOR}.
 */
export const FILTER_CHIP_GROUP_COLORS: Record<string, FilterChipColor> = {
    status: 'purple',
    age: 'pink',
    licenses: 'blue',
    hosts: 'teal',
    unassigned: 'green',
    'license status': 'purple',
    'order by license status': 'navy',
    'content schedule status': 'teal',
    'owner type': 'blue',
    'content type': 'green',
    genre: 'pink',
    timezone: 'blue',
    search: 'navy',
};

/**
 * Colour of a chip whose group is absent from {@link FILTER_CHIP_GROUP_COLORS}, and of a
 * chip carrying no group label at all.
 */
export const FILTER_CHIP_DEFAULT_COLOR: FilterChipColor = 'orange';
