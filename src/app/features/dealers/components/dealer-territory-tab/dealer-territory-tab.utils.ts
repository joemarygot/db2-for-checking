/** Core Imports */
import { ApiHostLocation } from '@core/services/hosts/hosts.interfaces';
import { ApiLicense } from '@core/services/licenses/licenses.interfaces';
import {
    fromBoundaryGeo,
    getTerritoryAreaKm2,
    getTerritoryCenter,
} from '@core/services/territory/territory-geo.util';
import {
    ApiTerritory,
    ApiTerritoryGeoBoundary,
} from '@core/services/territory/territory.interfaces';

/** Shared Imports */
import { formatBusinessHoursWeek, parseBusinessHours } from '@shared/utils';

/** Local Imports */
import { SINGLE_DEALER_HOST_ACTIVE_STATUS_ID } from '../../constants/single-dealer-host-table.constants';
import {
    TerritoryHostCard,
    TerritoryHoursRow,
    UiDealerTerritory,
    UiTerritoryHost,
    UiTerritoryLicense,
} from '../../interfaces/dealer-territory.interfaces';

/** Week order of the Operation Hours list (NTV-519 UAC 5b). */
const WEEK_ORDER: string[] = [
    'Monday',
    'Tuesday',
    'Wednesday',
    'Thursday',
    'Friday',
    'Saturday',
    'Sunday',
];

/** Decimals a territory center coordinate is shown with. */
const COORDINATE_DECIMALS: number = 7;

/**
 * Parses a coordinate the API may send as a number or a numeric string.
 *
 * @param value - Raw latitude or longitude.
 * @returns The number, or null when missing or not numeric.
 */
export function toCoordinate(value: number | string | null | undefined): number | null {
    if (value === null || value === undefined || value === '') return null;

    const parsed = typeof value === 'number' ? value : Number(value);
    return Number.isFinite(parsed) ? parsed : null;
}

/**
 * Formats the territory's creation date as `Month D, YYYY` (e.g. `July 14, 2025`).
 *
 * @param value - ISO timestamp from the API, if any.
 * @returns The formatted date, or the project's em-dash placeholder when missing or invalid.
 */
export function formatTerritoryCreatedDate(value: string | undefined): string {
    if (!value) return '—';

    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return '—';

    return date.toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' });
}

/**
 * Formats the territory's total area in square kilometres (e.g. `15.2 km²`).
 *
 * @param value - Area in km², or null when unknown.
 * @returns The area to one decimal with the unit, or the em-dash placeholder.
 */
export function formatTerritoryArea(value: number | null): string {
    return value === null ? '—' : `${value.toFixed(1)} km²`;
}

/**
 * Formats a territory center coordinate for the General Information card.
 *
 * @param value - Latitude or longitude, or null when unknown.
 * @returns The coordinate, or the em-dash placeholder.
 */
export function formatTerritoryCoordinate(value: number | null): string {
    return value === null ? '—' : `${value}`;
}

/**
 * Rounds a center coordinate to 7 decimals (about 1 cm), the precision the API uses for hosts.
 *
 * @param value - Latitude or longitude.
 * @returns The rounded value.
 */
function roundCoordinate(value: number): number {
    return Number(value.toFixed(COORDINATE_DECIMALS));
}

/**
 * Maps an API territory and its saved shape to what the Territory tab renders.
 *
 * @param territory - The API territory.
 * @param boundary - The territory's saved shape, or null when none was saved.
 * @returns The UI territory; center, area and polygon are null / empty without a shape.
 */
export function mapApiTerritory(
    territory: ApiTerritory,
    boundary: ApiTerritoryGeoBoundary | null = null,
): UiDealerTerritory {
    const coordinates = fromBoundaryGeo(boundary?.boundaryGeo);
    const center = getTerritoryCenter(coordinates);

    return {
        territoryName: territory.territoryName || '—',
        state: territory.state || '—',
        longitude: center ? roundCoordinate(center.longitude) : null,
        latitude: center ? roundCoordinate(center.latitude) : null,
        totalAreaKm2: getTerritoryAreaKm2(coordinates),
        createdAt: territory.createdAt,
        coordinates,
    };
}

/**
 * Maps an API host to a host of the Territory tab.
 *
 * @param host - The API host.
 * @returns The territory host.
 */
export function mapApiHostToTerritoryHost(host: ApiHostLocation): UiTerritoryHost {
    return {
        id: host.hostLocationId,
        name: host.hostLocationName || '—',
        isActive: host.statusId === SINGLE_DEALER_HOST_ACTIVE_STATUS_ID,
        address: host.addressLine1 || '—',
        category: host.category,
        businessHours: host.businessHours,
        licenseCount: host.totalLicenses ?? 0,
        latitude: toCoordinate(host.latitude),
        longitude: toCoordinate(host.longitude),
    };
}

/**
 * Maps an API license to a license row of an expanded host card.
 *
 * @param license - The API license.
 * @returns The license, named by alias, then key; online when the Pi reports online.
 */
export function mapApiLicenseToTerritoryLicense(license: ApiLicense): UiTerritoryLicense {
    return {
        id: license.licenseId ?? license.licenseKey ?? '',
        name: license.alias || license.licenseKey || '—',
        isOnline: license.deviceStatus?.piStatus === true,
    };
}

/**
 * Builds the Operation Hours rows of a host, Monday to Sunday.
 *
 * @param businessHours - The host's weekly hours (day-keyed object or JSON string).
 * @returns One row per day (`10:00 AM - 08:00 PM`, `Closed` or `Open 24 hours`), or an empty
 * array when the host has no hours.
 */
export function buildTerritoryHours(businessHours: unknown): TerritoryHoursRow[] {
    const rows = formatBusinessHoursWeek(parseBusinessHours(businessHours));

    return [...rows].sort((a, b) => WEEK_ORDER.indexOf(a.day) - WEEK_ORDER.indexOf(b.day));
}

/**
 * Maps a territory host to the card the Host section renders.
 *
 * @param host - The territory host.
 * @returns The card, with the project's em-dash placeholder for an empty category or coordinates.
 */
export function mapTerritoryHostToCard(host: UiTerritoryHost): TerritoryHostCard {
    const hasCoordinates = host.latitude !== null && host.longitude !== null;

    return {
        id: host.id,
        name: host.name,
        isActive: host.isActive,
        status: host.isActive ? 'Active' : 'Inactive',
        address: host.address,
        category: host.category || '—',
        licenseCount: host.licenseCount,
        hours: buildTerritoryHours(host.businessHours),
        coordinates: hasCoordinates ? `${host.latitude}, ${host.longitude}` : '—',
    };
}
