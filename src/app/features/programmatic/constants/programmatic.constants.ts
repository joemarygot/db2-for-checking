/** Core Imports */
import { VendorStatus } from '@core/services/programmatic/programmatic.interfaces';

/** Shared Imports */
import { TableColumn } from '@shared/interfaces';

/** Columns of the Vendors table. */
export const VENDOR_COLUMNS: TableColumn[] = [
    { field: 'name', header: 'Name', width: '200px', noCapitalize: true },
    { field: 'vendorKey', header: 'Vendor Key', width: '170px', noCapitalize: true },
    { field: 'description', header: 'Description', width: '180px', noCapitalize: true },
    { field: 'apiUrl', header: 'URL', width: '260px', noCapitalize: true },
    { field: 'status', header: 'Status', width: '120px', noCapitalize: true },
    { field: 'date', header: 'Date Created', width: '170px', noCapitalize: true },
    { field: 'actions', header: 'Actions', width: '170px' },
];

/** Vendor release stages. */
export const VENDOR_STATUSES: VendorStatus[] = ['Staging', 'Development', 'Production'];

/** Timezones the creation dates can be shown in. */
export const VENDOR_TIMEZONES: Array<{ label: string; zone: string }> = [
    { label: 'Alaska', zone: 'America/Anchorage' },
    { label: 'Arizona', zone: 'America/Phoenix' },
    { label: 'Central', zone: 'America/Chicago' },
    { label: 'Eastern', zone: 'America/New_York' },
    { label: 'Hawaii', zone: 'Pacific/Honolulu' },
    { label: 'Mountain', zone: 'America/Denver' },
    { label: 'Pacific', zone: 'America/Los_Angeles' },
];

/** Rows added by each "Show More". */
export const VENDOR_PAGE_SIZE: number = 10;
