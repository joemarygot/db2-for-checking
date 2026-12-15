import { SortFieldOption, SortOption } from './channel.interfaces';

/** Maximum number of filters to show as chips before collapsing into a popover */
export const MAX_VISIBLE_FILTERS: number = 5;

/** Default number of items per page in grid view */
export const GRID_ITEMS_PER_PAGE: number = 64;

/** Default number of items per page in list view */
export const LIST_ITEMS_PER_PAGE: number = 15;

/** Threshold for search term length before triggering server-size requests */
export const SEARCH_THRESHOLD: number = 3;

/**
 * Sort fields offered by the channel list UI, with the wording of each direction.
 *
 * @remarks
 * Direction wording is per field rather than shared: A-Z / Z-A reads wrong over dates, so
 * Date Created carries Newest / Oldest and leads with Newest, the order the design lists.
 * Shared by the Sort by dropdown and the active-filter chips so the two can't drift apart.
 */
export const SORT_OPTIONS: SortFieldOption[] = [
    {
        label: 'Name',
        value: 'channelName',
        directions: [
            { direction: 'asc', label: 'A-Z' },
            { direction: 'desc', label: 'Z-A' },
        ],
    },
    {
        label: 'Date Created',
        value: 'createdAt',
        directions: [
            { direction: 'desc', label: 'Newest first' },
            { direction: 'asc', label: 'Oldest first' },
        ],
    },
];

/**
 * Sort state with no field selected.
 *
 * @remarks
 * One field orders the list at a time, so every sort change is built by spreading this and
 * setting the single picked field — never mutate it in place.
 */
export const EMPTY_SORT_SETTINGS: Record<SortOption, 'asc' | 'desc' | null> = {
    channelName: null,
    createdAt: null,
    genre: null,
};

/** Order the list falls back to when no sort is chosen; hidden from the active-filter chips */
export const DEFAULT_SORT_SETTINGS: Record<SortOption, 'asc' | 'desc' | null> = {
    ...EMPTY_SORT_SETTINGS,
    createdAt: 'desc',
};

/** Default grid columns at the widest breakpoint */
export const CHANNEL_GALLERY_COLUMNS_MAX: number = 8;

/** Minimum tile width used by the responsive grid (matches skeleton min column) */
export const CHANNEL_THUMBNAIL_TILE_MIN_WIDTH_PX: number = 140;

/** Gap between channel grid tiles (matches the `gap` passed to `app-channel-gallery`) */
export const CHANNEL_GALLERY_GRID_GAP_PX: number = 12;

/**
 * Horizontal inset inside the gallery scroll panel: `p-5` on `.channel-gallery__content`
 * plus `p-1` on the grid, both sides, and the 8px scrollbar the panel reserves.
 */
export const CHANNEL_GALLERY_CONTENT_INSET_PX: number = 56;

/** Skeleton rows shown while the channel grid is loading (matches visible gallery rows) */
export const CHANNEL_GALLERY_SKELETON_ROWS: number = 3;

/**
 * @description Upper bound for column count from viewport width alone (mobile-first).
 * @param width - Container or viewport width in pixels
 * @returns Maximum sensible column count for the breakpoint
 */
export function getChannelGalleryColumnCap(width: number): number {
    if (width < 480) {
        return 1;
    }
    if (width < 640) {
        return 2;
    }
    if (width < 768) {
        return 3;
    }
    if (width < 1024) {
        return 4;
    }
    if (width < 1280) {
        return 5;
    }
    if (width < 1536) {
        return 6;
    }
    if (width < 1600) {
        return 7;
    }
    return CHANNEL_GALLERY_COLUMNS_MAX;
}

/**
 * @description Maps scroll-container width to gallery column count so tiles are not clipped.
 * Bounded by the breakpoint cap and by how many tiles fit at their minimum width.
 *
 * @remarks
 * There is deliberately no upper bound from the card's 221px design width. The tile carries
 * that as a `max-width`, so a column wider than the card leaves slack rather than stretching
 * it; treating 221px as the divisor only ever cost a column and left that slack as an
 * oversized gutter.
 *
 * @param containerWidth - Width of the channel grid scroll area in pixels
 * @returns Column count for the channel grid
 */
export function computeChannelGalleryColumns(containerWidth: number): number {
    if (!Number.isFinite(containerWidth) || containerWidth <= 0) {
        return 1;
    }

    const availableWidth = Math.max(0, containerWidth - CHANNEL_GALLERY_CONTENT_INSET_PX);
    const fitByMinWidth = Math.max(
        1,
        Math.floor(
            (availableWidth + CHANNEL_GALLERY_GRID_GAP_PX) /
                (CHANNEL_THUMBNAIL_TILE_MIN_WIDTH_PX + CHANNEL_GALLERY_GRID_GAP_PX),
        ),
    );
    const breakpointCap = getChannelGalleryColumnCap(containerWidth);

    return Math.max(1, Math.min(CHANNEL_GALLERY_COLUMNS_MAX, breakpointCap, fitByMinWidth));
}
