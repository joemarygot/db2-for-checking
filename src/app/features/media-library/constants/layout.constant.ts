/**
 * This file contains the layout constants for the media library feature
 */

import { SortOrder, TableColumn } from '@shared';
import { COLORS } from '@shared/constants';
import {
    ActiveFilterTagLabels,
    FolderContentMenuColors,
    FolderPreviewDetail,
    MediaDetail,
    MediaLibraryButtons,
    MediaTypeFilterOption,
    ModalNavIcon,
    TechnicalDetail,
} from '../interfaces';

/** Folder preview panel details, as rows of two fields. */
export const FOLDER_PREVIEW_DETAIL_ROWS: FolderPreviewDetail[][] = [
    [
        { label: 'Assigned Host', key: 'assignedHost' },
        { label: 'Assigned Advertiser', key: 'assignedAdvertiser' },
    ],
    [
        { label: 'Date Created', key: 'dateCreated', isDate: true },
        { label: 'Date Modified', key: 'dateModified', isDate: true },
    ],
];

/**
 * Row colors for the folder content actions menu.
 *
 * @remarks
 * Bound inline per action rather than through the pantry's `--action-*-color` custom properties,
 * which are namespaced per build and do not resolve from this feature's stylesheet.
 */
export const FOLDER_CONTENT_MENU_COLORS: FolderContentMenuColors = {
    icon: '#d10334',
    label: '#091635',
} as const;

/** Number of folders fetched for the collapsed Folders section's first page. */
export const FOLDERS_SECTION_LIMIT: number = 10;

/** Number of folders fetched for the "Show More" (All Folders) modal and Move Files picker. */
export const FOLDERS_MODAL_LIMIT: number = 100;

/** Idle time after the user stops typing before a media library search box queries the API. */
export const MEDIA_LIBRARY_SEARCH_DEBOUNCE_MS: number = 500;

/** Number of skeleton tiles rendered while the Media Contents grid loads (4 rows of 10). */
export const MEDIA_LIBRARY_SKELETON_COUNT: number = 40;

/** Longest search term shown in its active filter chip before it is cut with an ellipsis. */
export const SEARCH_FILTER_TAG_MAX_LENGTH: number = 20;

/** Prefixes of the active filter chips, rendered as `Prefix: value`. */
export const ACTIVE_FILTER_TAG_LABELS: ActiveFilterTagLabels = {
    sort: 'Sort',
    mediaType: 'Media Type',
    view: 'View',
    search: 'Search',
    dealer: 'Dealer',
    host: 'Host',
    advertiser: 'Advertiser',
};

/** Display names of each sort order, shared by the sort button and its filter chip. */
export const SORT_ORDER_LABELS: Record<SortOrder, string> = {
    [SortOrder.ASC]: 'Ascending',
    [SortOrder.DESC]: 'Descending',
};

/** Id of the Media Type group in the Filter by dropdown. */
export const MEDIA_TYPE_GROUP_ID: string = 'media-type';

/** Id of the View group (Media Library or Archives) in the Filter by dropdown. */
export const VIEW_GROUP_ID: string = 'view';

/** Id of the View group's default row, the Media Library. */
export const VIEW_LIBRARY_OPTION_ID: string = 'library';

/** Id of the View group's Archives row. */
export const VIEW_ARCHIVES_OPTION_ID: string = 'archives';

/** Label of the View group's default row. */
export const VIEW_LIBRARY_LABEL: string = 'Media Library';

/** Label of the View group's Archives row, also the text of its filter chip. */
export const VIEW_ARCHIVES_LABEL: string = 'Archives';

/** Idle time after the last Media Type checkbox click before the filter queries the API. */
export const MEDIA_TYPE_FILTER_DEBOUNCE_MS: number = 500;

/** Playlists fetched per content when the delete confirmation lists where it is used. */
export const DELETE_PLAYLIST_LOOKUP_LIMIT: number = 100;

/** How long a delete success modal stays open before closing on its own. */
export const DELETE_SUCCESS_MODAL_MS: number = 2000;

/** How long the folder created success modal stays open before closing on its own. */
export const CREATE_FOLDER_SUCCESS_MODAL_MS: number = 2000;

/** Number of contents shown per page inside the folder preview panel's grid. */
export const FOLDER_CONTENTS_PAGE_SIZE: number = 19;

/** Idle time before the rename modal checks a typed name against existing contents. */
export const CONTENT_NAME_CHECK_DEBOUNCE_MS: number = 400;

/** Options listed in the Media Type filter dropdown. */
export const MEDIA_TYPE_FILTER_OPTIONS: MediaTypeFilterOption[] = [
    { label: 'Images', value: 'images' },
    { label: 'Videos', value: 'videos' },
    { label: 'Widgets', value: 'feeds' },
];

/** Media Library Table Columns */
export const MEDIA_LIBRARY_TABLE_COLUMNS: TableColumn[] = [
    { field: 'thumbnail', header: 'Thumbnail', width: '120px', type: 'image' },
    {
        field: 'fileName',
        header: 'File Name',
        width: '150px',
        hasRedirect: true,
    },
    {
        field: 'tag',
        header: 'Tag',
        width: '250px',
        type: 'status-copy',
        hasRedirect: true,
    },
    { field: 'size', header: 'Size', width: '200px' },
    { field: 'createdAt', header: 'Upload Date', width: '200px' },
    { field: 'ownerName', header: 'Uploader', width: '200px' },
    {
        field: 'actions',
        header: 'Actions',
        width: '150px',
        type: 'actions',
        actions: [
            { icon: 'eye', name: 'viewDetails', color: COLORS.primary, size: 20 },
            { icon: 'pencil-box', name: 'Edit', color: COLORS.primary, size: 14 },
            { icon: 'copy', name: 'Copy', color: COLORS.primary, size: 20 },
            { icon: 'download', name: 'Download', color: COLORS.primary, size: 20 },
            {
                icon: 'outline-trash',
                name: 'Delete',
                color: COLORS.danger,
                hightlighLabel: true,
                size: 20,
            },
        ],
    },
];

/** Media Details Modal Left Section */
export const MEDIA_DETAILS_LEFT: MediaDetail[] = [
    { label: 'Name', key: 'name' },
    {
        label: 'Uploaded at',
        key: 'createdAt',
        pipe: 'date',
        pipeFormat: 'M/d/yyyy h:mm:ss a',
    },
];

/** Media Details Modal Right Section */
export const MEDIA_DETAILS_RIGHT: TechnicalDetail[] = [
    { label: 'Duration', key: 'duration', icon: 'duration' },
    { label: 'File Size', key: 'size', icon: 'file-size', fallback: 'N/A' },
    { label: 'Frequency', key: 'frequency', icon: 'duration', fallback: '0' },
    {
        label: 'Published By',
        key: 'ownerName',
        icon: 'publisher',
        fallback: 'Ncompasstv',
    },
];

/** Media Details Modal Navigation Icons */
export const MODAL_NAV_ICONS: ModalNavIcon[] = [
    { icon: 'new-tab-bold', action: 'view' },
    { icon: 'lock' },
    { icon: 'settings' },
    { icon: 'outline-trash', action: 'delete', color: 'red' },
    { icon: 'chevron-right', action: 'prev', rotate: 180, checkDisabled: 'isFirst' },
    { icon: 'chevron-right', action: 'next', checkDisabled: 'isLast' },
];

/**
 * Media Library buttons constants
 * - label - The button label
 * - icon - Reference to the sprite file icon
 * - action - The function to invoke when this button is clicked - Must match the function name in your consuming .ts file
 * - variant - The button variant. Please make sure you set the variant based on the button variant. See showcase or storybook */
export const MEDIA_LIBRARY_BUTTONS: MediaLibraryButtons = {
    leftControls: [
        {
            label: 'Filter by Network',
            icon: 'network-wired',
            action: 'onOpenFilterByUserModal',
            variant: 'secondary',
            width: 13,
            height: 14,
        },
        {
            id: 'sort-button',
            label: 'Ascending',
            icon: 'sort',
            action: 'onSortContents',
            variant: 'secondary',
            width: 14,
            height: 14,
        },
    ],
    rightControls: [
        {
            label: 'Bulk Add',
            icon: 'bulk-move',
            action: 'onBulkMove',
            variant: 'primary',
            width: 14,
            height: 14,
        },
        {
            label: 'Bulk Restore',
            icon: 'restore',
            action: 'onBulkRestore',
            variant: 'primary',
            width: 14,
            height: 14,
        },
        {
            label: 'Bulk Delete',
            icon: 'delete',
            action: 'onBulkDelete',
            variant: 'primary',
            width: 14,
            height: 14,
        },
    ],
    viewControls: [
        {
            icon: 'grid-view',
            action: 'grid',
        },
        {
            icon: 'list-view',
            action: 'list',
        },
    ],
};
