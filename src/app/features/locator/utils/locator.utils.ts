/** Third Party Imports */
import { area, difference, featureCollection, polygon } from '@turf/turf';

/** Core Imports */
import {
    ApiLocatorHost,
    ApiLocatorTerritory,
    LocatorLicenseState,
} from '@core/services/locator/dealer-locator.interfaces';

/** Local Imports */
import { LOCATOR_CATEGORY_ICONS, LOCATOR_HEALTH_STATES } from '../constants/locator.constants';
import {
    LocatorHealthFilter,
    LocatorHostFilters,
    LocatorHostRow,
    LocatorHostStatus,
} from '../interfaces/locator.interfaces';

/** Pin outline in a 28 × 38 box. */
const PIN_PATH =
    'M27.27 13.78C27.27 10.13 25.84 6.62 23.28 4.04C20.72 1.45 17.25 0 13.64 0C10.02 0 6.55 1.45 3.99 4.04C1.44 6.62 0 10.13 0 13.78C0 17.22 1.28 20.53 3.58 23.06C3.58 23.06 11.06 31.39 13.13 37.13C13.21 37.35 13.43 37.5 13.65 37.5C13.87 37.5 14.08 37.35 14.16 37.13C16.23 31.39 23.71 23.06 23.71 23.06C26 20.53 27.28 17.21 27.27 13.78Z';

/** Screen health of a set of hosts. */
export interface LocatorHealth {
    /** Licenses in total. */
    total: number;
    /** Licenses playing. */
    playing: number;
    /** Count and bar width per state. */
    states: { key: LocatorHealthFilter; label: string; count: number; width: string }[];
}

/**
 * Returns the connection state of a host: inactive wins, then offline, then pending.
 *
 * @param host - Host record.
 * @returns The state.
 */
export function hostStatus(host: ApiLocatorHost): LocatorHostStatus {
    if (!host.isActive) return 'inactive';
    if (host.licenses.some((license) => license.state === 'offline')) return 'offline';
    if (host.licenses.some((license) => license.state === 'pending')) return 'pending';
    return 'online';
}

/**
 * Maps a host record to a list row.
 *
 * @param host - Host record.
 * @returns The row.
 */
export function toHostRow(host: ApiLocatorHost): LocatorHostRow {
    const cityLine = [host.city, host.state, host.zip].filter(Boolean).join(' ');

    return {
        host,
        status: hostStatus(host),
        cityLine,
        addressLine: [host.address, cityLine].filter(Boolean).join(', '),
        coordinates: `${host.latitude.toFixed(7)}, ${host.longitude.toFixed(7)}`,
    };
}

/**
 * Narrows host rows by the health count, the search text and the Filter dropdown.
 *
 * @param rows - Every row of the territory.
 * @param filters - Search and filters.
 * @returns The rows that match.
 */
export function filterHostRows(
    rows: LocatorHostRow[],
    filters: LocatorHostFilters,
): LocatorHostRow[] {
    const term = filters.search.trim().toLowerCase();

    return rows.filter((row) => {
        const states: LocatorLicenseState[] = row.host.licenses.map((license) => license.state);
        const health = filters.health;
        const matchesHealth =
            !health ||
            (health === 'playing' && row.status === 'online') ||
            (health === 'pending' && row.status === 'pending') ||
            (health === 'offline' && row.status === 'offline') ||
            (health === 'not-installed' && states.includes('not-installed'));
        const text = [row.host.name, ...row.host.licenses.map((license) => license.alias)]
            .join(' ')
            .toLowerCase();

        return (
            matchesHealth &&
            (!filters.categories.length || filters.categories.includes(row.host.category)) &&
            (!filters.statuses.length ||
                filters.statuses.includes(row.host.isActive ? 'Active' : 'Inactive')) &&
            (!filters.licenseStates.length ||
                states.some((state) => filters.licenseStates.includes(state))) &&
            (!term || text.includes(term))
        );
    });
}

/**
 * Counts the licenses of hosts by state.
 *
 * @param hosts - Hosts to count.
 * @returns Totals and bar widths.
 */
export function healthOf(hosts: ApiLocatorHost[]): LocatorHealth {
    const licenses = hosts.flatMap((host) => host.licenses);
    const states = LOCATOR_HEALTH_STATES.map((state) => {
        const count = licenses.filter((license) => license.state === state.key).length;
        return {
            ...state,
            count,
            width: licenses.length ? `${(count / licenses.length) * 100}%` : '0%',
        };
    });

    return { total: licenses.length, playing: states[0].count, states };
}

/**
 * Returns the icon file of a host category.
 *
 * @param category - Host category.
 * @returns Path of the icon.
 */
export function categoryIcon(category: string): string {
    return `assets/locator/${LOCATOR_CATEGORY_ICONS[category.toLowerCase()] ?? 'cat-big-buildings'}.svg`;
}

/**
 * Builds the markup of a map pin in the host's status colour with its category icon.
 *
 * @param row - Host row.
 * @param isSelected - Whether the pin is highlighted.
 * @returns The pin markup.
 */
export function pinHtml(row: LocatorHostRow, isSelected: boolean): string {
    const selected = isSelected ? ' locator-pin--selected' : '';

    return `<span class="locator-pin locator-pin--${row.status}${selected}"><svg viewBox="0 0 27.3 37.5"><path d="${PIN_PATH}"/></svg><img src="${categoryIcon(row.host.category)}" alt="" /></span>`;
}

/**
 * Formats an area in square kilometres.
 *
 * @param area - Area.
 * @returns For example `1,486.4 km²`.
 */
export function formatArea(area: number): string {
    return `${area.toLocaleString('en-US', { maximumFractionDigits: 1 })} km²`;
}

/**
 * Formats an ISO date as `Mar 12, 2025`.
 *
 * @param iso - ISO date.
 * @returns The date.
 */
export function formatDate(iso: string): string {
    return new Date(iso).toLocaleDateString('en-US', {
        month: 'short',
        day: 'numeric',
        year: 'numeric',
    });
}

/**
 * Builds the Territory details rows.
 *
 * @param territory - Territory shown.
 * @returns Label and value pairs.
 */
export function detailRowsOf(territory: ApiLocatorTerritory): { label: string; value: string }[] {
    return [
        { label: 'State', value: territory.state },
        { label: 'Total area', value: formatArea(territory.areaSquareKm) },
        { label: 'Centre', value: `${territory.latitude}, ${territory.longitude}` },
        { label: 'Created', value: formatDate(territory.createdAt) },
    ];
}

/**
 * Tells whether a point lies inside an outline.
 *
 * @param point - `[latitude, longitude]`.
 * @param ring - Outline.
 * @returns True when inside.
 */
export function isInsideRing(point: [number, number], ring: [number, number][]): boolean {
    let inside = false;
    for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
        const [yi, xi] = ring[i];
        const [yj, xj] = ring[j];
        if (
            yi > point[0] !== yj > point[0] &&
            point[1] < ((xj - xi) * (point[0] - yi)) / (yj - yi) + xi
        ) {
            inside = !inside;
        }
    }
    return inside;
}

/**
 * Tells whether two outlines overlap, by testing each corner against the other outline.
 *
 * @param first - First outline.
 * @param second - Second outline.
 * @returns True when they overlap.
 */
export function ringsOverlap(first: [number, number][], second: [number, number][]): boolean {
    return (
        first.some((point) => isInsideRing(point, second)) ||
        second.some((point) => isInsideRing(point, first))
    );
}

/**
 * Measures an outline.
 *
 * @param ring - Outline.
 * @returns Area in square kilometres.
 */
export function ringArea(ring: [number, number][]): number {
    const scale = Math.cos((ring[0][0] * Math.PI) / 180) * 111.32;
    let twice = 0;
    ring.forEach(([lat, lng], index) => {
        const [nextLat, nextLng] = ring[(index + 1) % ring.length];
        twice += lng * scale * (nextLat * 110.574) - nextLng * scale * (lat * 110.574);
    });
    return Math.abs(twice) / 2;
}

/**
 * Finds the centre of an outline.
 *
 * @param ring - Outline.
 * @returns `[latitude, longitude]`, seven decimals.
 */
export function ringCenter(ring: [number, number][]): [number, number] {
    const lat = ring.reduce((sum, point) => sum + point[0], 0) / ring.length;
    const lng = ring.reduce((sum, point) => sum + point[1], 0) / ring.length;
    return [+lat.toFixed(7), +lng.toFixed(7)];
}

/**
 * Draws outlines as an SVG path in a 200 × 200 box.
 *
 * @param rings - Outlines.
 * @returns The path data.
 */
export function ringsToPath(rings: [number, number][][]): string {
    const points = rings.flat();
    const north = Math.max(...points.map((point) => point[0]));
    const south = Math.min(...points.map((point) => point[0]));
    const east = Math.max(...points.map((point) => point[1]));
    const west = Math.min(...points.map((point) => point[1]));
    const scale = 180 / Math.max(east - west, north - south, 0.0001);

    return rings
        .map(
            (ring) =>
                ring
                    .map(
                        ([lat, lng], index) =>
                            `${index ? 'L' : 'M'}${(10 + (lng - west) * scale).toFixed(1)} ${(10 + (north - lat) * scale).toFixed(1)}`,
                    )
                    .join(' ') + 'Z',
        )
        .join(' ');
}

/**
 * Cuts the parts that sit inside other outlines off an outline.
 *
 * @remarks
 * Corners are added where the new outline crosses the edges of the others, so the shape
 * follows their borders. When the cut leaves several separate pieces, the biggest one is kept.
 *
 * @param ring - Outline to clip, `[latitude, longitude]` corners.
 * @param others - Outlines to cut away.
 * @returns The clipped outline, or null when nothing is left or it cannot be clipped.
 */
export function clipRing(
    ring: [number, number][],
    others: [number, number][][],
): [number, number][] | null {
    const toCoordinates = (points: [number, number][]): number[][] => {
        const coordinates = points.map(([lat, lng]) => [lng, lat]);
        return [...coordinates, coordinates[0]];
    };

    try {
        let remaining = polygon([toCoordinates(ring)]);
        for (const other of others) {
            if (other.length < 3) continue;
            const result = difference(
                featureCollection([remaining, polygon([toCoordinates(other)])]),
            );
            if (!result) return null;
            if (result.geometry.type === 'Polygon') {
                remaining = polygon(result.geometry.coordinates);
            } else {
                const biggest = result.geometry.coordinates
                    .map((coordinates) => polygon(coordinates))
                    .sort((a, b) => area(b) - area(a))[0];
                remaining = biggest;
            }
        }
        const outer = remaining.geometry.coordinates[0];
        const points = outer
            .slice(0, -1)
            .map(([lng, lat]) => [+lat.toFixed(7), +lng.toFixed(7)] as [number, number]);
        return points.length >= 3 ? points : null;
    } catch {
        return null;
    }
}
