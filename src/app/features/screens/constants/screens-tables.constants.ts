import { BaseQueryParams } from '@shared';
import { TableColumn } from '@shared/interfaces';

/** Shows pantry's header sort arrow; `'date'` routes it to the sort-only branch */
const SORTABLE = { filter: true, filterType: 'date' } as const;

/** Renders user-entered names exactly as stored instead of the table's default sentence case */
const AS_ENTERED = { noCapitalize: true } as const;

/**
 * The columns for the screens table. Every data column redirects, so selecting any cell of a row
 * opens that screen's Single Screen page.
 */
export const SCREENS_COLUMNS: TableColumn[] = [
    {
        field: 'screenName',
        header: 'Screen Name',
        width: '250px',
        hasRedirect: true,
        ...SORTABLE,
        ...AS_ENTERED,
    },
    {
        field: 'dealer',
        header: 'Dealer',
        width: '180px',
        hasRedirect: true,
        ...SORTABLE,
        ...AS_ENTERED,
    },
    {
        field: 'host',
        header: 'Hosts',
        width: '180px',
        hasRedirect: true,
        ...SORTABLE,
        ...AS_ENTERED,
    },
    {
        field: 'type',
        header: 'Type',
        width: '120px',
        hasRedirect: true,
        ...SORTABLE,
        ...AS_ENTERED,
    },
    {
        field: 'template',
        header: 'Template',
        width: '180px',
        hasRedirect: true,
        ...SORTABLE,
        ...AS_ENTERED,
    },
    {
        field: 'creationDate',
        header: 'Creation Date',
        width: '150px',
        hasRedirect: true,
        ...SORTABLE,
    },
    {
        field: 'createdBy',
        header: 'Created By',
        width: '180px',
        hasRedirect: true,
        ...SORTABLE,
        ...AS_ENTERED,
    },
    { field: 'tags', header: 'Tags', width: '180px', hasRedirect: true },
    {
        field: 'actions',
        header: 'Actions',
        width: '120px',
        type: 'actions',
        actions: [{ icon: 'delete', name: 'delete', color: '#FF4D4F' }],
    },
];

/** Default query for `GET /api/screens`: newest first */
export const SCREENS_DEFAULT_PARAMS: BaseQueryParams = {
    sortBy: 'createdAt',
    sortOrder: 'DESC',
    filters: {},
};

/** API `sortBy` field behind each sortable screens column */
export const SCREENS_SORT_FIELDS: Record<string, string> = {
    screenName: 'screenName',
    dealer: 'dealerAlias',
    host: 'hostLocationName',
    type: 'screenTypeName',
    template: 'templateName',
    creationDate: 'createdAt',
    createdBy: 'createdByName',
};

/** Rows requested per page from the screens API */
export const SCREENS_PAGE_LIMIT: number = 10;

/** API fields the search box matches against: Screen Name and the Dealer column's alias */
export const SCREENS_SEARCH_FIELDS: readonly string[] = ['screenName', 'dealerAlias'];

/** Filter by sections and the `GET /api/screens` filter key each one narrows */
export const SCREENS_FILTER_SECTIONS = {
    screenType: { label: 'Screen Type', id: 'screenTypeId' },
    template: { label: 'Template', id: 'templateId' },
} as const;
