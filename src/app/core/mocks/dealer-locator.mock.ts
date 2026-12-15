/** Core Imports */
import {
    ApiLocatorHost,
    LocatorLicenseState,
} from '@core/services/locator/dealer-locator.interfaces';
import {
    ApiLocatorAdminTerritory,
    ApiLocatorDealer,
    CreateLocatorTerritoryDto,
    LocatorDealerRisk,
    MergeLocatorTerritoriesDto,
    UnassignLocatorTerritoriesDto,
    UpdateLocatorTerritoryDto,
} from '@core/services/locator/locator.interfaces';

/** Local Imports */
import { MockRoute } from './mock-backend.types';
import { makeId, single } from './mock-backend.util';
import { MOCK_HOST_IDS } from './people.mock';

/** A `[latitude, longitude]` point. */
type Point = [number, number];

/** Dealer that the Dealer Locator signs in as. */
const SIGNED_IN_DEALER_ID = 'locator-dealer-1';

/** Outline of the signed-in dealer's main territory. */
const AUSTIN_OUTLINE: Point[] = [
    [30.52, -97.96],
    [30.53, -97.66],
    [30.44, -97.57],
    [30.33, -97.58],
    [30.18, -97.62],
    [30.09, -97.72],
    [30.11, -97.9],
    [30.24, -97.94],
    [30.34, -98.0],
    [30.45, -97.99],
];

/** Hosts that exist in the Hosts list: name, category, address, latitude, longitude. */
const LINKED_HOSTS: [string, string, string, number, number][] = [
    ['Barton Springs Taqueria', 'Restaurant', '2201 Barton Springs Rd', 30.2641, -97.7713],
    ['Republic Square Coffee', 'Coffee Shop', '422 Guadalupe St', 30.2678, -97.7471],
    ['Hill Country Fitness', 'Gym', '9500 Research Blvd', 30.3872, -97.7404],
];

/** First words of the sample host names. */
const FIRST_WORDS: string[] = [
    'Plaza',
    'Sunrise',
    'Main Street',
    'Harbor View',
    'Bean & Leaf',
    'Iron Works',
    'Bright Smile',
    'Quick Lube',
    'Glow Studio',
    'Oak Hill',
    'Lantern',
    'Cedar Park',
    'Blue Bonnet',
];

/** Category with its matching second word. */
const KINDS: [string, string][] = [
    ['Restaurant', 'Diner'],
    ['Pharmacy', 'Pharmacy'],
    ['Gym', 'Gym'],
    ['Coffee Shop', 'Cafe'],
    ['Retail', 'Market'],
    ['Hotel', 'Hotel'],
    ['Dentist', 'Dental'],
    ['Car Wash', 'Auto Spa'],
    ['Library', 'Reading Room'],
    ['Salon', 'Salon'],
];

/** Opening hours shared by the sample hosts. */
const HOURS: ApiLocatorHost['businessHours'] = [
    'Monday',
    'Tuesday',
    'Wednesday',
    'Thursday',
    'Friday',
    'Saturday',
    'Sunday',
].map((day, index) => ({
    day,
    hours:
        index === 6
            ? '10:00 AM - 06:00 PM'
            : index === 5
              ? '09:00 AM - 08:00 PM'
              : '10:00 AM - 08:00 PM',
}));

/** A group of sample hosts around one city. */
interface HostCluster {
    /** City name. */
    city: string;
    /** First three digits of the ZIP codes. */
    zip: string;
    /** Centre of the group. */
    center: Point;
    /** Spread in degrees. */
    spread: number;
    /** Number of hosts. */
    count: number;
}

/** Sample host groups; the first is the signed-in dealer's city. */
const CLUSTERS: HostCluster[] = [
    { city: 'Austin', zip: '787', center: [30.31, -97.76], spread: 0.15, count: 44 },
    { city: 'Round Rock', zip: '786', center: [30.76, -97.7], spread: 0.07, count: 7 },
    { city: 'San Antonio', zip: '782', center: [29.45, -98.5], spread: 0.12, count: 9 },
    { city: 'Houston', zip: '770', center: [29.78, -95.4], spread: 0.13, count: 10 },
    { city: 'Dallas', zip: '752', center: [32.8, -96.8], spread: 0.12, count: 9 },
    { city: 'Fort Worth', zip: '761', center: [32.75, -97.38], spread: 0.1, count: 7 },
    { city: 'Galveston', zip: '775', center: [29.3, -94.85], spread: 0.07, count: 5 },
    { city: 'Beaumont', zip: '777', center: [30.08, -94.12], spread: 0.07, count: 5 },
    { city: 'Corpus Christi', zip: '784', center: [27.78, -97.42], spread: 0.09, count: 6 },
    { city: 'Waco', zip: '767', center: [31.55, -97.15], spread: 0.08, count: 6 },
    { city: 'El Paso', zip: '799', center: [31.76, -106.49], spread: 0.1, count: 7 },
    { city: 'Lubbock', zip: '794', center: [33.58, -101.86], spread: 0.08, count: 6 },
    { city: 'Amarillo', zip: '791', center: [35.22, -101.83], spread: 0.08, count: 6 },
    { city: 'Tyler', zip: '757', center: [32.35, -95.3], spread: 0.07, count: 5 },
    { city: 'Laredo', zip: '780', center: [27.5, -99.5], spread: 0.08, count: 5 },
    { city: 'McAllen', zip: '785', center: [26.2, -98.23], spread: 0.08, count: 6 },
    { city: 'Midland', zip: '797', center: [32.0, -102.08], spread: 0.07, count: 5 },
    { city: 'Abilene', zip: '796', center: [32.45, -99.73], spread: 0.07, count: 5 },
    { city: 'College Station', zip: '778', center: [30.63, -96.33], spread: 0.07, count: 5 },
    { city: 'San Angelo', zip: '769', center: [31.46, -100.44], spread: 0.07, count: 4 },
    { city: 'Wichita Falls', zip: '763', center: [33.91, -98.49], spread: 0.07, count: 4 },
    { city: 'Lufkin', zip: '759', center: [31.34, -94.73], spread: 0.06, count: 4 },
];

/**
 * Picks the state of a host's license so every territory shows every state.
 *
 * @param host - Host position.
 * @param license - License position.
 * @returns The state.
 */
function licenseState(host: number, license: number): LocatorLicenseState {
    if (host % 11 === 5) return 'offline';
    if (host % 9 === 4) return license ? 'playing' : 'pending';
    if (host % 7 === 6 && license === 2) return 'not-installed';
    return 'playing';
}

/**
 * Builds one sample host.
 *
 * @param cluster - Group the host belongs to.
 * @param index - Position inside the group.
 * @param serial - Position across every group, for unique ids.
 * @returns The host.
 */
function buildHost(cluster: HostCluster, index: number, serial: number): ApiLocatorHost {
    const linked = serial < LINKED_HOSTS.length ? LINKED_HOSTS[serial] : undefined;
    const [category, suffix] = KINDS[serial % KINDS.length];
    const angle = index * 2.39996;
    const reach = Math.sqrt((index + 1) / cluster.count);

    return {
        hostKey: `locator-host-${serial + 1}`,
        hostLocationId: linked ? MOCK_HOST_IDS[serial] : null,
        name: linked?.[0] ?? `${FIRST_WORDS[serial % FIRST_WORDS.length]} ${suffix}`,
        category: linked?.[1] ?? category,
        isActive: serial % 17 !== 13,
        address: linked?.[2] ?? `${200 + serial * 13} Ranch Road`,
        city: cluster.city,
        state: 'TX',
        zip: `${cluster.zip}${String(1 + (index % 40)).padStart(2, '0')}`,
        latitude: linked?.[3] ?? cluster.center[0] + Math.sin(angle) * reach * cluster.spread,
        longitude:
            linked?.[4] ?? cluster.center[1] + Math.cos(angle) * reach * cluster.spread * 1.07,
        photoUrl: `https://picsum.photos/seed/locator${serial + 1}/320/160`,
        businessHours: HOURS,
        licenses: Array.from({ length: serial % 5 === 0 ? 4 : 3 }, (_, order) => ({
            licenseId: `locator-license-${serial + 1}-${order + 1}`,
            alias: `License #${101 + serial * 4 + order}`,
            state: licenseState(serial, order),
        })),
    };
}

/** Every sample host; a territory holds the ones inside its outline. */
const HOST_POOL: ApiLocatorHost[] = CLUSTERS.reduce<ApiLocatorHost[]>(
    (all, cluster) =>
        all.concat(
            Array.from({ length: cluster.count }, (_, index) =>
                buildHost(cluster, index, all.length + index),
            ),
        ),
    [],
);

/**
 * Builds a rough outline around a centre.
 *
 * @param center - Centre point.
 * @param radius - Radius in degrees of latitude.
 * @returns The outline.
 */
function ringAround(center: Point, radius: number): Point[] {
    return Array.from({ length: 10 }, (_, index) => {
        const angle = (index / 10) * Math.PI * 2;
        const reach = radius * (0.85 + 0.2 * Math.sin(index * 1.7));
        return [
            +(center[0] + Math.sin(angle) * reach).toFixed(4),
            +(center[1] + Math.cos(angle) * reach * 1.15).toFixed(4),
        ] as Point;
    });
}

/**
 * Tells whether a point lies inside an outline.
 *
 * @param point - Point to test.
 * @param ring - Outline.
 * @returns True when inside.
 */
function isInside(point: Point, ring: Point[]): boolean {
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
 * Measures the area of outlines.
 *
 * @param rings - Outlines.
 * @returns Area in square kilometres, one decimal.
 */
function areaOf(rings: Point[][]): number {
    const total = rings.reduce((sum, ring) => {
        const scale = Math.cos((ring[0][0] * Math.PI) / 180) * 111.32;
        let twice = 0;
        ring.forEach(([lat, lng], index) => {
            const [nextLat, nextLng] = ring[(index + 1) % ring.length];
            twice += lng * scale * (nextLat * 110.574) - nextLng * scale * (lat * 110.574);
        });
        return sum + Math.abs(twice) / 2;
    }, 0);
    return Math.round(total * 10) / 10;
}

/**
 * Finds the centre of outlines.
 *
 * @param rings - Outlines.
 * @returns The centre, four decimals.
 */
function centerOf(rings: Point[][]): Point {
    const points = rings.flat();
    const lat = points.reduce((sum, point) => sum + point[0], 0) / points.length;
    const lng = points.reduce((sum, point) => sum + point[1], 0) / points.length;
    return [+lat.toFixed(4), +lng.toFixed(4)];
}

/** Shape of a seeded territory before its hosts and measures are worked out. */
interface TerritorySeed {
    /** Territory id. */
    territoryId: string;
    /** Territory name. */
    name: string;
    /** Owners. */
    dealerIds: string[];
    /** Outlines. */
    rings: Point[][];
    /** ISO creation date. */
    createdAt: string;
    /** Merge colour. */
    color?: string;
}

/**
 * Completes a territory with its kind, measures and hosts.
 *
 * @param seed - Territory fields.
 * @returns The territory.
 */
function toTerritory(seed: TerritorySeed): ApiLocatorAdminTerritory {
    const [latitude, longitude] = centerOf(seed.rings);
    return {
        territoryId: seed.territoryId,
        name: seed.name,
        kind: !seed.dealerIds.length
            ? 'unassigned'
            : seed.rings.length > 1
              ? 'merged'
              : 'individual',
        dealerIds: seed.dealerIds,
        color: seed.color ?? null,
        state: 'Texas',
        areaSquareKm: areaOf(seed.rings),
        latitude,
        longitude,
        createdAt: seed.createdAt,
        healthCheckedAt: new Date().toISOString(),
        rings: seed.rings,
        hosts: HOST_POOL.filter((host) =>
            seed.rings.some((ring) => isInside([host.latitude, host.longitude], ring)),
        ),
    };
}

/** Sample dealers: id, name, initials, colour, active, risk, age in months, unassigned share. */
const DEALER_SEEDS: [string, string, string, string, boolean, LocatorDealerRisk, number, number][] =
    [
        [SIGNED_IN_DEALER_ID, 'Lone Star Signage', 'LS', '#F7931E', true, 'on-track', 26, 8],
        ['locator-dealer-2', 'Alamo Screens', 'AS', '#3D7BF7', true, 'at-risk', 14, 22],
        ['locator-dealer-3', 'Bayou Media Group', 'BM', '#1FA38A', true, 'on-track', 31, 5],
        ['locator-dealer-4', 'Metroplex Displays', 'MD', '#B55BB0', true, 'high-risk', 7, 35],
        ['locator-dealer-5', 'Cowtown Digital', 'CD', '#E73535', false, 'at-risk', 2, 41],
        ['locator-dealer-6', 'Gulf Signal Co', 'GS', '#5B4BD6', true, 'on-track', 19, 12],
        ['locator-dealer-7', 'Coastal Bend Media', 'CB', '#0E9F6E', true, 'on-track', 3, 18],
        ['locator-dealer-8', 'Prairie View Networks', 'PV', '#C27C0E', true, 'at-risk', 11, 9],
        ['locator-dealer-9', 'Pecos Valley AV', 'PA', '#2563EB', false, 'high-risk', 1, 60],
        ['locator-dealer-10', 'Red River Displays', 'RR', '#DB2777', true, 'on-track', 40, 3],
        ['locator-dealer-11', 'Sun City Signs', 'SC', '#0891B2', true, 'on-track', 22, 7],
        ['locator-dealer-12', 'Llano Estacado Media', 'LE', '#CA8A04', true, 'at-risk', 16, 19],
        ['locator-dealer-13', 'Panhandle Screens', 'PS', '#9333EA', true, 'on-track', 28, 6],
        ['locator-dealer-14', 'Piney Woods Digital', 'PW', '#16A34A', true, 'on-track', 12, 11],
        ['locator-dealer-15', 'Rio Grande Displays', 'RG', '#EA580C', true, 'high-risk', 5, 44],
        ['locator-dealer-16', 'Valley View Media', 'VV', '#0D9488', true, 'on-track', 33, 4],
        ['locator-dealer-17', 'Permian Pixel', 'PP', '#DC2626', true, 'at-risk', 9, 27],
        ['locator-dealer-18', 'Big Country Signage', 'BC', '#4F46E5', true, 'on-track', 24, 8],
        ['locator-dealer-19', 'Aggieland AV', 'AA', '#7C2D12', false, 'at-risk', 4, 38],
        ['locator-dealer-20', 'Concho Valley Screens', 'CV', '#0284C7', true, 'on-track', 18, 13],
        ['locator-dealer-21', 'Red Dirt Media', 'RD', '#BE123C', true, 'high-risk', 6, 31],
        ['locator-dealer-22', 'Pineywoods Outdoor', 'PO', '#15803D', true, 'on-track', 36, 2],
        ['locator-dealer-23', 'Hill Country Visuals', 'HV', '#6D28D9', true, 'on-track', 1, 70],
        ['locator-dealer-24', 'Brazos Bend Digital', 'BB', '#B45309', false, 'at-risk', 2, 55],
        ['locator-dealer-25', 'Trinity Screens', 'TS', '#0F766E', true, 'on-track', 15, 16],
        ['locator-dealer-26', 'Blackland Prairie AV', 'BP', '#C2410C', true, 'at-risk', 8, 24],
    ];

/** Territories, changed in place by the admin calls. */
let territories: ApiLocatorAdminTerritory[] = [
    {
        territoryId: 'territory-lone-star-central',
        name: 'Lone Star Central',
        dealerIds: [SIGNED_IN_DEALER_ID],
        rings: [AUSTIN_OUTLINE],
        createdAt: '2025-03-12T00:00:00.000Z',
    },
    {
        territoryId: 'territory-round-rock-north',
        name: 'Round Rock North',
        dealerIds: [SIGNED_IN_DEALER_ID],
        rings: [ringAround([30.76, -97.7], 0.1)],
        createdAt: '2025-09-02T00:00:00.000Z',
    },
    {
        territoryId: 'territory-alamo-heights',
        name: 'Alamo Heights',
        dealerIds: ['locator-dealer-2'],
        rings: [ringAround([29.45, -98.5], 0.18)],
        createdAt: '2025-05-20T00:00:00.000Z',
    },
    {
        territoryId: 'territory-bayou-city',
        name: 'Bayou City',
        dealerIds: ['locator-dealer-3'],
        rings: [ringAround([29.78, -95.4], 0.2)],
        createdAt: '2024-11-04T00:00:00.000Z',
    },
    {
        territoryId: 'territory-gulf-coast',
        name: 'Gulf Coast',
        dealerIds: ['locator-dealer-3', 'locator-dealer-6'],
        rings: [ringAround([29.3, -94.85], 0.11), ringAround([30.08, -94.12], 0.11)],
        createdAt: '2025-01-15T00:00:00.000Z',
        color: '#5B4BD6',
    },
    {
        territoryId: 'territory-metroplex-east',
        name: 'Metroplex East',
        dealerIds: ['locator-dealer-4'],
        rings: [ringAround([32.8, -96.8], 0.18)],
        createdAt: '2025-07-08T00:00:00.000Z',
    },
    {
        territoryId: 'territory-cowtown',
        name: 'Cowtown',
        dealerIds: ['locator-dealer-5'],
        rings: [ringAround([32.75, -97.38], 0.14)],
        createdAt: '2026-09-21T00:00:00.000Z',
    },
    {
        territoryId: 'territory-coastal-bend',
        name: 'Coastal Bend',
        dealerIds: ['locator-dealer-7'],
        rings: [ringAround([27.78, -97.42], 0.14)],
        createdAt: '2026-08-30T00:00:00.000Z',
    },
    {
        territoryId: 'territory-heart-of-texas',
        name: 'Heart of Texas',
        dealerIds: [],
        rings: [ringAround([31.55, -97.15], 0.16)],
        createdAt: '2026-02-10T00:00:00.000Z',
    },
    ...(
        [
            ['sun-city', 'Sun City', 11, [31.76, -106.49], 0.16],
            ['llano-estacado', 'Llano Estacado', 12, [33.58, -101.86], 0.15],
            ['panhandle', 'Panhandle', 13, [35.22, -101.83], 0.15],
            ['piney-woods', 'Piney Woods', 14, [32.35, -95.3], 0.13],
            ['rio-grande', 'Rio Grande Crossing', 15, [27.5, -99.5], 0.15],
            ['valley', 'Rio Grande Valley', 16, [26.2, -98.23], 0.15],
            ['permian', 'Permian Basin', 17, [32.0, -102.08], 0.13],
            ['big-country', 'Big Country', 18, [32.45, -99.73], 0.13],
            ['aggieland', 'Aggieland', 19, [30.63, -96.33], 0.13],
            ['concho', 'Concho Valley', 20, [31.46, -100.44], 0.12],
            ['red-dirt', 'Red Dirt', 21, [33.91, -98.49], 0.12],
            ['deep-east', 'Deep East Texas', 22, [31.34, -94.73], 0.11],
        ] as [string, string, number, Point, number][]
    ).map(([slug, name, dealer, center, radius], index) => ({
        territoryId: `territory-${slug}`,
        name,
        dealerIds: [`locator-dealer-${dealer}`],
        rings: [ringAround(center, radius)],
        createdAt: `2026-0${1 + (index % 9)}-1${index % 9}T00:00:00.000Z`,
    })),
].map(toTerritory);

/**
 * Builds the dealers with counts taken from the territories they own.
 *
 * @returns The dealers.
 */
function dealers(): ApiLocatorDealer[] {
    return DEALER_SEEDS.map(
        ([dealerId, name, initials, color, isActive, risk, ageMonths, unassignedPercent]) => {
            const hosts = new Map<string, ApiLocatorHost>();
            territories
                .filter((territory) => territory.dealerIds.includes(dealerId))
                .forEach((territory) =>
                    territory.hosts.forEach((host) => hosts.set(host.hostKey, host)),
                );
            const licenses = [...hosts.values()].flatMap((host) => host.licenses);
            const count = (state: LocatorLicenseState): number =>
                licenses.filter((license) => license.state === state).length;

            return {
                dealerId,
                name,
                initials,
                logoUrl: `https://picsum.photos/seed/${dealerId}/96/96`,
                color,
                isActive,
                hostCount: hosts.size,
                licenseCount: licenses.length,
                onlineCount: count('playing'),
                pendingCount: count('pending'),
                offlineCount: count('offline'),
                risk,
                ageMonths,
                unassignedPercent,
            };
        },
    );
}

/**
 * Finds a territory or reports it missing.
 *
 * @param id - Territory id.
 * @returns The territory.
 */
function findTerritory(id: string): ApiLocatorAdminTerritory {
    const territory = territories.find((item) => item.territoryId === id);
    if (!territory) throw new Error(`Territory ${id} not found`);
    return territory;
}

/**
 * Replaces a territory with a rebuilt one.
 *
 * @param current - Territory to replace.
 * @param seed - Fields to change.
 * @returns The rebuilt territory.
 */
function rebuild(
    current: ApiLocatorAdminTerritory,
    seed: Partial<TerritorySeed>,
): ApiLocatorAdminTerritory {
    const next = toTerritory({
        territoryId: current.territoryId,
        name: current.name,
        dealerIds: current.dealerIds,
        rings: current.rings,
        createdAt: current.createdAt,
        color: current.color ?? undefined,
        ...seed,
    });
    territories = territories.map((item) => (item === current ? next : item));
    return next;
}

/** Mock routes of the Dealer and Super Admin Locator. */
export const DEALER_LOCATOR_MOCK_ROUTES: MockRoute[] = [
    {
        method: 'GET',
        path: '/api/locator/my-territories',
        handler: () =>
            single(territories.filter((item) => item.dealerIds.includes(SIGNED_IN_DEALER_ID))),
    },
    { method: 'GET', path: '/api/locator/dealers', handler: () => single(dealers()) },
    { method: 'GET', path: '/api/locator/territories', handler: () => single(territories) },
    {
        method: 'POST',
        path: '/api/locator/territories/merge',
        latencyMs: 900,
        handler: (req) => {
            const body = req.body as MergeLocatorTerritoriesDto;
            const parts = body.territoryIds.map(findTerritory);
            const merged = toTerritory({
                territoryId: `territory-${makeId()}`,
                name: body.name,
                dealerIds: [...new Set(parts.flatMap((part) => part.dealerIds))],
                rings: parts.flatMap((part) => part.rings),
                createdAt: new Date().toISOString(),
                color: body.color,
            });
            territories = [merged, ...territories.filter((item) => !parts.includes(item))];
            return single(merged);
        },
    },
    {
        method: 'POST',
        path: '/api/locator/territories/unassign',
        latencyMs: 900,
        handler: (req) => {
            const body = req.body as UnassignLocatorTerritoriesDto;
            return single(
                body.territoryIds.map((id) => rebuild(findTerritory(id), { dealerIds: [] })),
            );
        },
    },
    {
        method: 'POST',
        path: '/api/locator/territories',
        latencyMs: 900,
        handler: (req) => {
            const body = req.body as CreateLocatorTerritoryDto;
            const created = toTerritory({
                territoryId: `territory-${makeId()}`,
                name: body.name,
                dealerIds: body.dealerId ? [body.dealerId] : [],
                rings: [body.ring],
                createdAt: new Date().toISOString(),
            });
            territories = [created, ...territories];
            return single(created);
        },
    },
    {
        method: 'PATCH',
        path: '/api/locator/territories/:id',
        latencyMs: 900,
        handler: (req) => {
            const body = req.body as UpdateLocatorTerritoryDto;
            const current = findTerritory(req.params['id']);
            const seed: Partial<TerritorySeed> = {};
            if (body.name !== undefined) seed.name = body.name;
            if (body.ring) seed.rings = [body.ring];
            if (body.dealerId !== undefined) seed.dealerIds = body.dealerId ? [body.dealerId] : [];
            return single(rebuild(current, seed));
        },
    },
    {
        method: 'DELETE',
        path: '/api/locator/territories/:id',
        latencyMs: 900,
        handler: (req) => {
            const current = findTerritory(req.params['id']);
            territories = territories.filter((item) => item !== current);
            return single(current.territoryId);
        },
    },
];
