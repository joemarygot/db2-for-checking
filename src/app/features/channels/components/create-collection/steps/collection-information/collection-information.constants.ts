/**
 * Most channel thumbnails to fit in a row.
 *
 * @remarks A ceiling, not a fixed count: the gallery grid clamps it down per breakpoint. Tile
 * dimensions are deliberately absent — passing an explicit width and height puts the pantry
 * gallery into its fixed-size branch, which opts the grid out of responsive sizing entirely.
 */
export const CHANNELS_PER_ROW: number = 8;

/** Gap between gallery items (matches the Create Channel library) */
export const GALLERY_GAP: string = '12px';

/** Rows of skeleton tiles rendered while the first page loads */
export const SKELETON_ROW_COUNT: number = 3;

/** Total skeleton tiles rendered while the first page loads */
export const SKELETON_COUNT: number = CHANNELS_PER_ROW * SKELETON_ROW_COUNT;

/** Channels fetched per page */
export const CHANNELS_PAGE_SIZE: number = 56;

/** Debounce applied to the channel search field */
export const SEARCH_DEBOUNCE_MS: number = 500;

/** Shortest search term the backend is queried with */
export const MIN_SEARCH_LENGTH: number = 3;
