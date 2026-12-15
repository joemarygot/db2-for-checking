import { TableColumn, TableToolbarButton } from '@shared';
import { FilterOption } from '@shared/components/filter-dropdown/filter-dropdown.component';

import { DEALER_STATUS_BADGE_COLORS, SORTABLE } from './table.constant';

/** Page size sent as `limit` when fetching the dealer's hosts. */
export const SINGLE_DEALER_HOST_PAGE_SIZE: number = 10;

/** Placeholder of the Hosts tab search bar. */
export const SINGLE_DEALER_HOST_SEARCH_PLACEHOLDER =
    'Search Host Name, Address, City, State, & Postal Code';

/** Host fields the Hosts tab search matches against, sent as `searchFields`. */
export const SINGLE_DEALER_HOST_SEARCH_FIELDS: readonly string[] = [
    'hostLocationName',
    'addressLine1',
    'city',
    'state',
    'zip',
];

/** Fields requested from `GET /api/hosts` for the Hosts tab. */
export const SINGLE_DEALER_HOST_FIELDS: readonly string[] = [
    'hostLocationId',
    'hostLocationName',
    'addressLine1',
    'city',
    'state',
    'zip',
    'totalLicenses',
    'statusId',
];

/**
 * Hosts column `field` → the `sortBy` path `GET /api/hosts` orders by.
 *
 * @remarks `#` is deliberately absent: it is a row counter, not data.
 */
export const SINGLE_DEALER_HOST_SORT_FIELDS: Record<string, string> = {
    hostName: 'hostLocationName',
    address: 'addressLine1',
    city: 'city',
    state: 'state',
    postalCode: 'zip',
    licenseCount: 'totalLicenses',
    status: 'statusId',
};

/**
 * Sort applied to the dealer's hosts before the user touches a header.
 *
 * @remarks Points at a column that is not sortable, so clicking any sortable header is always a
 * visible change away from this baseline. Mirrors `LICENSE_DEFAULT_SORT`.
 */
export const SINGLE_DEALER_HOST_DEFAULT_SORT = { field: 'createdAt', order: 'desc' } as const;

/** Host status ids as stored on the host record. */
export const SINGLE_DEALER_HOST_ACTIVE_STATUS_ID: number = 1;

/** Column definitions for the single-dealer Hosts table. */
export const SINGLE_DEALER_HOST_TABLE_COLUMNS: TableColumn[] = [
    { field: 'hostName', header: 'Host Name', width: '260px', ...SORTABLE },
    { field: 'address', header: 'Address', width: '280px', titleCase: true, ...SORTABLE },
    { field: 'city', header: 'City', width: '160px', titleCase: true, ...SORTABLE },
    { field: 'state', header: 'State', width: '110px', noCapitalize: true, ...SORTABLE },
    { field: 'postalCode', header: 'Postal Code', width: '130px', ...SORTABLE },
    { field: 'licenseCount', header: 'License Count', width: '140px', ...SORTABLE },
    {
        field: 'status',
        header: 'Status',
        width: '120px',
        type: 'badge',
        colorMap: DEALER_STATUS_BADGE_COLORS,
        ...SORTABLE,
    },
];

/** Toolbar buttons of the Hosts tab. Export is UI only for now. */
export const SINGLE_DEALER_HOST_TOOLBAR_BUTTONS: TableToolbarButton[] = [
    { buttonName: 'Export', icon: 'export', variant: 'secondary' },
];

/** Leaf `id` of every Host Status filter option; its `value` is `all`, `active` or `inactive`. */
export const SINGLE_DEALER_HOST_STATUS_FILTER_ID: string = 'hostStatus';

/**
 * "Filter by" options of the single-dealer Hosts toolbar (NTV-517 UAC 6).
 *
 * @remarks One radio group that rests on "All" and starts expanded, like the playlist filters.
 * Selected options are marked in place, so give each dropdown its own copy.
 */
export const SINGLE_DEALER_HOST_STATUS_FILTER: FilterOption[] = [
    {
        label: 'Host Status',
        expanded: true,
        isRadio: true,
        children: [
            {
                label: 'All',
                value: 'all',
                id: SINGLE_DEALER_HOST_STATUS_FILTER_ID,
                checked: true,
                isDefault: true,
            },
            { label: 'Active', value: 'active', id: SINGLE_DEALER_HOST_STATUS_FILTER_ID },
            { label: 'Inactive', value: 'inactive', id: SINGLE_DEALER_HOST_STATUS_FILTER_ID },
        ],
    },
];
