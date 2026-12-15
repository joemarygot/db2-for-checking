/** Local Imports */
import { GenreInfo } from '@features/channels/interfaces';

/**
 * Tunable inputs for {@link fitGenresToRow}.
 */
export interface GenreRowFitConfig {
    /** Gap between pills, in px */
    rowGapPx: number;
    /** Estimated width of the trailing "+N More" badge, in px */
    moreButtonWidthPx: number;
    /** How many genres to show before the row's width has been measured (first paint) */
    fallbackVisibleCount: number;
}

/**
 * Greedily fits as many genre pills as will fit on one line of `rowWidthPx`, reserving room for
 * a trailing "+N More" badge whenever genres remain after the current one. Shared by every step
 * with a single-line genre row, so the fitting math lives in one place.
 *
 * @param genres - Ordered genres to lay out.
 * @param rowWidthPx - Measured width of the row in px, or `0`/negative before it's known.
 * @param getPillWidth - Resolves a pill's width in px; prefer a real measurement over an estimate.
 * @param config - Layout constants (gap, badge width, fallback count).
 * @returns Genres that fit on the line, and the remainder that overflow into "+N More".
 */
export function fitGenresToRow(
    genres: GenreInfo[],
    rowWidthPx: number,
    getPillWidth: (genre: GenreInfo, index: number) => number,
    config: GenreRowFitConfig,
): { visible: GenreInfo[]; overflow: GenreInfo[] } {
    if (genres.length === 0) return { visible: [], overflow: [] };

    if (rowWidthPx <= 0) {
        return {
            visible: genres.slice(0, config.fallbackVisibleCount),
            overflow: genres.slice(config.fallbackVisibleCount),
        };
    }

    const visible: GenreInfo[] = [];
    const overflow: GenreInfo[] = [];
    let usedWidth = 0;

    for (let index = 0; index < genres.length; index += 1) {
        const genre = genres[index];
        const pillWidth = getPillWidth(genre, index);
        const gapWidth = visible.length > 0 ? config.rowGapPx : 0;
        const hasMoreItems = index < genres.length - 1;
        const moreButtonWidth = hasMoreItems ? config.moreButtonWidthPx : 0;

        if (usedWidth + gapWidth + pillWidth + moreButtonWidth <= rowWidthPx) {
            visible.push(genre);
            usedWidth += gapWidth + pillWidth;
            continue;
        }

        overflow.push(...genres.slice(index));
        break;
    }

    return { visible, overflow };
}

/**
 * Character-count fallback for a pill's width, used only until a real measurement is available
 * (first paint, or a genre not yet present in the measured set).
 *
 * @param label - The pill's display text.
 * @param charWidthPx - Estimated px per character.
 * @param paddingPx - Horizontal padding added on top of the character estimate.
 * @param minWidthPx - Floor under the estimate, for very short labels.
 * @returns Estimated pill width in px.
 */
export function estimateGenrePillWidth(
    label: string,
    charWidthPx: number,
    paddingPx: number,
    minWidthPx: number,
): number {
    return Math.max(label.length * charWidthPx + paddingPx, minWidthPx);
}
