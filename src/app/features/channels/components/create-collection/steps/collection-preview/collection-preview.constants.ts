/** Maximum length of a collection name */
export const COLLECTION_NAME_MAX_LENGTH: number = 80;

/** Hover time before the full-name tooltip shows, so it doesn't pop up as the pointer passes over */
export const CHANNEL_NAME_TOOLTIP_DELAY_MS: number = 700;

/** Shown under the name field when Create was waiting on a name check that failed */
export const NAME_CHECK_FAILED_MESSAGE: string = "Couldn't check the name. Try again.";

/** Outcome of checking the name when Create is clicked */
export type NameCheckOutcome = 'available' | 'taken' | 'invalid' | 'failed' | 'cancelled';

/** Delay after the user stops typing before the duplicate-name check fires */
export const COLLECTION_NAME_CHECK_DEBOUNCE_MS: number = 400;

/** Shortest time the duplicate-name check stays on screen, so a fast reply doesn't flicker */
export const COLLECTION_NAME_CHECK_MIN_MS: number = 500;

/** Lowest position a new collection may take */
export const MIN_COLLECTION_POSITION: number = 1;

/**
 * Layout constants used to fit genre pills into the details panel's genre row.
 *
 * @remarks
 * `GENRE_CHAR_WIDTH_PX` and `GENRE_PILL_PADDING_PX` approximate a rendered `.genre-pill`
 * (`text-[10px] font-bold`, `px-2.5` → 10px left/right → `GENRE_PILL_PADDING_PX: 20`). The
 * previous `8`/`18` values over-estimated every pill's width — same root cause as the genre-row
 * truncation QA flagged on the create-channel preview's "Preview Content" step — so the row
 * truncated to "+N more" before it was actually full, leaving unused space to its right. Still
 * an estimate, not a DOM measurement.
 */
export const GENRE_LAYOUT_CONSTANTS = {
    /** Genres shown before the row's width has been measured */
    MAX_VISIBLE_GENRES: 3,
    /** Gap between genre pills in px */
    GENRE_GAP_PX: 4,
    /** Approximate width of the "+N more" button in px */
    GENRE_MORE_BTN_WIDTH_PX: 68,
    /** Approximate width per character in px, used to estimate a pill's width */
    GENRE_CHAR_WIDTH_PX: 6,
    /** Horizontal padding per pill in px */
    GENRE_PILL_PADDING_PX: 20,
} as const;

/** Columns rendered by the preview tile grid */
export const PREVIEW_COLUMNS = 6;

/** Gap between preview tiles */
export const PREVIEW_GALLERY_GAP = '12px';

/** Fallback pill background when a genre carries no color */
export const GENRE_FALLBACK_BACKGROUND = '#6B7280';

/** Fallback pill text color when a genre carries no color */
export const GENRE_FALLBACK_TEXT = '#FFFFFF';
