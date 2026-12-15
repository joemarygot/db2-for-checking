/** Shared Imports */
import { TableColumn, TableToolbarButton } from '@shared';
import { COLORS } from '@shared/constants/colors.constant';

/** Advertisers loaded per page. */
export const DEALER_ADVERTISER_PAGE_SIZE: number = 10;

/** Placeholder of the Advertisers tab search bar. */
export const DEALER_ADVERTISER_SEARCH_PLACEHOLDER = 'Search Advertiser Name or Alias';

/** Advertiser fields the search matches against. */
export const DEALER_ADVERTISER_SEARCH_FIELDS: readonly string[] = ['businessName', 'alias'];

/** Toolbar buttons of the Advertisers tab. */
export const DEALER_ADVERTISER_TOOLBAR_BUTTONS: TableToolbarButton[] = [
    { buttonName: 'Export', icon: 'export', variant: 'secondary' },
];

/** Column definitions of the single dealer Advertisers table. */
export const DEALER_ADVERTISER_COLUMNS: TableColumn[] = [
    { field: 'advertiserName', header: 'Advertiser Name', width: '240px', noCapitalize: true },
    { field: 'totalAssets', header: 'Total Assets', width: '120px' },
    { field: 'address', header: 'Address', width: '220px', noCapitalize: true },
    { field: 'city', header: 'City', width: '140px', noCapitalize: true },
    { field: 'state', header: 'State', width: '90px', noCapitalize: true },
    { field: 'dateCreated', header: 'Date Created', width: '140px', noCapitalize: true },
    { field: 'postalCode', header: 'Postal Code', width: '120px' },
    { field: 'category', header: 'Category', width: '140px', noCapitalize: true },
    {
        field: 'actions',
        header: 'Action',
        width: '90px',
        type: 'actions',
        actions: [{ icon: 'delete', name: 'delete', color: COLORS.danger }],
    },
];
