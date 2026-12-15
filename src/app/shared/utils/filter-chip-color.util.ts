import {
    FILTER_CHIP_BG_OPACITY,
    FILTER_CHIP_COLORS,
    FILTER_CHIP_DEFAULT_COLOR,
    FILTER_CHIP_GROUP_COLORS,
    FilterChipColor,
} from '@shared/constants';

import { hexToRgba } from './color.util';

/**
 * Resolves the palette key a filter group's chips are painted with.
 *
 * @param groupLabel - The chip's group label, e.g. `Age` or `Status`.
 * @returns The group's mapped key, or {@link FILTER_CHIP_DEFAULT_COLOR} when it has none.
 */
export function resolveFilterChipColor(groupLabel?: string): FilterChipColor {
    const key = groupLabel?.trim().toLowerCase();
    if (!key) return FILTER_CHIP_DEFAULT_COLOR;

    return FILTER_CHIP_GROUP_COLORS[key] ?? FILTER_CHIP_DEFAULT_COLOR;
}

/**
 * Base colour of a filter group's chips — their label text and border.
 *
 * @param groupLabel - The chip's group label.
 * @returns A hex colour.
 */
export function getFilterChipColor(groupLabel?: string): string {
    return FILTER_CHIP_COLORS[resolveFilterChipColor(groupLabel)];
}

/**
 * Background of a filter group's chips: the base colour at {@link FILTER_CHIP_BG_OPACITY}.
 *
 * @param groupLabel - The chip's group label.
 * @returns An `rgba()` colour.
 */
export function getFilterChipBackground(groupLabel?: string): string {
    return hexToRgba(getFilterChipColor(groupLabel), FILTER_CHIP_BG_OPACITY);
}
