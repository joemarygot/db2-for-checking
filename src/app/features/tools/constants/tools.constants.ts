/** Core Imports */
import { FleetAction, ReferenceKind } from '@core/services/admin-tools/admin-tools.interfaces';

/** Shared Imports */
import { Tab, TableColumn } from '@shared/interfaces';

/** One field of a reference record. */
export interface ReferenceField {
    /** Key inside the record values. */
    key: string;
    /** Field label. */
    label: string;
    /** Input placeholder. */
    placeholder: string;
    /** Choices; omit for a text field. */
    options?: string[];
    /** Whether the table can be filtered by this field. */
    filterable?: boolean;
}

/** Presentation of one reference list. */
export interface ReferenceConfig {
    /** Reference list. */
    kind: ReferenceKind;
    /** Table title. */
    title: string;
    /** Singular noun used in dialogs. */
    noun: string;
    /** Search placeholder. */
    placeholder: string;
    /** Form fields. */
    fields: ReferenceField[];
    /** Table columns. */
    columns: TableColumn[];
    /** Whether single rows can be deleted; every list supports bulk delete. */
    canDeleteRow: boolean;
}

/** Builds a text column whose casing is shown as stored. */
const column = (field: string, header: string, width: string): TableColumn => ({
    field,
    header,
    width,
    noCapitalize: true,
});

/** Actions column shared by the reference tables. */
const ACTIONS: TableColumn = { field: 'actions', header: 'Actions', width: '110px' };

/** Reference lists in tab order. */
export const REFERENCE_CONFIGS: ReferenceConfig[] = [
    {
        kind: 'xml',
        title: 'XML Tags Data',
        noun: 'XML Tag',
        placeholder: 'Search Tag Name',
        fields: [{ key: 'name', label: 'Tag Name', placeholder: 'e.g. Sample' }],
        columns: [
            column('name', 'Name', '320px'),
            column('date', 'Date Created', '220px'),
            ACTIONS,
        ],
        canDeleteRow: true,
    },
    {
        kind: 'codes',
        title: 'Activity Codes Data',
        noun: 'Activity Code',
        placeholder: 'Search Activity Codes',
        fields: [
            { key: 'code', label: 'Activity Code', placeholder: 'e.g. dealer_create_dealer' },
            { key: 'description', label: 'Description', placeholder: 'e.g. created a dealer' },
            {
                key: 'module',
                label: 'Module',
                placeholder: 'All Modules',
                options: ['Advertiser', 'Dealer', 'Feed', 'Filler Feed', 'Filler Content'],
                filterable: true,
            },
        ],
        columns: [
            column('code', 'Activity Code', '260px'),
            column('description', 'Description', '340px'),
            column('module', 'Module', '160px'),
            ACTIONS,
        ],
        canDeleteRow: true,
    },
    {
        kind: 'cities',
        title: 'Cities Data',
        noun: 'City',
        placeholder: 'Search Cities',
        fields: [
            { key: 'city', label: 'City', placeholder: 'e.g. Saint Peters' },
            {
                key: 'state',
                label: 'State',
                placeholder: 'All States',
                options: [
                    'California',
                    'Michigan',
                    'Missouri',
                    'New Jersey',
                    'New York',
                    'North Carolina',
                    'Tennessee',
                    'Texas',
                ],
                filterable: true,
            },
            {
                key: 'region',
                label: 'Region',
                placeholder: 'All Regions',
                options: ['MW', 'NE', 'SE', 'SW', 'W'],
                filterable: true,
            },
        ],
        columns: [
            column('city', 'City', '220px'),
            column('state', 'State', '200px'),
            column('region', 'Region', '110px'),
            column('date', 'Date Created', '200px'),
            ACTIONS,
        ],
        canDeleteRow: false,
    },
];

/** Tabs of the page. */
export const TOOLS_TABS: Tab[] = [
    { id: 'console', label: 'Controls & Settings' },
    { id: 'xml', label: 'XML Settings' },
    { id: 'codes', label: 'Activity Codes' },
    { id: 'cities', label: 'Cities' },
] as Tab[];

/** Fleet actions offered under Admin Actions. */
export const FLEET_ACTIONS: Array<{
    action: FleetAction;
    title: string;
    description: string;
    button: string;
    success: string;
}> = [
    {
        action: 'reboot-player',
        title: 'Reboot Player (Software)',
        description: 'This will reboot the software for all online players',
        button: 'Reboot Player',
        success: 'Player reboot requested',
    },
    {
        action: 'reboot-pi',
        title: 'Reboot Pi (Device)',
        description: 'This will reboot all online Pi devices',
        button: 'Reboot Pi',
        success: 'Pi reboot requested',
    },
    {
        action: 'renew-sockets',
        title: 'Renew All Socket Connections',
        description: 'This will renew all player socket connections',
        button: 'Renew Socket',
        success: 'Socket renewal requested',
    },
    {
        action: 'delete-screenshots',
        title: 'Delete All Screenshots',
        description: 'This will delete all saved screenshots',
        button: 'Delete Screenshots',
        success: 'Screenshot deletion requested',
    },
];

/** Rows added by each "Show More". */
export const TOOLS_PAGE_SIZE: number = 10;
