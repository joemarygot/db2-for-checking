/** Core Imports */
import { TagAssigneeKind } from '@core/services/tags/tags.interfaces';

/** Shared Imports */
import { SVG_ICONS } from '@shared/constants';
import { TableColumn } from '@shared/interfaces';

/** Sort settings shared by the sortable columns. */
const SORTABLE = { filter: true, filterType: 'text' } as const;

/** Columns of the Tags Data table. */
export const TAG_ASSIGNMENT_COLUMNS: TableColumn[] = [
    { field: 'name', header: 'Assignee', width: '230px', noCapitalize: true, ...SORTABLE },
    { field: 'tags', header: 'Tags', width: '320px', noCapitalize: true },
    { field: 'actions', header: 'Actions', width: '90px' },
];

/** Columns of the Tags Management table. */
export const TAG_MANAGEMENT_COLUMNS: TableColumn[] = [
    { field: 'name', header: 'Name', width: '180px', noCapitalize: true, ...SORTABLE },
    { field: 'total', header: 'Total', width: '90px', ...SORTABLE },
    { field: 'actions', header: 'Actions', width: '110px' },
];

/** Stat card presentation per kind, in display order. */
export const TAG_STAT_CARDS: Array<{
    kind: TagAssigneeKind;
    title: string;
    iconKey: string;
    iconColor: string;
    bgColor: string;
}> = [
    {
        kind: 'Screen',
        title: 'Screens',
        iconKey: SVG_ICONS.screens,
        iconColor: '#095AF3',
        bgColor: 'rgba(9, 90, 243, 0.12)',
    },
    {
        kind: 'Host',
        title: 'Hosts',
        iconKey: 'map',
        iconColor: '#3926A6',
        bgColor: 'rgba(57, 38, 166, 0.12)',
    },
    {
        kind: 'Advertiser',
        title: 'Advertisers',
        iconKey: 'ads',
        iconColor: '#8E0064',
        bgColor: 'rgba(142, 0, 100, 0.12)',
    },
    {
        kind: 'License',
        title: 'Licenses',
        iconKey: 'licenses',
        iconColor: '#FF5900',
        bgColor: 'rgba(255, 89, 0, 0.12)',
    },
];

/** Preset pill colours offered when creating or editing a tag. */
export const TAG_COLOR_PRESETS: string[] = [
    '#095af3',
    '#ffa500',
    '#26a69a',
    '#3adb30',
    '#3926a6',
    '#e73535',
    '#ff5900',
    '#8e0064',
];

/** Rows added to a table by each "Show More". */
export const TAGS_PAGE_SIZE: number = 10;

/** Placeholder of the search field. */
export const TAGS_SEARCH_PLACEHOLDER: string = 'Search by Tag or Assignee';
