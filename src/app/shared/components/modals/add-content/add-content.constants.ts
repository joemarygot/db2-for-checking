/** Page size for the `GET /api/channel-library` read backing the picker grid (channel-library source) */
export const CHANNEL_LIBRARY_PAGE_LIMIT: number = 30;

/** Number of grid columns rendered for the picker's thumbnail grid (channel-library source) */
export const CHANNEL_LIBRARY_GRID_COLUMNS: number = 5;

/** Number of skeleton tiles rendered while the picker's content is loading (channel-library source) */
export const CHANNEL_LIBRARY_GRID_SKELETON_COUNT: number = 15;

/** Skeleton tile indexes while the picker's first page loads */
export const CHANNEL_LIBRARY_SKELETON_TILES: number[] = Array.from(
    { length: CHANNEL_LIBRARY_GRID_SKELETON_COUNT },
    (_, index) => index,
);

/** Skeleton tile indexes while the picker's next page loads, one row */
export const CHANNEL_LIBRARY_LOAD_MORE_TILES: number[] = Array.from(
    { length: CHANNEL_LIBRARY_GRID_COLUMNS },
    (_, index) => index,
);

/** How close to the bottom (px) of the picker grid triggers the next page (channel-library source) */
export const INFINITE_SCROLL_THRESHOLD_PX: number = 200;

/** Floor (ms) so the infinite-scroll loader stays visible even on a fast page fetch */
export const INFINITE_SCROLL_MIN_LOADING_MS: number = 2000;

/** Width handed to the NTV wordmark loader shown while the next page fetches */
export const INFINITE_SCROLL_LOADER_SIZE: string = '120px';

/**
 * How long (ms) the modal animates out before it actually closes — keep in step with the
 * `add-content-*-out` keyframes' duration in `add-content.component.scss`.
 */
export const ADD_CONTENT_LEAVE_MS: number = 200;
