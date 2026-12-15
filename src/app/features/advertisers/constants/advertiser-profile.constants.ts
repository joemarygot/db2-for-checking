/** Core Imports */
import { DropdownOption } from '@ntv360/component-pantry';

/** Shared Imports */
import { FilterOption } from '@shared/components/filter-dropdown/filter-dropdown.component';
import { TableColumn, TableTag, TableToolbarButton } from '@shared/interfaces';

/** Local Imports */
import {
    AdvertiserDeliveryView,
    AdvertiserProfileTab,
} from '../interfaces/dealer-advertisers.interfaces';

/** Column setup shared by the sortable columns. */
const SORTABLE = { filter: true, filterType: 'date' } as const;

/** Profile tabs, in order. */
export const ADVERTISER_PROFILE_TABS: { key: AdvertiserProfileTab; label: string }[] = [
    { key: 'delivery', label: 'Delivery' },
    { key: 'content', label: 'Content' },
    { key: 'opportunities', label: 'Suggestions' },
    { key: 'history', label: 'History' },
];

/** The two ways the plays can be listed. */
export const ADVERTISER_DELIVERY_VIEWS: { key: AdvertiserDeliveryView; label: string }[] = [
    { key: 'host', label: 'Host' },
    { key: 'content', label: 'Content' },
];

/** Toolbar buttons of the Delivery tables. */
export const ADVERTISER_DELIVERY_BUTTONS: TableToolbarButton[] = [
    { buttonName: 'Export', icon: 'export', variant: 'secondary' },
];

/** Columns of Plays by content. */
export const ADVERTISER_CONTENT_PLAY_COLUMNS: TableColumn[] = [
    { field: 'title', header: 'Content', width: '260px', noCapitalize: true, ...SORTABLE },
    { field: 'kind', header: 'Type', width: '100px', noCapitalize: true, ...SORTABLE },
    { field: 'playlists', header: 'Playlists', width: '110px', ...SORTABLE },
    { field: 'plays', header: 'Plays', width: '110px', ...SORTABLE },
    { field: 'scheduled', header: 'Play Forecast', width: '140px', ...SORTABLE },
    { field: 'percent', header: 'Delivered', width: '160px', ...SORTABLE },
    { field: 'status', header: 'Status', width: '170px', noCapitalize: true, ...SORTABLE },
];

/** Columns of Plays by content that only admins see, after the Type column. */
export const ADVERTISER_CONTENT_PLAY_ADMIN_COLUMNS: TableColumn[] = [
    { field: 'hostNames', header: 'Host', width: '200px', noCapitalize: true, ...SORTABLE },
    { field: 'dealerNames', header: 'Dealer', width: '200px', noCapitalize: true, ...SORTABLE },
];

/** Months the Play count chart can zoom into; "Month" shows the whole year by month. */
export const ADVERTISER_CHART_MONTHS: DropdownOption[] = [
    { label: 'Month', value: 'all' },
    ...[
        'January',
        'February',
        'March',
        'April',
        'May',
        'June',
        'July',
        'August',
        'September',
        'October',
        'November',
        'December',
    ].map((label, index) => ({ label, value: `${index}` })),
];

/** Shapes the Play count chart can take. */
export const ADVERTISER_CHART_TYPES: DropdownOption[] = [
    { label: 'Bar chart', value: 'bar' },
    { label: 'Line chart', value: 'line' },
];

/** Legend of Plays by content. */
export const ADVERTISER_CONTENT_PLAY_LEGEND: TableTag[] = [
    { label: 'Playing', color: '#3ADB30' },
    { label: 'Not playing somewhere', color: '#E83E3E' },
    { label: 'Not in a playlist', color: '#9BA0AC' },
];

/** Row bar colour per content state. */
export const ADVERTISER_CONTENT_PLAY_ACCENTS: Record<string, string> = {
    playing: '#3ADB30',
    down: '#E83E3E',
    idle: '#9BA0AC',
};

/** Filter by options of Plays by content. */
export const ADVERTISER_CONTENT_PLAY_FILTERS: FilterOption[] = [
    {
        label: 'Status',
        expanded: true,
        children: [
            { id: 'status', label: 'Playing', value: 'playing' },
            { id: 'status', label: 'Not playing somewhere', value: 'down' },
            { id: 'status', label: 'Not in a playlist', value: 'idle' },
        ],
    },
    {
        label: 'Delivered',
        children: [
            { id: 'delivered', label: '95% and above', value: 'high' },
            { id: 'delivered', label: '80–94%', value: 'mid' },
            { id: 'delivered', label: 'Below 80%', value: 'low' },
        ],
    },
    {
        label: 'Type',
        children: [
            { id: 'kind', label: 'Image', value: 'Image' },
            { id: 'kind', label: 'Video', value: 'Video' },
        ],
    },
];

/** Columns of Plays by host. */
export const ADVERTISER_DELIVERY_COLUMNS: TableColumn[] = [
    { field: 'location', header: 'Host', width: '220px', noCapitalize: true, ...SORTABLE },
    { field: 'screens', header: 'Screens', width: '100px', ...SORTABLE },
    { field: 'plays', header: 'Plays', width: '110px', ...SORTABLE },
    { field: 'scheduled', header: 'Play Forecast', width: '140px', ...SORTABLE },
    { field: 'percent', header: 'Delivered', width: '160px', ...SORTABLE },
    { field: 'status', header: 'Status', width: '160px', noCapitalize: true, ...SORTABLE },
];

/** Column of Plays by host that only admins see, after the Host column. */
export const ADVERTISER_DELIVERY_DEALER_COLUMN: TableColumn = {
    field: 'dealer',
    header: 'Dealer',
    width: '200px',
    noCapitalize: true,
    ...SORTABLE,
};

/** Legend of Plays by host. */
export const ADVERTISER_DELIVERY_LEGEND: TableTag[] = [
    { label: 'Playing', color: '#3ADB30' },
    { label: 'Not playing', color: '#E83E3E' },
];

/** Row bar colour per location state. */
export const ADVERTISER_DELIVERY_ACCENTS: Record<string, string> = {
    playing: '#3ADB30',
    down: '#E83E3E',
};

/** Filter by options of Plays by host. */
export const ADVERTISER_DELIVERY_FILTERS: FilterOption[] = [
    {
        label: 'Status',
        expanded: true,
        children: [
            { id: 'status', label: 'Playing', value: 'playing' },
            { id: 'status', label: 'Not playing', value: 'down' },
        ],
    },
    {
        label: 'Delivered',
        children: [
            { id: 'delivered', label: '95% and above', value: 'high' },
            { id: 'delivered', label: '80–94%', value: 'mid' },
            { id: 'delivered', label: 'Below 80%', value: 'low' },
        ],
    },
    {
        label: 'Screens',
        children: [
            { id: 'screens', label: '1 screen', value: '1' },
            { id: 'screens', label: '2 screens', value: '2' },
        ],
    },
];

/** Filter by options of Advertiser Contents. */
export const ADVERTISER_CONTENT_FILTERS: FilterOption[] = [
    {
        label: 'Show',
        expanded: true,
        children: [
            { id: 'kind', label: 'Images', value: 'image' },
            { id: 'kind', label: 'Videos', value: 'video' },
            { id: 'state', label: 'Playing', value: 'playing' },
            { id: 'state', label: 'Not playing', value: 'down' },
        ],
    },
];

/** Tabs of the content overview panel. */
export const ADVERTISER_CONTENT_LINK_TABS: { label: string }[] = [
    { label: 'Playlist' },
    { label: 'Block' },
    { label: 'Host' },
];

/** Columns of the change history. */
export const ADVERTISER_HISTORY_COLUMNS: TableColumn[] = [
    { field: 'changedAt', header: 'Date', width: '160px', ...SORTABLE },
    { field: 'field', header: 'What changed', width: '170px', noCapitalize: true, ...SORTABLE },
    { field: 'change', header: 'Before → After', width: '380px', noCapitalize: true },
    { field: 'source', header: 'Source', width: '260px', noCapitalize: true, ...SORTABLE },
    { field: 'actions', header: 'Actions', width: '140px', noCapitalize: true },
];
