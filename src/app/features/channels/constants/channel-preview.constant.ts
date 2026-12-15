/**
 * Common time and size constants
 */
export const CHANNEL_PREVIEW_CONSTANTS = {
    DEFAULT_APP_DURATION: 20,
    /** Minimum allowed duration for image content in seconds (duration footer applies to images only) */
    MIN_IMAGE_DURATION: 5,
    /** Maximum allowed duration for image content in seconds */
    MAX_IMAGE_DURATION: 999,
    BYTE_MULTIPLIER: 1024,
    FILE_SIZES: ['Bytes', 'KB', 'MB', 'GB'],
} as const;

/**
 * Layout constants for the single-line genre row and overflow popover.
 *
 * @remarks
 * `CHAR_WIDTH_PX` and `PILL_PADDING_PX` approximate a rendered `ntv-tag` (`ThumbnailTag`) pill
 * at `size="md"`, whose own styles are `font-size:10px` (600 weight) and `padding:.25rem .5rem`
 * (8px left/right → `PILL_PADDING_PX: 16`). The previous `8`/`18` values over-estimated every
 * pill's width, so the fitting loop in `computeGenreRowDisplay` truncated to a "+N More" badge
 * well before the row was actually full, leaving unused space to its right (flagged by QA on the
 * Preview Content step). This is still an estimate, not a DOM measurement, so it can drift if the tag's own styling
 * changes — re-derive from `ThumbnailTag`'s compiled CSS if the gap reappears.
 */
export const GENRE_LAYOUT_CONSTANTS = {
    FALLBACK_VISIBLE_GENRES: 3,
    ROW_GAP_PX: 6,
    MORE_BUTTON_WIDTH_PX: 86,
    CHAR_WIDTH_PX: 6,
    PILL_PADDING_PX: 16,
    MIN_PILL_WIDTH_PX: 48,
} as const;
