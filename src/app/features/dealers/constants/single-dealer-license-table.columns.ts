import { TableColumn, TableTag } from '@shared';

/**
 * API search fields for the single-dealer licenses toolbar.
 *
 * @remarks Covers what the toolbar's placeholder promises: alias, host name, Anydesk and MAC
 * address, alongside the two license identifiers. Anydesk is listed twice on purpose — the value
 * reaches the Anydesk column from either `anyDesk.id` or `deviceInfo.anydeskId` depending on the
 * record (see `mapDealerLicenseToRow`), so searching one path alone would miss rows whose column
 * is visibly filled.
 *
 * @remarks Tags are deliberately absent for now: `tags` is a collection rather than a scalar
 * path, so it needs its own backend support before `tags.tagLabel` can be searched.
 */
export const SINGLE_DEALER_LICENSE_SEARCH_FIELDS = [
    'licenseId',
    'licenseKey',
    'alias',
    'hostLocation.hostLocationName',
    'deviceInfo.anydeskId',
    'deviceInfo.macAddress',
] as const;

/**
 * Status legend rendered beside the "Licenses Data" title on the single-dealer Licenses tab.
 *
 * @remarks Rows currently only carry the online/offline pair — `mapDealerLicenseToRow` writes
 * `licenseKeyStatus` as `'ON'` or `'OFF'` — so Unassigned and Ready for Pairing are listed ahead of
 * the states that back them.
 */
export const SINGLE_DEALER_LICENSE_STATUS_TAGS: TableTag[] = [
    { label: 'Offline', color: '#EF4444' },
    { label: 'Online', color: '#8DCB2C' },
    { label: 'Unassigned', color: '#94A3B8' },
    { label: 'Ready for Pairing', color: '#F97316' },
];

/**
 * License columns for the single-dealer admin view; index column comes from the table's `hasIndex` flag.
 */
export const SINGLE_DEALER_LICENSE_TABLE_COLUMNS: TableColumn[] = [
    {
        field: 'licenseKey',
        header: 'License Key',
        width: '250px',
        type: 'status-copy',
        hasRedirect: true,
        truncateLimit: 0,
    },
    { field: 'alias', header: 'Alias', width: '150px' },
    { field: 'anydesk', header: 'Anydesk', width: '180px' },
    {
        field: 'actions',
        header: 'Actions',
        width: '100px',
        type: 'actions',
        actions: [{ icon: 'delete', name: 'delete', color: '#E73535' }],
    },
];
