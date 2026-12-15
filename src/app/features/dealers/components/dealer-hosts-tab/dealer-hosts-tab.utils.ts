import { ApiHostLocation } from '@core/services/hosts/hosts.interfaces';

import { SINGLE_DEALER_HOST_ACTIVE_STATUS_ID } from '../../constants/single-dealer-host-table.constants';
import { SingleDealerHostRow } from './dealer-hosts-tab.interfaces';

/**
 * Maps an API host to a row of the single-dealer Hosts table.
 *
 * @param host - The API host.
 * @returns The row, with the project's em-dash placeholder for empty text cells.
 */
export function mapDealerHostToRow(host: ApiHostLocation): SingleDealerHostRow {
    return {
        id: host.hostLocationId,
        hostName: host.hostLocationName || '—',
        address: host.addressLine1 || '—',
        city: host.city || '—',
        state: host.state || '—',
        postalCode: host.zip || '—',
        licenseCount: host.totalLicenses ?? 0,
        status: host.statusId === SINGLE_DEALER_HOST_ACTIVE_STATUS_ID ? 'Active' : 'Inactive',
    };
}
