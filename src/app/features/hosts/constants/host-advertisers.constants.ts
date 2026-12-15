import { TableColumn, TableTag } from '@shared/interfaces';
import { HOST_STATUS_ACCENT_COLORS, HOST_STATUS_TAGS } from './hosts-table.constants';

/** Advertisers loaded for the tab; the host's advertiser list is short. */
export const HOST_ADVERTISERS_PAGE_SIZE: number = 100;

/** Title above the Advertisers tab table. */
export const HOST_ADVERTISERS_TABLE_TITLE: string = 'Advertisers Data';

/** Placeholder of the Advertisers tab search box. */
export const HOST_ADVERTISERS_SEARCH_PLACEHOLDER: string =
    'Search Advertiser Name, Category or City';

/** Id of the Category group in the Advertisers Filter by dropdown. */
export const HOST_ADVERTISERS_CATEGORY_GROUP_ID: string = 'category';

/** Id of the Status group in the Advertisers Filter by dropdown. */
export const HOST_ADVERTISERS_STATUS_GROUP_ID: string = 'status';

/** Status options of the Advertisers Filter by dropdown. */
export const HOST_ADVERTISERS_STATUS_OPTIONS: { id: string; label: string }[] = [
    { id: 'status:active', label: 'Active' },
    { id: 'status:inactive', label: 'Inactive' },
];

/** Legend shown beside the Advertisers table title. */
export const HOST_ADVERTISERS_TAGS: TableTag[] = HOST_STATUS_TAGS;

/** Leading rail colour per advertiser status. */
export const HOST_ADVERTISERS_ACCENT_COLORS: Record<string, string> = HOST_STATUS_ACCENT_COLORS;

/** Columns of the Advertisers tab table. */
export const HOST_ADVERTISERS_COLUMNS: TableColumn[] = [
    { field: 'advertiserName', header: 'Advertiser Name', width: '320px', noCapitalize: true },
    { field: 'category', header: 'Category', width: '180px', noCapitalize: true },
    { field: 'city', header: 'City', width: '180px', noCapitalize: true },
    { field: 'state', header: 'State', width: '120px', noCapitalize: true },
    { field: 'content', header: 'Content', width: '120px' },
    { field: 'dateCreated', header: 'Date Created', width: '160px', noCapitalize: true },
];
