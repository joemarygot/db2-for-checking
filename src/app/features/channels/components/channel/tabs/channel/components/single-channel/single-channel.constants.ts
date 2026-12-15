/**
 * Number of grid columns rendered for the content thumbnail grid.
 *
 * @remarks
 * Matches the design's eight-across row at the 150px tile. The component's SCSS re-declares the
 * pantry grid as `auto-fill` so narrower viewports drop columns on their own; this count only
 * still drives the skeleton grid.
 */
export const CONTENT_GRID_COLUMNS: number = 8;

/** Number of skeleton tiles rendered while content is loading */
export const CONTENT_GRID_SKELETON_COUNT: number = 16;

/** Page size for the `GET /api/channel-contents` read backing the grid and list */
export const CONTENT_PAGE_LIMIT: number = 32;

/** In-channel duration, in seconds, given to an added image (or any item with no duration) */
export const DEFAULT_ADDED_CONTENT_DURATION: number = 20;

/** Max characters of the channel description shown in the page header */
export const HEADER_DESCRIPTION_MAX_LENGTH: number = 255;

/**
 * `limit` sent when Reorder fetches every content item in one request.
 *
 * @remarks
 * Reorder mode ignores the active search/media-type filter (per the design, it works on the
 * channel's whole content set, not a filtered subset) — so `totalContentsCount` at click time may
 * itself be a filtered count, too small to cover the unfiltered total. A generous flat ceiling
 * avoids under-fetching without a second round trip just to learn the true unfiltered count.
 */
export const REORDER_FETCH_LIMIT: number = 2000;

/** Route a preview item's "open" action targets, opened in a new tab */
export const CONTENT_DETAIL_ROUTE = (contentId: string): string => `/channel-library/${contentId}`;

/** Genre tag palette — Figma `Other Color/Hot Pink` 050 / 600, used as a fallback when a genre carries no color of its own */
export const GENRE_TAG_COLORS = {
    TEXT: '#A53383',
    BACKGROUND: '#F9F1F7',
} as const;
