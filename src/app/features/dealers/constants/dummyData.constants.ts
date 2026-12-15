import { TableColumn } from '@shared';
import { SORTABLE } from './table.constant';

export const DEALERS_API_URL = 'https://dummyjson.com/c/e97a-6930-4804-b46c';
export const DEALERS_COLUMNS_API_URL = 'https://dummyjson.com/c/72d4-8814-48d7-874f';

export const TOP_DEALERS_DATA = [
    { rank: 1, name: '482-Aco-miami Beach Coral Gables', licenses: 48 },
    { rank: 2, name: '212-Empire Media NYC', licenses: 41 },
    { rank: 3, name: '310-West Coast Media', licenses: 39 },
    { rank: 4, name: '512-Media Group Austin', licenses: 34 },
    { rank: 5, name: '720-Rocky Media Denver', licenses: 29 },
    { rank: 6, name: '206-Pacific Ads Seattle', licenses: 26 },
    { rank: 7, name: '504-Southern Media NOLA', licenses: 23 },
    { rank: 8, name: '417-Afro Pizza', licenses: 21 },
    { rank: 9, name: '312-Midwest Ads Chicago', licenses: 19 },
    { rank: 10, name: 'Detroit Media Group', licenses: 16 },
];

//SINGLE LICENSE TABLE
export const SINGLE_LICENSE_TABLE_COLUMNS: TableColumn[] = [
    { field: 'screenshot', header: 'Screenshot', width: '120px', type: 'image' },
    {
        field: 'licenseKey',
        header: 'License Key',
        width: '220px',
        type: 'status-copy',
        hasRedirect: true,
        truncateLimit: 15,
        ...SORTABLE,
    },
    { field: 'tags', header: 'Tags', width: '180px' },
    { field: 'host', header: 'Host', width: '180px', hasRedirect: true, ...SORTABLE },
    { field: 'alias', header: 'Alias', width: '150px', ...SORTABLE },
    { field: 'lastUpdate', header: 'Last Update', width: '150px', ...SORTABLE },
    { field: 'lastStartup', header: 'Last Startup', width: '150px', ...SORTABLE },
    { field: 'uploadSpeed', header: 'Upload Speed', width: '150px', ...SORTABLE },
    { field: 'downloadSpeed', header: 'Download Speed', width: '150px', ...SORTABLE },
    { field: 'displayStatus', header: 'Display', width: '120px', type: 'status', ...SORTABLE },
    { field: 'macAddress', header: 'MAC Address', width: '180px', ...SORTABLE },
    { field: 'anydesk', header: 'Anydesk', width: '150px' },
    { field: 'screen', header: 'Screen', width: '180px', ...SORTABLE },
    { field: 'installationDate', header: 'Installation Date', width: '180px', ...SORTABLE },
    {
        field: 'installationRequestDate',
        header: 'Installation Request Date',
        width: '220px',
        ...SORTABLE,
    },
    // Rendered by the `ntvTableCell="activate"` toggle template on the single-dealer page.
    { field: 'activate', header: 'Activate', width: '100px' },
    {
        field: 'actions',
        header: 'Actions',
        width: '100px',
        type: 'actions',
        actions: [{ icon: 'delete', name: 'delete', color: '#E73535' }],
    },
];

export const SINGLE_LICENSE_TABLE_DATA: any[] = [
    {
        id: '1',
        screenshot: 'https://placehold.co/100x60',
        licenseKey: '6ec28334-0c92-4f3b-8d2a-4a2b3c4d5e6f',
        licenseKeyStatus: 'ON',
        tags: ['priority', 'lobby'],
        host: '331-Fine Arts',
        alias: '331-License Alias',
        lastUpdate: '10/01/24 12:02 AM',
        lastStartup: '10/01/24 12:03 AM',
        uploadSpeed: '36 MB/s',
        downloadSpeed: '36 MB/s',
        displayStatus: 'OFF',
        macAddress: 'B8:27:EB:1A:2C:3D',
        anydesk: [
            { label: 'ID', value: '222468144' },
            { label: 'PW', value: '123456789' },
        ],
        screen: '331-Main Screen',
        installationDate: '10/01/24',
        installationRequestDate: '10/01/24',
        activate: true,
    },
    {
        id: '2',
        screenshot: 'https://placehold.co/100x60',
        licenseKey: 'a1b2c3d4-e5f6-7g8h-9i0j-k1l2m3n4o5p6',
        licenseKeyStatus: 'ON',
        tags: ['outdoor'],
        host: '332-Fine Arts',
        alias: '332-License Alias',
        lastUpdate: '10/02/24 11:30 PM',
        lastStartup: '10/02/24 11:35 PM',
        uploadSpeed: '45 MB/s',
        downloadSpeed: '50 MB/s',
        displayStatus: 'ON',
        macAddress: 'B8:27:EB:4E:5F:6A',
        anydesk: [
            { label: 'ID', value: '999888777' },
            { label: 'PW', value: 'password123' },
        ],
        screen: '332-Entrance Screen',
        installationDate: '10/02/24',
        installationRequestDate: '10/02/24',
        activate: false,
    },
];

//SINGLE DEALER — ZONE TABLE
export const SINGLE_DEALER_ZONE_TABLE_COLUMNS: TableColumn[] = [
    { field: 'zoneName', header: 'Zone Name', width: '220px' },
    { field: 'hostCount', header: 'Hosts', width: '120px' },
    { field: 'licenseCount', header: 'Licenses', width: '120px' },
    { field: 'status', header: 'Status', width: '140px', type: 'status' },
    { field: 'createdAt', header: 'Created', width: '160px' },
    {
        field: 'actions',
        header: 'Actions',
        width: '100px',
        type: 'actions',
        actions: [{ icon: 'delete', name: 'delete', color: '#E73535' }],
    },
];

export const SINGLE_DEALER_ZONE_TABLE_DATA: any[] = [
    {
        id: 'z1',
        zoneName: 'North Zone',
        hostCount: 12,
        licenseCount: 34,
        status: 'ACTIVE',
        createdAt: '09/14/24',
    },
    {
        id: 'z2',
        zoneName: 'South Zone',
        hostCount: 8,
        licenseCount: 21,
        status: 'INACTIVE',
        createdAt: '09/22/24',
    },
];

//SINGLE DEALER — PROGRAMMATIC TABLE
// TODO: Placeholder columns — replace once the Programmatic tab design is available.
export const SINGLE_DEALER_PROGRAMMATIC_TABLE_COLUMNS: TableColumn[] = [
    { field: 'dealName', header: 'Deal Name', width: '220px' },
    { field: 'partner', header: 'Partner', width: '180px' },
    { field: 'impressions', header: 'Impressions', width: '140px' },
    { field: 'fillRate', header: 'Fill Rate', width: '120px' },
    { field: 'revenue', header: 'Revenue', width: '140px' },
    { field: 'status', header: 'Status', width: '140px', type: 'status' },
];

export const SINGLE_DEALER_PROGRAMMATIC_TABLE_DATA: any[] = [
    {
        id: 'pg1',
        dealName: 'Open Exchange — East',
        partner: 'Vistar Media',
        impressions: '124,890',
        fillRate: '82%',
        revenue: '$4,210.50',
        status: 'ACTIVE',
    },
    {
        id: 'pg2',
        dealName: 'PMP — Retail Q4',
        partner: 'Hivestack',
        impressions: '58,340',
        fillRate: '64%',
        revenue: '$1,975.20',
        status: 'INACTIVE',
    },
];

//SINGLE DEALER — IMPERSONATE LOG TABLE
export const SINGLE_DEALER_IMPERSONATE_LOG_TABLE_COLUMNS: TableColumn[] = [
    { field: 'impersonator', header: 'Impersonator', width: '220px' },
    { field: 'email', header: 'Email', width: '240px' },
    { field: 'ipAddress', header: 'IP Address', width: '160px' },
    { field: 'action', header: 'Action', width: '160px' },
    { field: 'timestamp', header: 'Timestamp', width: '180px' },
    { field: 'status', header: 'Status', width: '140px', type: 'status' },
];

export const SINGLE_DEALER_IMPERSONATE_LOG_TABLE_DATA: any[] = [
    {
        id: 'il1',
        impersonator: 'Jane Admin',
        email: 'jane.admin@ncompass.tv',
        ipAddress: '192.168.1.42',
        action: 'Login',
        timestamp: '10/03/24 09:14 AM',
        status: 'SUCCESS',
    },
    {
        id: 'il2',
        impersonator: 'John Ops',
        email: 'john.ops@ncompass.tv',
        ipAddress: '192.168.1.77',
        action: 'Logout',
        timestamp: '10/03/24 09:45 AM',
        status: 'SUCCESS',
    },
];
