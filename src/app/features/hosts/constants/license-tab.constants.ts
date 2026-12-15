import { UILicense } from '@features/licenses/interfaces';
import { TableColumn } from '@shared/interfaces';

/** License tab columns; `width` is the design's, `minWidth` is where text starts to ellipsize. */
export const LICENSE_COLUMNS_TAB: TableColumn[] = [
    { field: 'screenshot', header: 'Screenshot', width: '93px', type: 'image' },
    {
        field: 'licenseKey',
        header: 'License Key',
        width: '310px',
        minWidth: '310px',
        type: 'status-copy',
        hasRedirect: true,
        noCapitalize: true,
        colorMap: {
            Active: '#8DCB2C',
            Pending: '#F97316',
            Inactive: '#94A3B8',
            Unassigned: '#94A3B8',
        },
    },
    { field: 'alias', header: 'License Alias', width: '150px', minWidth: '150px' },
    { field: 'type', header: 'Type', width: '80px', minWidth: '64px' },
    { field: 'screen', header: 'Screen', width: '220px', minWidth: '220px' },
    {
        field: 'internetType',
        header: 'Internet Type',
        width: '130px',
        minWidth: '108px',
        noCapitalize: true,
    },
    { field: 'internetSpeed', header: 'Internet Speed', width: '130px', minWidth: '116px' },
    {
        field: 'macAddress',
        header: 'MAC Address',
        width: '160px',
        minWidth: '160px',
        noCapitalize: true,
    },
    {
        field: 'lastStartup',
        header: 'Last Startup',
        width: '190px',
        minWidth: '190px',
        noCapitalize: true,
    },
    {
        field: 'lastDisconnected',
        header: 'Last Disconnected',
        width: '190px',
        minWidth: '190px',
        noCapitalize: true,
    },
    {
        field: 'installationDate',
        header: 'Installation Date',
        width: '160px',
        minWidth: '160px',
        noCapitalize: true,
    },
    {
        field: 'installRequestDate',
        header: 'Install Request Date',
        width: '170px',
        minWidth: '170px',
        noCapitalize: true,
    },
];

/**
 * The data on each row for the licenses table.
 * DUMMY FOR NOW WILL SOON CHANGE TO API CALL
 */
export const LICENSE_DATA_TAB: UILicense[] = [
    {
        id: '1',
        screenshot:
            'https://images.unsplash.com/photo-1551288049-bebda4e38f71?auto=format&fit=crop&w=200&q=80',
        displayStatus: 'ON',
        licenseKey: '5f8e6a21-0e3a-4c1...',
        dealer: '123-XYZ-Media - Austin',
        host: '',
        anydesk: [
            { label: 'ID', value: '1140202400' },
            { label: 'PW', value: 'fdsfsdfdsss' },
        ],
        alias: 'License # 14',
        installationDate: '10/02/24',
    },
    {
        id: '2',
        screenshot:
            'https://images.unsplash.com/photo-1460925895917-afdab827c52f?auto=format&fit=crop&w=200&q=80',
        displayStatus: 'ON',
        licenseKey: '5f8e6a21-0e3a-4c1...',
        dealer: '123-XYZ-Media - Austin',
        host: '',
        anydesk: [
            { label: 'ID', value: '1140202400' },
            { label: 'PW', value: '277ad121fefc' },
        ],
        alias: 'License # 14',
        installationDate: '10/02/24',
    },
    {
        id: '3',
        screenshot:
            'https://images.unsplash.com/photo-1460925895917-afdab827c52f?auto=format&fit=crop&w=200&q=80',
        displayStatus: 'ON',
        licenseKey: '5f8e6a21-0e3a-4c1...',
        dealer: '123-XYZ-Media - Austin',
        host: '',
        anydesk: [
            { label: 'ID', value: '1140202400' },
            { label: 'PW', value: '277ad121fefc' },
        ],
        alias: 'License # 14',
        installationDate: '10/02/24',
    },
    {
        id: '4',
        screenshot:
            'https://images.unsplash.com/photo-1460925895917-afdab827c52f?auto=format&fit=crop&w=200&q=80',
        displayStatus: 'ON',
        licenseKey: '5f8e6a21-0e3a-4c1...',
        dealer: '123-XYZ-Media - Austin',
        host: '',
        anydesk: [
            { label: 'ID', value: '1140202400' },
            { label: 'PW', value: '277ad121fefc' },
        ],
        alias: 'License # 14',
        installationDate: '10/02/24',
    },
    {
        id: '5',
        screenshot:
            'https://images.unsplash.com/photo-1460925895917-afdab827c52f?auto=format&fit=crop&w=200&q=80',
        displayStatus: 'ON',
        licenseKey: '5f8e6a21-0e3a-4c1...',
        dealer: '123-XYZ-Media - Austin',
        host: '',
        anydesk: [
            { label: 'ID', value: '1140202400' },
            { label: 'PW', value: '277ad121fefc' },
        ],
        alias: 'License # 14',
        installationDate: '10/02/24',
    },
    {
        id: '6',
        screenshot:
            'https://images.unsplash.com/photo-1460925895917-afdab827c52f?auto=format&fit=crop&w=200&q=80',
        displayStatus: 'ON',
        licenseKey: '5f8e6a21-0e3a-4c1...',
        dealer: '123-XYZ-Media - Austin',
        host: '',
        anydesk: [
            { label: 'ID', value: '1140202400' },
            { label: 'PW', value: '277ad121fefc' },
        ],
        alias: 'License # 14',
        installationDate: '10/02/24',
    },
    {
        id: '7',
        screenshot:
            'https://images.unsplash.com/photo-1460925895917-afdab827c52f?auto=format&fit=crop&w=200&q=80',
        displayStatus: 'ON',
        licenseKey: '5f8e6a21-0e3a-4c1...',
        dealer: '123-XYZ-Media - Austin',
        host: '',
        anydesk: [
            { label: 'ID', value: '1140202400' },
            { label: 'PW', value: '277ad121fefc' },
        ],
        alias: 'License # 14',
        installationDate: '10/02/24',
    },
    {
        id: '8',
        screenshot:
            'https://images.unsplash.com/photo-1460925895917-afdab827c52f?auto=format&fit=crop&w=200&q=80',
        displayStatus: 'ON',
        licenseKey: '5f8e6a21-0e3a-4c1...',
        dealer: '123-XYZ-Media - Austin',
        host: '',
        anydesk: [
            { label: 'ID', value: '1140202400' },
            { label: 'PW', value: '277ad121fefc' },
        ],
        alias: 'License # 14',
        installationDate: '10/02/24',
    },
    {
        id: '9',
        screenshot:
            'https://images.unsplash.com/photo-1460925895917-afdab827c52f?auto=format&fit=crop&w=200&q=80',
        displayStatus: 'ON',
        licenseKey: '5f8e6a21-0e3a-4c1...',
        dealer: '123-XYZ-Media - Austin',
        host: '',
        anydesk: [
            { label: 'ID', value: '1140202400' },
            { label: 'PW', value: '277ad121fefc' },
        ],
        alias: 'License # 14',
        installationDate: '10/02/24',
    },
    {
        id: '10',
        screenshot:
            'https://images.unsplash.com/photo-1551288049-bebda4e38f71?auto=format&fit=crop&w=200&q=80',
        displayStatus: 'OFF',
        licenseKey: '1f2e3a45-6b7c-8d9...',
        dealer: '123-XYZ-Media - Austin',
        host: '',
        anydesk: [
            { label: 'ID', value: '2240202400' },
            { label: 'PW', value: 'pw123456' },
        ],
        alias: 'License # 10',
        installationDate: '11/02/24',
    },
    {
        id: '11',
        screenshot:
            'https://images.unsplash.com/photo-1460925895917-afdab827c52f?auto=format&fit=crop&w=200&q=80',
        displayStatus: 'OFF',
        licenseKey: '2f3e4a56-7b8c-9d0...',
        dealer: '123-XYZ-Media - Austin',
        host: '',
        anydesk: [
            { label: 'ID', value: '3340202400' },
            { label: 'PW', value: 'pw987654' },
        ],
        alias: 'License # 11',
        installationDate: '12/02/24',
    },
];
