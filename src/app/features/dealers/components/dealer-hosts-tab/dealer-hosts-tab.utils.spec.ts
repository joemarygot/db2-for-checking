import { ApiHostLocation } from '@core/services/hosts/hosts.interfaces';

import { mapDealerHostToRow } from './dealer-hosts-tab.utils';

/** Builds a minimal host, overridable per test. */
function buildHost(overrides: Partial<ApiHostLocation> = {}): ApiHostLocation {
    return {
        hostLocationId: 'host-1',
        hostLocationName: 'Front Counter',
        addressLine1: '123 Main St',
        city: 'Austin',
        state: 'TX',
        zip: '73301',
        totalLicenses: 4,
        statusId: 1,
        ...overrides,
    } as ApiHostLocation;
}

describe('mapDealerHostToRow', () => {
    it('[NTV-517 AC1.1] carries the host identity fields', () => {
        const row = mapDealerHostToRow(buildHost());

        expect(row).toMatchObject({
            id: 'host-1',
            hostName: 'Front Counter',
            address: '123 Main St',
            city: 'Austin',
            state: 'TX',
            postalCode: '73301',
            licenseCount: 4,
        });
    });

    it('[NTV-517 AC2.1] maps the active status id to Active', () => {
        const row = mapDealerHostToRow(buildHost({ statusId: 1 }));

        expect(row.status).toBe('Active');
    });

    it('[NTV-517 AC2.1] maps any other status id to Inactive', () => {
        const row = mapDealerHostToRow(buildHost({ statusId: 2 }));

        expect(row.status).toBe('Inactive');
    });

    it('[NTV-517 E9] falls back to the em-dash placeholder for empty text fields', () => {
        const row = mapDealerHostToRow(
            buildHost({
                hostLocationName: '',
                addressLine1: '',
                city: '',
                state: '',
                zip: '',
            }),
        );

        expect(row).toMatchObject({
            hostName: '—',
            address: '—',
            city: '—',
            state: '—',
            postalCode: '—',
        });
    });

    it('[NTV-517 E9] falls back to 0 when totalLicenses is missing', () => {
        const row = mapDealerHostToRow(
            buildHost({ totalLicenses: undefined as unknown as number }),
        );

        expect(row.licenseCount).toBe(0);
    });
});
