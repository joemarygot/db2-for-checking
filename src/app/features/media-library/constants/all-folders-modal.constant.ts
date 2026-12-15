/**
 * This file contains the constants for the all folders ("Show More") modal
 */

/** Local Imports */
import { FolderMenuAction } from '../interfaces/folder-content-action.interface';
import { FolderAssetCountRange, FolderNameSortOption } from '../interfaces/folder-sort.interface';

/** Rows in a folder card's ellipsis menu, in display order. */
export const ALL_FOLDERS_MENU_ACTIONS: FolderMenuAction[] = [
    { id: 'rename', label: 'Rename', iconKey: 'pencil-edit' },
    { id: 'reassign', label: 'Reassign', iconKey: 'right-left' },
    { id: 'duplicate', label: 'Duplicate', iconKey: 'copy' },
    { id: 'delete', label: 'Delete', iconKey: 'trash', isDanger: true },
];

/** Name orders listed under Name in the modal's Sort by popup. */
export const ALL_FOLDERS_NAME_SORT_OPTIONS: FolderNameSortOption[] = [
    { direction: 'asc', label: 'A - Z' },
    { direction: 'desc', label: 'Z - A' },
];

/**
 * Asset-count brackets listed under Asset Count in the modal's Sort by popup.
 *
 * @remarks The last bracket is open-ended; its label is the design's wording.
 */
export const ALL_FOLDERS_ASSET_COUNT_RANGES: FolderAssetCountRange[] = [
    { id: '1-50', label: '1 - 50', min: 1, max: 50 },
    { id: '50-100', label: '50 - 100', min: 50, max: 100 },
    { id: '100-plus', label: '100 - 200 more', min: 100, max: null },
];

/** Width handed to the pantry modal. */
export const ALL_FOLDERS_MODAL_WIDTH: string = '750px';

/** Number of folders fetched per page inside the modal's own "Show More" pagination. */
export const ALL_FOLDERS_MODAL_PAGE_SIZE: number = 20;

/** Contents fetched per page once a folder is opened in the modal — four rows of seven. */
export const ALL_FOLDERS_CONTENTS_PAGE_SIZE: number = 28;

/** Idle time before the opened folder's search box queries the API. */
export const ALL_FOLDERS_CONTENTS_SEARCH_DEBOUNCE_MS: number = 400;
