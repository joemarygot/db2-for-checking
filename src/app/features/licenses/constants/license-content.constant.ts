/**
 * Playlist contents pulled per request, both for the initial load and for every "Show More"
 * click after it.
 */
export const PLAYLIST_CONTENT_PAGE_SIZE: number = 20;

/** How long the searchbar waits after the last keystroke before searching, in milliseconds. */
export const PLAYLIST_CONTENT_SEARCH_DEBOUNCE_MS: number = 350;

/** Narrowest a Playlist Content card may get before the grid drops a column, in pixels. */
export const PLAYLIST_CARD_MIN_WIDTH: number = 150;

/** Gap between Playlist Content cards, in pixels. Matches the grid's `gap-2.5`. */
export const PLAYLIST_CARD_GAP: number = 10;

/** Fewest columns the Playlist Content grid lays its cards out in. */
export const PLAYLIST_GRID_MIN_COLUMNS: number = 2;

/** Most columns the Playlist Content grid lays its cards out in. */
export const PLAYLIST_GRID_MAX_COLUMNS: number = 9;

/** Key the Playlist Content card files its contents under while it shows every playlist of the screen at once. */
export const LICENSE_CONTENT_ALL_PLAYLISTS: string = 'all';

/** Width of the canvas the template zones are positioned on, in pixels. */
export const LICENSE_CONTENT_CANVAS_WIDTH: number = 1920;

/** Height of the canvas the template zones are positioned on, in pixels. */
export const LICENSE_CONTENT_CANVAS_HEIGHT: number = 1080;
