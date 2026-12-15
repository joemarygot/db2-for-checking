import { FilterOption } from '@shared';

import type { UiCardMenuOption, UiScheduleLegendItem } from '@features/playlists/interfaces';

/** Schedule colour legend of the Media Contents header, in the order the design lists it. */
export const PLAYLIST_SCHEDULE_LEGEND: UiScheduleLegendItem[] = [
    { id: 'active', label: 'Active', tip: 'Playing now', tone: 'active' },
    {
        id: 'in-queue',
        label: 'In Queue',
        tip: 'Upcoming: its schedule has not started yet',
        tone: 'in-queue',
    },
    {
        id: 'expired',
        label: 'Expired',
        tip: 'Not playing: its schedule has ended',
        tone: 'expired',
    },
    {
        id: 'do-not-play',
        label: 'Do Not Play',
        tip: 'Not playing: it is set to Do Not Play',
        tone: 'do-not-play',
    },
    {
        id: 'default',
        label: 'Default Play',
        tip: 'No schedule set: plays during business hours',
        tone: 'default',
    },
];

/** Filter category ids emitted with each option so a selection can be routed to its filter. */
export const PLAYLIST_CONTENT_TYPE_FILTER_ID = 'contentType';
export const PLAYLIST_SCHEDULE_STATUS_FILTER_ID = 'scheduleStatus';

/**
 * "Filter by" options of the single playlist's Media Contents toolbar (NTV-440 UAC 3.b).
 *
 * @remarks
 * Two independently selectable radio categories; both can apply at once (AND). Each rests on
 * "All" and starts expanded. Selected options are marked in place, so give each dropdown its own
 * copy.
 */
export const PLAYLIST_FILTERS_GROUP: FilterOption[] = [
    {
        label: 'Content Type',
        expanded: true,
        isRadio: true,
        children: [
            {
                label: 'All',
                value: 'all',
                id: PLAYLIST_CONTENT_TYPE_FILTER_ID,
                checked: true,
                isDefault: true,
            },
            { label: 'Block', value: 'block', id: PLAYLIST_CONTENT_TYPE_FILTER_ID },
            { label: 'Image', value: 'image', id: PLAYLIST_CONTENT_TYPE_FILTER_ID },
            { label: 'Video', value: 'video', id: PLAYLIST_CONTENT_TYPE_FILTER_ID },
            { label: 'Widget', value: 'widget', id: PLAYLIST_CONTENT_TYPE_FILTER_ID },
        ],
    },
    {
        label: 'Content Schedule Status',
        expanded: true,
        isRadio: true,
        children: [
            {
                label: 'All',
                value: 'all',
                id: PLAYLIST_SCHEDULE_STATUS_FILTER_ID,
                checked: true,
                isDefault: true,
            },
            { label: 'Active', value: 'active', id: PLAYLIST_SCHEDULE_STATUS_FILTER_ID },
            { label: 'In Queue', value: 'in-queue', id: PLAYLIST_SCHEDULE_STATUS_FILTER_ID },
            { label: 'Expired', value: 'expired', id: PLAYLIST_SCHEDULE_STATUS_FILTER_ID },
            { label: 'Do Not Play', value: 'do-not-play', id: PLAYLIST_SCHEDULE_STATUS_FILTER_ID },
        ],
    },
];

/**
 * 3-dot menu of an Image or Video card, in grid and list view. Fullscreen is not here — it has its
 * own icon on the tile and in the list view's Actions column.
 */
export const SINGLE_CARD_MENU_OPTIONS: UiCardMenuOption[] = [
    { key: 'quick-move', label: 'Quick Move', icon: 'menu-retweet', tone: 'info' },
    { key: 'swap-content', label: 'Swap Content', icon: 'menu-right-left', tone: 'warning' },
    { key: 'settings', label: 'Settings', icon: 'menu-gear', tone: 'success' },
    { key: 'remove', label: 'Remove', icon: 'menu-x', tone: 'danger', divider: true },
];

/**
 * 3-dot menu of an empty playlist slot. Modify opens the asset picker to fill it; a slot has no
 * media yet, so it has no Settings or Swap Content.
 */
export const SLOT_CARD_MENU_OPTIONS: UiCardMenuOption[] = [
    { key: 'quick-move', label: 'Quick Move', icon: 'menu-retweet', tone: 'info' },
    { key: 'modify-slot', label: 'Configure', icon: 'menu-pen-to-square', tone: 'success' },
    { key: 'remove', label: 'Remove', icon: 'menu-x', tone: 'danger', divider: true },
];

/** Most slots the Add Slot modal adds at a time. */
export const PLAYLIST_SLOT_MAX_COUNT: number = 10;

/** Seconds an empty slot plays for, shown in the list view's Duration column. */
export const PLAYLIST_SLOT_DURATION_SECONDS: number = 20;

/** Name and label of an empty slot's card. */
export const PLAYLIST_SLOT_NAME: string = 'Slot';

/** Column headings of the Media Contents list view, between the checkbox and Actions columns. */
export const PLAYLIST_CONTENT_LIST_COLUMNS: readonly string[] = [
    'Thumbnail',
    'File Name',
    'File Type',
    'Duration',
    'Date Added',
    'Uploader',
];

/**
 * Sprite ids of the list view's Actions column fullscreen icon — the pantry tile's fullscreen
 * icons, copied into `icons-sprite.svg`: on when the content plays fullscreen, off otherwise.
 */
export const PLAYLIST_CONTENT_LIST_FULLSCREEN_ICONS = {
    on: 'fullscreen-on',
    off: 'fullscreen-off',
} as const;

/** 3-dot menu of a Block, in grid and list view. */
export const BLOCK_CARD_MENU_OPTIONS: UiCardMenuOption[] = [
    { key: 'edit', label: 'Edit', icon: 'menu-pen-to-square', tone: 'success' },
    { key: 'duplicate', label: 'Duplicate', icon: 'menu-copy', tone: 'warning' },
    { key: 'delete', label: 'Delete', icon: 'menu-trash', tone: 'danger', divider: true },
];

/** Drag data type the sidebar sets and the Media Contents container accepts on drop. */
export const PLAYLIST_LIBRARY_DRAG_TYPE = 'application/x-ntv-playlist-library-item';

/** Drag data type of a card of the Media Contents grid being moved to another position. */
export const PLAYLIST_CARD_DRAG_TYPE = 'application/x-ntv-playlist-card';

/**
 * Height the Playlists and Blocks tables are fixed to once they show a full page of rows, so
 * the table scrolls inside itself instead of stretching the page. Shorter lists size to their
 * rows (`auto`).
 */
export const PLAYLIST_TABLE_FIXED_HEIGHT: string = '600px';
