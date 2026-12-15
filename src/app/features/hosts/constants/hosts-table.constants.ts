import { FilterOption } from '@shared/components/filter-dropdown/filter-dropdown.component';
import { COLORS } from '@shared/constants';
import { TableColumn, TableTag } from '@shared/interfaces';
import {
    DeleteHostErrorCopy,
    DeleteHostModalCopy,
    DeleteHostSuccessCopy,
    HostGraphSkeletonColumn,
    HostTableStatus,
} from '../interface';

/**
 * Leading rail colour per host status.
 */
export const HOST_STATUS_ACCENT_COLORS: Record<HostTableStatus, string> = {
    active: '#3ADB30',
    inactive: '#E73535',
};

/** Legend shown beside the hosts table title. */
export const HOST_STATUS_TAGS: TableTag[] = [
    { label: 'Active', color: HOST_STATUS_ACCENT_COLORS.active },
    { label: 'Inactive', color: HOST_STATUS_ACCENT_COLORS.inactive },
];

/** Host analytics graph series, in legend/colour order — also the keys of each data point. */
export const HOST_GRAPH_SERIES: [string, string] = ['Total Host', 'New Host'];

/** Host analytics graph line colours, matching {@link HOST_GRAPH_SERIES} (Figma 4131:115937). */
export const HOST_GRAPH_COLORS: [string, string] = ['#3ADB30', '#008FFB'];

/** Y-axis tick count on the host analytics graph. */
export const HOST_GRAPH_Y_TICKS: number = 20;

/** ntv-graph's month keys, indexed 0 = January — what its Month dropdown emits and accepts. */
export const GRAPH_MONTH_KEYS: readonly string[] = [
    'jan',
    'feb',
    'mar',
    'apr',
    'may',
    'jun',
    'jul',
    'aug',
    'sep',
    'oct',
    'nov',
    'dec',
];

/**
 * Copy for the delete-host confirmation (Figma 2168:19327) — shared by the row Delete and Edit
 * Host's Delete. `message` is `innerHTML`: the bold "Host" and the red irreversible note.
 */
export const DELETE_HOST_MODAL_COPY: DeleteHostModalCopy = {
    title: 'Warning!',
    message:
        'Are you sure you want to delete the selected <b>Host</b> and its contents?<br>' +
        '<span class="confirmation-modal__note">NOTE: This action is irreversible</span>',
    confirmText: 'Delete',
    pendingConfirmText: 'Deleting…',
    cancelText: 'Cancel',
} as const;

/** Minimum time the delete confirmation's Delete button shows its spinner, in ms. */
export const DELETE_HOST_MIN_LOADING_MS: number = 600;

/** Copy for the success modal shown once a host is deleted (Figma 2168:19328). */
export const DELETE_HOST_SUCCESS_COPY: DeleteHostSuccessCopy = {
    title: 'Host has been deleted',
    confirmText: 'Ok',
} as const;

/** Copy for the toast raised when a host delete fails. */
export const DELETE_HOST_ERROR_COPY: DeleteHostErrorCopy = {
    title: 'Delete failed',
    fallbackMessage: 'The host could not be deleted. Please try again.',
} as const;

/**
 * Host fields the table search matches against (`searchFields` on `GET /api/hosts`) — Host Name,
 * Address, City and Postal Code. `tags` is rejected by the API ("Invalid searchFields: tags"), so
 * #Tag search waits on backend support.
 */
export const HOST_SEARCH_FIELDS: readonly string[] = [
    'hostLocationName',
    'addressLine1',
    'city',
    'zip',
];

/**
 * Graph skeleton columns used before any analytics data exists (first load) — a neutral 12-month
 * rising Total Host with small New Host bars. Heights are % of the plot.
 */
export const HOST_GRAPH_SKELETON_DEFAULT: readonly HostGraphSkeletonColumn[] = [
    { total: 45, new: 10 },
    { total: 50, new: 14 },
    { total: 56, new: 22 },
    { total: 61, new: 18 },
    { total: 64, new: 12 },
    { total: 70, new: 20 },
    { total: 76, new: 20 },
    { total: 80, new: 10 },
    { total: 83, new: 8 },
    { total: 86, new: 6 },
    { total: 90, new: 12 },
    { total: 94, new: 9 },
];

/** Smallest skeleton bar height (% of the plot), so zero/near-zero values still read as a bar. */
export const HOST_GRAPH_SKELETON_MIN_BAR: number = 4;

/** How many hosts the analytics panel's "Top Hosts" card lists. */
export const TOP_HOSTS_LIMIT: number = 10;

/**
 * Minimum checked entries in the hosts table's Column Visibility panel: 5 data columns plus
 * the always-on Actions entry, which pantry lists and counts toward the floor.
 */
export const HOSTS_TABLE_MIN_VISIBLE_COLUMNS: number = 6;

/** Filter groups shown in the hosts table's "Filter by" dropdown */
export const HOST_FILTER_OPTIONS: FilterOption[] = [
    {
        label: 'Total Licenses',
        expanded: false,
        isRadio: true,
        children: [
            { label: '0-5 licenses', checked: false, value: 'licenses_0_5', id: 'totalLicenses' },
            { label: '6-10 licenses', checked: false, value: 'licenses_6_10', id: 'totalLicenses' },
            {
                label: '11 and above licenses',
                checked: false,
                value: 'licenses_11_plus',
                id: 'totalLicenses',
            },
        ],
    },
    {
        label: 'Age',
        expanded: false,
        isRadio: true,
        children: [
            { label: '0-3 months', checked: false, value: 'months_0_3', id: 'age' },
            { label: '4-9 months', checked: false, value: 'months_4_9', id: 'age' },
            { label: 'Above 10 months', checked: false, value: 'months_10_plus', id: 'age' },
        ],
    },
];

/**
 * The columns for the hosts table.
 */
export const HOSTS_COLUMNS: TableColumn[] = [
    {
        field: 'hostName',
        header: 'Host Name',
        width: '305px',
        hasRedirect: true,
        noCapitalize: true,
    },
    {
        field: 'dealerName',
        header: 'Dealer Name',
        width: '185px',
        hasRedirect: true,
        noCapitalize: true,
    },

    { field: 'address', header: 'Address', width: '240px', titleCase: true },
    { field: 'city', header: 'City', width: '150px', titleCase: true },

    { field: 'state', header: 'State', width: '130px', noCapitalize: true },
    { field: 'postalCode', header: 'Postal Code', width: '130px' },
    // `noCapitalize` keeps the API's casing (e.g. "US/Central") instead of the table's sentence case
    { field: 'timezone', header: 'Timezone', width: '150px', noCapitalize: true },
    { field: 'totalLicenses', header: 'Total Licenses', width: '130px' },
    {
        field: 'actions',
        header: 'Actions',
        type: 'actions',
        width: '95px',
        minWidth: '95px',
        actions: [
            {
                name: 'edit',
                icon: 'pencil-box',
                size: 13,
                hightlighLabel: true,
                color: COLORS.information,
            },
            {
                name: 'delete',
                icon: 'delete',
                size: 13,
                hightlighLabel: true,
                color: COLORS.danger,
            },
        ],
    },
];

/** Milliseconds to wait after the analytics panel starts opening before its data loads. */
export const ANALYTICS_OPEN_DELAY_MS: number = 450;
