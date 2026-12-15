import { TableToolbarButton } from '@shared';

/** Maps the dealer table columns configuration for the BE expected payload
 * checkbox, #, actions are excluded
 */
export const DEALER_EXPORT_COLUMN_KEYS: Readonly<Record<string, string>> = {
    dealerAlias: 'alias',
    businessName: 'businessName',
    contactPerson: 'contactPerson',
    age: 'age',
    'licenses.total': 'licensesTotal',
    'licenses.unassigned': 'licensesUnassigned',
    'licenses.online': 'licensesOnline',
    'licenses.offline': 'licensesOffline',
    'hosts.schedule': 'hostsScheduled',
    'hosts.total': 'hostsTotal',
    'hosts.active': 'hostsActive',
    'advertisers.total': 'advertisersTotal',
    'advertisers.active': 'advertisersActive',
    status: 'status',
};

/** Download name used when the export response carries no `Content-Disposition` filename. */
export const DEALER_EXPORT_FALLBACK_FILE_NAME: string = 'Dealer Data.csv';

/** The Export button above the Dealer Data table, in the brand accent. */
export const DEALER_EXPORT_BUTTON: TableToolbarButton = {
    buttonName: 'Export',
    icon: 'export',
    variant: 'accent',
};
