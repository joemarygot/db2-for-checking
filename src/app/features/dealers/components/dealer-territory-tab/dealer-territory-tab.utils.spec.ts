import { ApiHostLocation } from '@core/services/hosts/hosts.interfaces';
import { ApiLicense } from '@core/services/licenses/licenses.interfaces';
import {
    ApiTerritory,
    ApiTerritoryGeoBoundary,
} from '@core/services/territory/territory.interfaces';

import { UiTerritoryHost } from '../../interfaces/dealer-territory.interfaces';
import {
    buildTerritoryHours,
    formatTerritoryArea,
    formatTerritoryCoordinate,
    formatTerritoryCreatedDate,
    mapApiHostToTerritoryHost,
    mapApiLicenseToTerritoryLicense,
    mapApiTerritory,
    mapTerritoryHostToCard,
    toCoordinate,
} from './dealer-territory-tab.utils';

/** Builds a host, overridable per test. */
function buildHost(overrides: Partial<UiTerritoryHost> = {}): UiTerritoryHost {
    return {
        id: 'h-1',
        name: 'Summit Fitness',
        isActive: true,
        address: '123 Main St',
        category: 'Gym',
        businessHours: {
            mon: { open: '10:00', close: '20:00' },
            sat: { open: '09:00', close: '20:00' },
            sun: { open: '10:00', close: '18:00' },
        },
        licenseCount: 2,
        latitude: 39.7415974,
        longitude: -104.9933819,
        ...overrides,
    };
}

/** Builds an API territory as `GET /api/territories` returns it today (no polygon). */
function buildApiTerritory(overrides: Partial<ApiTerritory> = {}): ApiTerritory {
    return {
        territoryId: 't-1',
        territoryName: 'Bisayuh',
        ownerId: 'dealer-1',
        region: 'Region 2',
        state: 'CA',
        country: 'US',
        metadata: { mapColor: 'hsl(204, 70%, 50%)' },
        statusId: 1,
        createdAt: '2026-05-06T02:50:51.805Z',
        updatedAt: null,
        ...overrides,
    };
}

describe('formatTerritoryCreatedDate', () => {
    it('[NTV-519 AC3a] formats as Month D, YYYY', () => {
        expect(formatTerritoryCreatedDate('2025-07-14T12:00:00Z')).toBe('July 14, 2025');
    });

    it('[NTV-519 AC3a] has no leading zero on the day', () => {
        expect(formatTerritoryCreatedDate('2025-07-04T12:00:00Z')).toBe('July 4, 2025');
    });

    it('returns the em dash placeholder for a missing or invalid value', () => {
        expect(formatTerritoryCreatedDate(undefined)).toBe('—');
        expect(formatTerritoryCreatedDate('not-a-date')).toBe('—');
    });
});

describe('formatTerritoryArea', () => {
    it('[NTV-519 AC3a] formats as km² to one decimal', () => {
        expect(formatTerritoryArea(15.2)).toBe('15.2 km²');
        expect(formatTerritoryArea(15)).toBe('15.0 km²');
    });

    it('returns the em dash placeholder when the area is unknown', () => {
        expect(formatTerritoryArea(null)).toBe('—');
    });
});

describe('formatTerritoryCoordinate', () => {
    it('prints a known coordinate and the em dash for an unknown one', () => {
        expect(formatTerritoryCoordinate(42.1114339)).toBe('42.1114339');
        expect(formatTerritoryCoordinate(null)).toBe('—');
    });
});

describe('toCoordinate', () => {
    it('parses numbers and numeric strings, and rejects anything else', () => {
        expect(toCoordinate(41.5)).toBe(41.5);
        expect(toCoordinate('41.8958088')).toBe(41.8958088);
        expect(toCoordinate('')).toBeNull();
        expect(toCoordinate(null)).toBeNull();
        expect(toCoordinate(undefined)).toBeNull();
        expect(toCoordinate('abc')).toBeNull();
    });
});

describe('mapApiTerritory', () => {
    it('maps name, state and created date from the API', () => {
        const territory = mapApiTerritory(buildApiTerritory());

        expect(territory.territoryName).toBe('Bisayuh');
        expect(territory.state).toBe('CA');
        expect(territory.createdAt).toBe('2026-05-06T02:50:51.805Z');
    });

    it('leaves polygon, area and center empty when no shape was saved', () => {
        const territory = mapApiTerritory(buildApiTerritory(), null);

        expect(territory.coordinates).toEqual([]);
        expect(territory.totalAreaKm2).toBeNull();
        expect(territory.latitude).toBeNull();
        expect(territory.longitude).toBeNull();
    });

    it('takes polygon, area and center from the saved shape', () => {
        const boundary: ApiTerritoryGeoBoundary = {
            boundaryId: 'b-1',
            territoryId: 't-1',
            boundaryGeo: JSON.stringify({
                type: 'Polygon',
                coordinates: [
                    [
                        [0, 0],
                        [0.1, 0],
                        [0.1, 0.1],
                        [0, 0.1],
                        [0, 0],
                    ],
                ],
            }),
            label: null,
            createdAt: '2026-05-06T02:50:51.805Z',
        };
        const territory = mapApiTerritory(buildApiTerritory(), boundary);

        expect(territory.coordinates).toEqual([
            [0, 0],
            [0, 0.1],
            [0.1, 0.1],
            [0.1, 0],
        ]);
        expect(territory.latitude).toBe(0.05);
        expect(territory.longitude).toBe(0.05);
        expect(territory.totalAreaKm2).toBeCloseTo(123.6, 0);
    });

    it('uses the em dash placeholder for a missing state', () => {
        expect(mapApiTerritory(buildApiTerritory({ state: null })).state).toBe('—');
    });
});

describe('mapApiHostToTerritoryHost', () => {
    const apiHost = {
        hostLocationId: 'h-9',
        hostLocationName: 'Prens Host',
        addressLine1: '3202 W Chicago Ave, Chicago, IL 60651',
        category: 'Chicken restaurant',
        statusId: 1,
        totalLicenses: 3,
        latitude: '41.8958088',
        longitude: '-87.7068214',
        businessHours: { mon: { open: '08:00', close: '17:00' } },
    } as unknown as ApiHostLocation;

    it('maps the API host fields', () => {
        expect(mapApiHostToTerritoryHost(apiHost)).toEqual({
            id: 'h-9',
            name: 'Prens Host',
            isActive: true,
            address: '3202 W Chicago Ave, Chicago, IL 60651',
            category: 'Chicken restaurant',
            businessHours: { mon: { open: '08:00', close: '17:00' } },
            licenseCount: 3,
            latitude: 41.8958088,
            longitude: -87.7068214,
        });
    });

    it('marks a host inactive when its status is not active', () => {
        const host = { ...apiHost, statusId: 2 } as ApiHostLocation;

        expect(mapApiHostToTerritoryHost(host).isActive).toBe(false);
    });

    it('counts zero licenses when the API omits the total', () => {
        const host = { ...apiHost, totalLicenses: undefined } as ApiHostLocation;

        expect(mapApiHostToTerritoryHost(host).licenseCount).toBe(0);
    });
});

describe('mapApiLicenseToTerritoryLicense', () => {
    it('names the license by alias and reads online from the Pi status', () => {
        const license = {
            licenseId: 'l-1',
            licenseKey: 'key-1',
            alias: 'License # 818',
            deviceStatus: { piStatus: true },
        } as unknown as ApiLicense;

        expect(mapApiLicenseToTerritoryLicense(license)).toEqual({
            id: 'l-1',
            name: 'License # 818',
            isOnline: true,
        });
    });

    it('falls back to the license key and offline when alias and status are missing', () => {
        const license = { licenseId: 'l-2', licenseKey: 'key-2', alias: null } as ApiLicense;

        expect(mapApiLicenseToTerritoryLicense(license)).toEqual({
            id: 'l-2',
            name: 'key-2',
            isOnline: false,
        });
    });

    it('[NTV-519 E14] uses an empty id and the em dash name when id, key and alias are missing', () => {
        const license = { alias: null } as unknown as ApiLicense;

        expect(mapApiLicenseToTerritoryLicense(license)).toEqual({
            id: '',
            name: '—',
            isOnline: false,
        });
    });
});

describe('buildTerritoryHours', () => {
    it('[NTV-519 AC5b] lists Monday to Sunday, not Sunday first', () => {
        const days = buildTerritoryHours(buildHost().businessHours).map((row) => row.day);

        expect(days).toEqual([
            'Monday',
            'Tuesday',
            'Wednesday',
            'Thursday',
            'Friday',
            'Saturday',
            'Sunday',
        ]);
    });

    it('[NTV-519 AC5b] formats hours as hh:mm AM - hh:mm PM', () => {
        const rows = buildTerritoryHours(buildHost().businessHours);

        expect(rows[0].hours).toBe('10:00 AM - 08:00 PM');
        expect(rows[5].hours).toBe('09:00 AM - 08:00 PM');
        expect(rows[6].hours).toBe('10:00 AM - 06:00 PM');
    });

    it('shows days without hours as Closed', () => {
        expect(buildTerritoryHours(buildHost().businessHours)[1].hours).toBe('Closed');
    });

    it('returns no rows when the host has no hours', () => {
        expect(buildTerritoryHours({})).toEqual([]);
        expect(buildTerritoryHours(null)).toEqual([]);
    });
});

describe('mapTerritoryHostToCard', () => {
    it('[NTV-519 AC5c] carries the license count from the host', () => {
        expect(mapTerritoryHostToCard(buildHost()).licenseCount).toBe(2);
    });

    it('[NTV-519 AC4b] maps the status badge from isActive', () => {
        expect(mapTerritoryHostToCard(buildHost({ isActive: true })).status).toBe('Active');
        expect(mapTerritoryHostToCard(buildHost({ isActive: false })).status).toBe('Inactive');
    });

    it('[NTV-519 AC5d] formats coordinates as "lat, lng"', () => {
        expect(mapTerritoryHostToCard(buildHost()).coordinates).toBe('39.7415974, -104.9933819');
    });

    it('uses the em dash placeholder when the host has no coordinates', () => {
        expect(mapTerritoryHostToCard(buildHost({ latitude: null })).coordinates).toBe('—');
    });

    it('[NTV-519 AC5a] uses the em dash placeholder for an empty category', () => {
        expect(mapTerritoryHostToCard(buildHost({ category: '' })).category).toBe('—');
    });

    it('[NTV-519 E1] counts zero licenses for a host with none', () => {
        expect(mapTerritoryHostToCard(buildHost({ licenseCount: 0 })).licenseCount).toBe(0);
    });

    it('[NTV-519 E2] uses the em dash placeholder when the category is missing', () => {
        const host = buildHost({ category: undefined as unknown as string });

        expect(mapTerritoryHostToCard(host).category).toBe('—');
    });
});
