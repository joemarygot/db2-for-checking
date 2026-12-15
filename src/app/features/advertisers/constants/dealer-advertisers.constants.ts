/** Third Party Imports */
import { DropdownOption } from '@ntv360/component-pantry';

/** Shared Imports */
import { FilterOption } from '@shared/components/filter-dropdown/filter-dropdown.component';
import { COLORS } from '@shared/constants/colors.constant';
import { TableColumn, TableTag, TableToolbarButton } from '@shared/interfaces';

/** Column setup shared by the sortable columns. */
const SORTABLE = { filter: true, filterType: 'date' } as const;

/** Advertisers loaded for the dealer list. */
export const DEALER_ADVERTISERS_LIMIT: number = 500;

/** Placeholder of the list search box. */
export const DEALER_ADVERTISERS_SEARCH_PLACEHOLDER = 'Search advertiser, city, phone or website';

/** Toolbar buttons of the list. */
export const DEALER_ADVERTISERS_TOOLBAR_BUTTONS: TableToolbarButton[] = [
    { buttonName: 'Export', icon: 'export', variant: 'secondary' },
];

/** Names of the row actions, shown as their tooltips. */
export const DEALER_ADVERTISER_ACTIONS = {
    prospect: 'Request Prospect Analysis',
    analyze: 'Analyze in Prospect Analyzer',
    edit: 'Edit',
    delete: 'Delete',
} as const;

/** Column that shows the dealer assigned to an advertiser; admins only. */
export const DEALER_ADVERTISER_DEALERS_COLUMN: TableColumn = {
    field: 'dealerNames',
    header: 'Assigned Dealer',
    width: '220px',
    noCapitalize: true,
    ...SORTABLE,
};

/** Columns of the dealer's advertisers table. */
export const DEALER_ADVERTISER_LIST_COLUMNS: TableColumn[] = [
    { field: 'name', header: 'Advertiser', width: '200px', noCapitalize: true, ...SORTABLE },
    { field: 'region', header: 'Region', width: '90px', noCapitalize: true, ...SORTABLE },
    { field: 'state', header: 'State', width: '80px', noCapitalize: true, ...SORTABLE },
    { field: 'category', header: 'Category', width: '130px', noCapitalize: true, ...SORTABLE },
    { field: 'contentCount', header: 'Contents', width: '100px', ...SORTABLE },
    { field: 'locationCount', header: 'Locations', width: '100px', ...SORTABLE },
    { field: 'plays', header: 'No. of Plays', width: '120px', ...SORTABLE },
    { field: 'status', header: 'Status', width: '100px', noCapitalize: true, ...SORTABLE },
    { field: 'createdAt', header: 'Date Created', width: '130px', ...SORTABLE },
    {
        field: 'actions',
        header: 'Actions',
        type: 'actions',
        width: '125px',
        minWidth: '125px',
        actions: [
            {
                name: DEALER_ADVERTISER_ACTIONS.prospect,
                icon: 'sparkles',
                size: 13,
                hightlighLabel: true,
                color: COLORS.warning,
                disabledWhenEmpty: 'canRequestProspect',
                disabledTooltip: 'Prospect Analysis already requested',
            },
            {
                name: DEALER_ADVERTISER_ACTIONS.edit,
                icon: 'pencil-box',
                size: 13,
                hightlighLabel: true,
                color: COLORS.information,
            },
            {
                name: DEALER_ADVERTISER_ACTIONS.delete,
                icon: 'delete',
                size: 13,
                hightlighLabel: true,
                color: COLORS.danger,
            },
        ],
    },
];

/** Legend beside the table title. */
export const DEALER_ADVERTISER_LEGEND: TableTag[] = [
    { label: 'Playing', color: '#3ADB30' },
    { label: 'Not playing somewhere', color: '#E83E3E' },
    { label: 'No ads playing', color: '#9BA0AC' },
];

/** Row bar colour per play state. */
export const DEALER_ADVERTISER_ACCENTS: Record<string, string> = {
    playing: '#3ADB30',
    down: '#E83E3E',
    none: '#9BA0AC',
};

/** "Status" filter values, matching the Status column. */
export const DEALER_ADVERTISER_STATUSES: FilterOption[] = [
    { id: 'status', label: 'Active', value: 'Active' },
    { id: 'status', label: 'Inactive', value: 'Inactive' },
];

/** "Playing" filter values, matching the row bar colours. */
export const DEALER_ADVERTISER_PLAY_STATES: FilterOption[] = [
    { id: 'play', label: 'Playing', value: 'playing' },
    { id: 'play', label: 'Not playing somewhere', value: 'down' },
];

/** Business categories offered in the advertiser forms. */
export const ADVERTISER_CATEGORIES: readonly string[] = [
    'Automotive',
    'Cafe',
    'Dental',
    'Events',
    'Finance',
    'Fitness',
    'Food',
    'Health',
    'Home Services',
    'Insurance',
    'Legal',
    'Real Estate',
    'Retail',
    'Telecom',
];

/** General category of each category. */
export const ADVERTISER_GENERAL_CATEGORIES: Record<string, string> = {
    Automotive: 'Automotive',
    Cafe: 'Food & Drink',
    Dental: 'Health & Wellness',
    Events: 'Entertainment',
    Finance: 'Financial Services',
    Fitness: 'Health & Wellness',
    Food: 'Food & Drink',
    Health: 'Health & Wellness',
    'Home Services': 'Professional Services',
    Insurance: 'Financial Services',
    Legal: 'Professional Services',
    'Real Estate': 'Real Estate',
    Retail: 'Retail',
    Telecom: 'Professional Services',
};

/** States offered in the create form, with the region each belongs to. */
export const ADVERTISER_STATE_REGIONS: Record<string, string> = {
    AL: 'SE',
    AZ: 'SW',
    CA: 'SW',
    CO: 'MW',
    FL: 'SE',
    GA: 'SE',
    IL: 'MW',
    MN: 'MW',
    NY: 'NE',
    TN: 'SE',
    TX: 'SW',
    WA: 'NW',
};

/** State dropdown options. */
export const ADVERTISER_STATE_OPTIONS: DropdownOption[] = Object.keys(ADVERTISER_STATE_REGIONS).map(
    (state) => ({ label: state, value: state }),
);

/** Social media links a new advertiser can have. */
export const ADVERTISER_MAX_LINKS: number = 5;

/** Steps of the create-from-website flow. */
export const ADVERTISER_WEBSITE_WIZARD_STEPS: readonly string[] = [
    'Enter Website',
    'Scraping Advertiser Details',
    'Verify Advertiser Details',
    'Review & Confirm',
];
