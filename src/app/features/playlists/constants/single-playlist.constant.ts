/** Third Party Imports */
import { ErrorStateConfig } from '@ntv360/component-pantry';

/** Local Imports */
import { FilterOption, TableColumn } from '@shared';
import { PlaylistScreenSortField } from '../interfaces';

/** Page the not-found state's Go Back button opens */
export const SINGLE_PLAYLIST_BACK_PATH: string = '/playlists';

/** Page the not-found state's Go Home button opens */
export const SINGLE_PLAYLIST_HOME_PATH: string = '/dashboard';

/**
 * Copy for the fullscreen not-found state, passed through `[config]` so the title is not
 * overridden by the library's generic "Page Not Found" default.
 */
export const SINGLE_PLAYLIST_NOT_FOUND_STATE: ErrorStateConfig = {
    type: '404',
    title: 'Playlist Not Found',
    message: 'This playlist is no longer available. It may have been deleted.',
};

/** Tooltip on Push Updates while the playlist has no licenses to push to */
export const PLAYLIST_NO_LICENSES_TOOLTIP: string = 'No licenses assigned to this playlist yet.';

/** Title of the Push Updates confirmation */
export const PUSH_UPDATES_MODAL_TITLE: string = 'Push Updates to Licenses?';

/** Push confirmation message; `{target}` is replaced with the licenses and hosts it reaches */
export const PUSH_UPDATES_MODAL_MESSAGE: string =
    'You are about to push playlist updates to {target}. You can track each license in Push Status.';

/** Label of the Push Updates confirmation's confirm button */
export const PUSH_UPDATES_CONFIRM_TEXT: string = 'Push Updates';

/** Toolbar search placeholder, naming the fields the hosts and screens endpoints search */
export const PLAYLIST_SCREENS_SEARCH_PLACEHOLDER: string = 'Search Screen Name, Host, or License';

/** Screen types offered in Filter by */
export const PLAYLIST_SCREEN_TYPES: readonly string[] = ['Ad', 'Menu', 'Closed'];

/** Template names offered in Filter by */
export const PLAYLIST_SCREEN_TEMPLATES: readonly string[] = [
    'NCT Standard Template',
    'Standard Template V2',
    '1920x360',
    '4K FS Template',
    'Mainshow with Banner',
    'Mainshow with Banner V2',
    'Fullscreen',
];

/** Filter by groups for the list view; display-only until filtering is in scope */
export const PLAYLIST_SCREENS_FILTER_GROUPS: FilterOption[] = [
    {
        label: 'Type',
        children: PLAYLIST_SCREEN_TYPES.map((type) => ({ label: type, value: type })),
    },
    {
        label: 'Template',
        children: PLAYLIST_SCREEN_TEMPLATES.map((template) => ({
            label: template,
            value: template,
        })),
    },
];

/** Columns the Assigned Screens table sorts by */
export const PLAYLIST_SCREEN_SORT_FIELDS: readonly PlaylistScreenSortField[] = [
    'screenName',
    'dealer',
    'host',
    'licenseKey',
    'type',
    'template',
];

/** API `sortBy` key per sortable Assigned Screens column */
export const PLAYLIST_SCREEN_SORT_KEYS: Readonly<Record<PlaylistScreenSortField, string>> = {
    screenName: 'screenName',
    dealer: 'dealer',
    host: 'host',
    licenseKey: 'license',
    type: 'type',
    template: 'template',
};

/** Rows added to the Assigned Screens table per Show More */
export const SCREENS_TABLE_PAGE_SIZE: number = 15;

/** Hosts added to the grid view's hosts panel per Show More */
export const SCREENS_HOSTS_PAGE_SIZE: number = 10;

/** Minimum visible data columns in Column Visibility; the checkbox and # columns don't count */
export const SCREENS_TABLE_MIN_VISIBLE_COLUMNS: number = 5;

/** Gives a column the header sort arrow; `'date'` routes pantry to its sort-only branch */
export const PLAYLIST_SCREEN_SORTABLE_COLUMN: Pick<TableColumn, 'filter' | 'filterType'> = {
    filter: true,
    filterType: 'date',
};

/** Assigned Licenses columns; checkbox and # come from `hasCheckBox` / `hasIndex` */
export const PLAYLIST_SCREENS_COLUMNS: TableColumn[] = [
    {
        field: 'licenseKey',
        header: 'License',
        width: '320px',
        hasRedirect: true,
        ...PLAYLIST_SCREEN_SORTABLE_COLUMN,
    },
    { field: 'licenseStatus', header: 'Status', width: '100px' },
    {
        field: 'screenName',
        header: 'Screen Name',
        width: '160px',
        hasRedirect: true,
        ...PLAYLIST_SCREEN_SORTABLE_COLUMN,
    },
    {
        field: 'dealer',
        header: 'Dealer',
        width: '140px',
        hasRedirect: true,
        ...PLAYLIST_SCREEN_SORTABLE_COLUMN,
    },
    {
        field: 'host',
        header: 'Host',
        width: '140px',
        hasRedirect: true,
        ...PLAYLIST_SCREEN_SORTABLE_COLUMN,
    },
    { field: 'type', header: 'Type', width: '100px', ...PLAYLIST_SCREEN_SORTABLE_COLUMN },
    { field: 'template', header: 'Template', width: '180px', ...PLAYLIST_SCREEN_SORTABLE_COLUMN },
    { field: 'createdBy', header: 'Created By', width: '140px' },
];
