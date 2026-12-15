/** Core Imports */
import {
    ApiActivityCode,
    ApiActivityFeedRow,
    ApiActivityKpi,
    ApiActivityLogMeta,
    ApiActivityLogMetaResponse,
} from '@core/services/activity-logs/activity-logs.interfaces';
import { ApiBusinessCategory } from '@core/services/business-categories/business-categories.interfaces';
import { ApiCitiesStateData } from '@core/services/city/city.interface';
import {
    ApiDashboardAdvertisers,
    ApiDashboardContents,
    ApiDashboardDealers,
    ApiDashboardGlobal,
    ApiDashboardGraph,
    ApiDashboardGraphPoint,
    ApiDashboardHosts,
    ApiDashboardInstallation,
    ApiDashboardInstallationMonth,
    ApiDashboardLicenses,
    ApiDashboardRaspi,
    ApiDashboardTopDealer,
    ApiDashboardUsers,
    DashboardStatsBucket,
} from '@core/services/dashboard/dashboard.interfaces';
import { ApiDraft, ApiDraftType } from '@core/services/drafts/drafts.interfaces';
import { EnvironmentConfig } from '@core/services/environment/environment.interface';
import { ApiSerpBusiness } from '@core/services/serpapi/serpapi.interfaces';
import {
    ApiTerritory,
    ApiTerritoryGeoBoundary,
    CreateTerritoryDto,
    CreateTerritoryGeoBoundaryDto,
    GeoJsonPolygon,
} from '@core/services/territory/territory.interfaces';
import { ApiTimezone } from '@core/services/timezone/timezone.interfaces';

/** Local Imports */
import { MockRoute } from './mock-backend.types';
import {
    buildMeta,
    createStore,
    getByPath,
    list,
    makeId,
    MockStore,
    query,
    single,
} from './mock-backend.util';

/** Number of milliseconds in one hour. */
const HOUR_MS: number = 3_600_000;

/**
 * Builds a deterministic uuid-shaped id.
 *
 * @param group - Namespace digit (0-9) separating id families.
 * @param n - Sequence number.
 * @returns A uuid string.
 */
function uid(group: number, n: number): string {
    return `${group}0000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
}

/**
 * Builds an ISO timestamp a number of hours before now.
 *
 * @param hours - Hours in the past.
 * @returns An ISO-8601 string.
 */
function hoursAgo(hours: number): string {
    return new Date(Date.now() - hours * HOUR_MS).toISOString();
}

/**
 * Builds a weekly statistics bucket.
 *
 * @param overall - Overall count.
 * @param thisWeek - Count this week.
 * @param lastWeek - Count last week.
 * @param twoWeeksAgo - Count two weeks ago.
 * @returns The bucket.
 */
function bucket(
    overall: number,
    thisWeek: number,
    lastWeek: number,
    twoWeeksAgo: number,
): DashboardStatsBucket {
    return { thisWeek, lastWeek, twoWeeksAgo, overall };
}

/** Dealer owner ids shared by territories, top dealers, drafts and activity actors. */
const DEALER_IDS: string[] = Array.from({ length: 12 }, (_, i) => uid(1, i + 1));

/** Dealer display names matching {@link DEALER_IDS}. */
const DEALER_NAMES: string[] = [
    'Pacific Signal Media',
    'Lone Star Displays',
    'Great Lakes Digital',
    'Sunbelt Screens',
    'Rocky Mountain Signage',
    'Empire Visuals',
    'Gulf Coast Ads',
    'Cascade Digital',
    'Heartland Media Group',
    'Bayou Broadcast',
    'Peach State Signs',
    'Desert Sky Networks',
];

/** Dashboard dealers statistics. */
export const MOCK_DASHBOARD_DEALERS: ApiDashboardDealers = {
    totalDealers: bucket(48, 3, 2, 4),
    activeDealers: bucket(39, 2, 2, 3),
    inactiveDealers: bucket(9, 1, 0, 1),
};

/** Dashboard advertisers statistics. */
export const MOCK_DASHBOARD_ADVERTISERS: ApiDashboardAdvertisers = {
    totalAdvertisers: bucket(214, 9, 12, 7),
    activeAdvertisers: bucket(168, 6, 9, 5),
    inactiveAdvertisers: bucket(46, 3, 3, 2),
};

/** Dashboard licenses statistics. */
export const MOCK_DASHBOARD_LICENSES: ApiDashboardLicenses = {
    totalLicenses: bucket(1286, 42, 37, 51),
    totalAds: bucket(742, 24, 20, 30),
    totalMenu: bucket(391, 13, 12, 15),
    totalClosed: bucket(88, 3, 3, 4),
    totalUnassigned: bucket(65, 2, 2, 2),
    playerUi: {
        appDescription: 'NCompassTV Player UI',
        currentVersion: '4.12.3',
        dateCreated: '2024-02-14T10:12:00.000Z',
        dateUpdated: '2026-10-28T15:40:00.000Z',
    },
    playerServer: {
        appDescription: 'NCompassTV Player Server',
        currentVersion: '3.8.1',
        dateCreated: '2024-02-14T10:12:00.000Z',
        dateUpdated: null,
    },
};

/** Dashboard users statistics. */
export const MOCK_DASHBOARD_USERS: ApiDashboardUsers = {
    all: bucket(612, 18, 21, 16),
    superAdmin: bucket(5, 0, 0, 0),
    dealer: bucket(48, 3, 2, 4),
    host: bucket(236, 8, 10, 6),
    advertiser: bucket(214, 9, 12, 7),
    subDealer: bucket(54, 2, 1, 3),
    dealerAdmin: bucket(41, 1, 2, 1),
    technicalSupport: bucket(14, 0, 0, 1),
};

/** Dashboard hosts statistics. */
export const MOCK_DASHBOARD_HOSTS: ApiDashboardHosts = {
    totalHosts: bucket(236, 8, 10, 6),
    activeHosts: bucket(201, 6, 8, 5),
    inactiveHosts: bucket(35, 2, 2, 1),
};

/** Dashboard contents statistics. */
export const MOCK_DASHBOARD_CONTENTS: ApiDashboardContents = {
    totalContents: bucket(3480, 96, 104, 88),
    totalImages: bucket(2511, 71, 77, 63),
    totalVideos: bucket(969, 25, 27, 25),
};

/**
 * Made-up installations for the three past months, this month and next month, dated from today.
 *
 * @returns One entry per month, oldest first.
 */
function buildInstallationMonths(): ApiDashboardInstallationMonth[] {
    const today = new Date();

    return [39, 52, 47, 34, 21].map((count, index) => {
        const date = new Date(today.getFullYear(), today.getMonth() + index - 3, 1);
        const month = String(date.getMonth() + 1).padStart(2, '0');

        return { month: `${date.getFullYear()}-${month}`, count };
    });
}

/** Dashboard installation windows. */
export const MOCK_DASHBOARD_INSTALLATIONS: ApiDashboardInstallation = {
    overall: 1198,
    thisMonth: 34,
    nextMonth: 21,
    lastMonth: 47,
    threeMonthsAgo: 39,
    monthly: buildInstallationMonths(),
};

/** Dashboard combined statistics. */
export const MOCK_DASHBOARD_GLOBAL: ApiDashboardGlobal = {
    dealers: MOCK_DASHBOARD_DEALERS,
    advertisers: MOCK_DASHBOARD_ADVERTISERS,
    licenses: MOCK_DASHBOARD_LICENSES,
    users: MOCK_DASHBOARD_USERS,
    hosts: MOCK_DASHBOARD_HOSTS,
    contents: MOCK_DASHBOARD_CONTENTS,
    installations: MOCK_DASHBOARD_INSTALLATIONS,
};

/** Dashboard Raspberry Pi model distribution. */
export const MOCK_DASHBOARD_RASPI: ApiDashboardRaspi = {
    data: [
        { model: 'Raspberry Pi 4 Model B', count: '642' },
        { model: 'Raspberry Pi 5', count: 318 },
        { model: 'Raspberry Pi 3 Model B+', count: '187' },
        { model: 'Raspberry Pi Zero 2 W', count: 64 },
        { model: 'Unknown', count: 75 },
    ],
    meta: buildMeta(1, 5, 5),
};

/** Dashboard top dealers ranked by active license share. */
export const MOCK_DASHBOARD_TOP_DEALERS: ApiDashboardTopDealer[] = [
    {
        rank: 1,
        dealerId: DEALER_IDS[0],
        dealerName: DEALER_NAMES[0],
        activeLicenseCount: 184,
        percentage: 16.4,
    },
    {
        rank: 2,
        dealerId: DEALER_IDS[1],
        dealerName: DEALER_NAMES[1],
        activeLicenseCount: 152,
        percentage: 13.6,
    },
    {
        rank: 3,
        dealerId: DEALER_IDS[2],
        dealerName: DEALER_NAMES[2],
        activeLicenseCount: 131,
        percentage: 11.7,
    },
    {
        rank: 4,
        dealerId: DEALER_IDS[3],
        dealerName: DEALER_NAMES[3],
        activeLicenseCount: 109,
        percentage: 9.7,
    },
    {
        rank: 5,
        dealerId: DEALER_IDS[4],
        dealerName: DEALER_NAMES[4],
        activeLicenseCount: 96,
        percentage: 8.6,
    },
];

/**
 * Builds the dashboard graph response for the requested scope.
 *
 * @param type - Entity type the graph is scoped to.
 * @param month - Selected month, or undefined for the yearly view.
 * @returns The graph payload.
 */
function buildGraph(type: string, month: number | undefined): ApiDashboardGraph {
    const scale: number = type === 'licenses' ? 3 : type === 'hosts' ? 2 : 1;
    const dataPoints: ApiDashboardGraphPoint[] =
        month === undefined
            ? Array.from({ length: 12 }, (_, i) => ({
                  month: i + 1,
                  growth: (6 + ((i * 5) % 9)) * scale,
                  downturn: (1 + ((i * 3) % 4)) * scale,
              }))
            : [
                  {
                      month,
                      growth: 28 * scale,
                      downturn: 7 * scale,
                      week: {
                          '1': { growth: 6 * scale, downturn: 1 * scale },
                          '2': { growth: 9 * scale, downturn: 2 * scale },
                          '3': { growth: 5 * scale, downturn: 2 * scale },
                          '4': { growth: 8 * scale, downturn: 2 * scale },
                      },
                  },
              ];

    return {
        dataPoints,
        active: 201 * scale,
        online: 176 * scale,
        offline: 25 * scale,
        pending: 9 * scale,
        demo: 4 * scale,
        inactive: 35 * scale,
        assigned: 188 * scale,
        unassigned: 13 * scale,
    };
}

/** Actor pool for the activity feed. */
const ACTIVITY_ACTORS: { name: string; role: string; ref: string }[] = [
    { name: 'Maria Santos', role: 'Super Admin', ref: uid(2, 1) },
    { name: 'James Whitfield', role: 'Dealer', ref: DEALER_IDS[0] },
    { name: 'Priya Nair', role: 'Dealer Admin', ref: uid(2, 3) },
    { name: 'Carlos Mendoza', role: 'Technical Support', ref: uid(2, 4) },
    { name: 'Hannah Becker', role: 'Sub Dealer', ref: uid(2, 5) },
];

/** Event templates for the activity feed. */
const ACTIVITY_TEMPLATES: {
    code: string;
    action: string;
    module: string;
    itemType: string;
    targetType: string;
    names: string[];
    route: string;
}[] = [
    {
        code: 'hosts_update',
        action: 'Update',
        module: 'Hosts',
        itemType: 'host',
        targetType: 'host_location',
        names: [
            'Jollibee Daly City',
            'Taco Bell Oxnard',
            'Starbucks Denver 16th St',
            'Chipotle Austin Domain',
        ],
        route: '/hosts/:id',
    },
    {
        code: 'licenses_create',
        action: 'Create',
        module: 'Licenses',
        itemType: 'license',
        targetType: 'licenses',
        names: ['LIC-1042', 'LIC-1043', 'LIC-1050', 'LIC-1061'],
        route: '/licenses',
    },
    {
        code: 'playlists_update',
        action: 'Update',
        module: 'Playlists',
        itemType: 'playlist',
        targetType: 'playlists',
        names: ['Lunch Specials', 'Weekend Promo', 'Morning Menu', 'Holiday Loop'],
        route: '/playlists/:id',
    },
    {
        code: 'contents_delete',
        action: 'Delete',
        module: 'Contents',
        itemType: 'content',
        targetType: 'contents',
        names: ['summer-banner.png', 'combo-meal.mp4', 'logo-animated.mp4'],
        route: '/contents/:id',
    },
    {
        code: 'users_create',
        action: 'Create',
        module: 'Users',
        itemType: 'user',
        targetType: 'user',
        names: ['Derek Olsen', 'Aisha Rahman', 'Tom Nguyen'],
        route: '/users',
    },
    {
        code: 'licenses_update',
        action: 'Update',
        module: 'Licenses',
        itemType: 'license',
        targetType: 'licenses',
        names: ['LIC-0988', 'LIC-1004', 'LIC-1017'],
        route: '/licenses/:id',
    },
];

/** Changed-field samples attached to update events. */
const ACTIVITY_CHANGES: Record<string, [unknown, unknown]>[] = [
    { Name: ['Old Location', 'New Location'] },
    { Status: ['Inactive', 'Active'], Timezone: ['US/Eastern', 'US/Central'] },
    { Alias: ['Front Screen', 'Entrance Screen'] },
    { Orientation: ['Landscape', 'Portrait'] },
];

/** Activity feed rows, newest first. */
export const MOCK_ACTIVITY_ROWS: ApiActivityFeedRow[] = Array.from({ length: 60 }, (_, i) => {
    const template = ACTIVITY_TEMPLATES[i % ACTIVITY_TEMPLATES.length];
    const actor = ACTIVITY_ACTORS[i % ACTIVITY_ACTORS.length];
    const dealerIndex: number = i % DEALER_IDS.length;
    const targetName: string = template.names[i % template.names.length];
    const failed: boolean = i % 11 === 7;
    return {
        eventId: uid(3, i + 1),
        logId: `AL-${String(1000 + (60 - i)).padStart(4, '0')}`,
        itemType: template.itemType,
        time: hoursAgo(1 + i * 4),
        activityCode: template.code,
        action: template.action,
        module: template.module,
        status: failed ? 'failure' : 'success',
        transport: i % 5 === 0 ? 'system' : 'http',
        route: template.route,
        correlationId: uid(4, i + 1),
        latencyMs: 40 + ((i * 37) % 420),
        actor: { type: 'user', name: actor.name, role: actor.role, ref: actor.ref },
        target: {
            type: template.targetType,
            uuid: uid(5, (i % 12) + 1),
            name: targetName,
        },
        organization: { id: DEALER_IDS[dealerIndex], name: DEALER_NAMES[dealerIndex] },
        ip: `203.0.113.${10 + (i % 80)}`,
        device: i % 3 === 0 ? 'Chrome on macOS' : i % 3 === 1 ? 'Edge on Windows' : 'Safari on iOS',
        related: [{ type: 'user', uuid: actor.ref, name: actor.name }],
        details:
            template.action === 'Update'
                ? { changed: ACTIVITY_CHANGES[i % ACTIVITY_CHANGES.length] }
                : { note: `${template.action} ${targetName}` },
    };
});

/** Activity KPI totals. */
export const MOCK_ACTIVITY_KPI: ApiActivityKpi = {
    timezone: 'America/Chicago',
    today: { count: 38, previous: 31, changePct: 22.6 },
    week: { count: 214, previous: 247, changePct: -13.4 },
    activeUsersToday: { count: 9, previous: 9, changePct: 0 },
};

/** Activity code dictionary. */
const ACTIVITY_CODES: ApiActivityCode[] = ACTIVITY_TEMPLATES.map((t) => ({
    code: t.code,
    description: `${t.action} in ${t.module}`,
}));

/** Activity feed filter values. */
export const MOCK_ACTIVITY_META: ApiActivityLogMeta = {
    entityTypes: ['contents', 'host_location', 'licenses', 'playlists', 'screen', 'user'],
    modules: ['Contents', 'Hosts', 'Licenses', 'Playlists', 'Users'],
    actions: ['Create', 'Delete', 'Update'],
    actorTypes: ['system', 'user'],
    statuses: ['failure', 'success'],
    transports: ['http', 'system'],
    activityCodes: ACTIVITY_CODES,
};

/** Activity feed filter values wrapped as the API returns them. */
export const MOCK_ACTIVITY_META_RESPONSE: ApiActivityLogMetaResponse = { data: MOCK_ACTIVITY_META };

/**
 * Filters, sorts and pages the activity rows into a cursor page.
 *
 * @param rows - Candidate rows.
 * @param params - Query values of the request.
 * @returns The feed page.
 */
function pageActivity(
    rows: ApiActivityFeedRow[],
    params: { get(name: string): string | null },
): {
    data: ApiActivityFeedRow[];
    meta: { limit: number; nextCursor?: string; totalCount: number };
} {
    const moduleName: string | null = params.get('module');
    const action: string | null = params.get('action');
    const search: string = (params.get('search') ?? '').trim().toLowerCase();
    const from: string | null = params.get('from');
    const to: string | null = params.get('to');
    const sortAsc: boolean = params.get('sort') === 'asc';
    const limit: number = Math.min(200, Math.max(1, Number(params.get('limit')) || 25));
    const offset: number = Math.max(0, Number(params.get('cursor')) || 0);

    let result: ApiActivityFeedRow[] = rows.filter(
        (row) =>
            (!moduleName || row.module === moduleName) &&
            (!action || row.action === action) &&
            (!from || row.time >= from) &&
            (!to || row.time <= to) &&
            (!search ||
                [row.logId, row.activityCode, row.actor.name, row.target.name]
                    .map((v) => String(v ?? '').toLowerCase())
                    .some((v) => v.includes(search))),
    );
    result = [...result].sort((a, b) => (sortAsc ? 1 : -1) * a.time.localeCompare(b.time));

    const next: number = offset + limit;
    return {
        data: result.slice(offset, next),
        meta: {
            limit,
            totalCount: result.length,
            ...(next < result.length ? { nextCursor: String(next) } : {}),
        },
    };
}

/** City records for the cities-state-data dataset. */
const CITY_SEEDS: [string, string, string, string][] = [
    ['New York', 'New York', 'NY', 'Region 1'],
    ['Buffalo', 'New York', 'NY', 'Region 1'],
    ['Boston', 'Massachusetts', 'MA', 'Region 1'],
    ['Philadelphia', 'Pennsylvania', 'PA', 'Region 1'],
    ['Pittsburgh', 'Pennsylvania', 'PA', 'Region 1'],
    ['Atlanta', 'Georgia', 'GA', 'Region 2'],
    ['Savannah', 'Georgia', 'GA', 'Region 2'],
    ['Miami', 'Florida', 'FL', 'Region 2'],
    ['Orlando', 'Florida', 'FL', 'Region 2'],
    ['Tampa', 'Florida', 'FL', 'Region 2'],
    ['Charlotte', 'North Carolina', 'NC', 'Region 2'],
    ['Nashville', 'Tennessee', 'TN', 'Region 2'],
    ['Chicago', 'Illinois', 'IL', 'Region 3'],
    ['Detroit', 'Michigan', 'MI', 'Region 3'],
    ['Minneapolis', 'Minnesota', 'MN', 'Region 3'],
    ['Columbus', 'Ohio', 'OH', 'Region 3'],
    ['Milwaukee', 'Wisconsin', 'WI', 'Region 3'],
    ['Dallas', 'Texas', 'TX', 'Region 4'],
    ['Houston', 'Texas', 'TX', 'Region 4'],
    ['Austin', 'Texas', 'TX', 'Region 4'],
    ['San Antonio', 'Texas', 'TX', 'Region 4'],
    ['New Orleans', 'Louisiana', 'LA', 'Region 4'],
    ['Denver', 'Colorado', 'CO', 'Region 5'],
    ['Salt Lake City', 'Utah', 'UT', 'Region 5'],
    ['Phoenix', 'Arizona', 'AZ', 'Region 5'],
    ['Las Vegas', 'Nevada', 'NV', 'Region 5'],
    ['Albuquerque', 'New Mexico', 'NM', 'Region 5'],
    ['Los Angeles', 'California', 'CA', 'Region 6'],
    ['Oxnard', 'California', 'CA', 'Region 6'],
    ['San Diego', 'California', 'CA', 'Region 6'],
    ['San Francisco', 'California', 'CA', 'Region 6'],
    ['Daly City', 'California', 'CA', 'Region 6'],
    ['Sacramento', 'California', 'CA', 'Region 6'],
    ['Seattle', 'Washington', 'WA', 'Region 7'],
    ['Portland', 'Oregon', 'OR', 'Region 7'],
    ['Boise', 'Idaho', 'ID', 'Region 7'],
    ['Anchorage', 'Alaska', 'AK', 'Region 7'],
    ['Honolulu', 'Hawaii', 'HI', 'Region 7'],
    ['Kansas City', 'Missouri', 'MO', 'Region 3'],
    ['St. Louis', 'Missouri', 'MO', 'Region 3'],
];

/** Cities and states dataset. */
export const MOCK_CITIES: ApiCitiesStateData[] = CITY_SEEDS.map(
    ([city, state, abbreviation, region], i) => ({
        id: i + 1,
        city,
        state,
        abbreviation,
        region,
        country: 'US',
        isManuallyAdded: false,
        createdAt: '2025-01-10T08:00:00.000Z',
        createdBy: null,
        updatedAt: null,
        updatedBy: null,
        deletedAt: null,
        deletedBy: null,
        statusId: 1,
    }),
);

/** Business category seeds as `[code, name, parent index or -1]`. */
const CATEGORY_SEEDS: [string, string, number][] = [
    ['restaurant', 'Restaurant', -1],
    ['retail', 'Retail', -1],
    ['health_wellness', 'Health and Wellness', -1],
    ['automotive', 'Automotive', -1],
    ['services', 'Services', -1],
    ['fast_food', 'Fast Food', 0],
    ['coffee_shop', 'Coffee Shop', 0],
    ['pizza_place', 'Pizza Place', 0],
    ['dimsum_place', 'Dim Sum Place', 0],
    ['grocery', 'Grocery Store', 1],
    ['clothing', 'Clothing Store', 1],
    ['convenience_store', 'Convenience Store', 1],
    ['gym', 'Gym', 2],
    ['pharmacy', 'Pharmacy', 2],
    ['dental', 'Dental Clinic', 2],
    ['car_wash', 'Car Wash', 3],
    ['auto_repair', 'Auto Repair', 3],
    ['salon', 'Hair Salon', 4],
    ['bank', 'Bank', 4],
    ['laundromat', 'Laundromat', 4],
];

/** Business categories. */
export const MOCK_BUSINESS_CATEGORIES: ApiBusinessCategory[] = CATEGORY_SEEDS.map(
    ([categoryCode, categoryName, parent], i) => ({
        categoryId: uid(6, i + 1),
        categoryCode,
        categoryName,
        parentCategoryId: parent >= 0 ? uid(6, parent + 1) : null,
        ...(parent >= 0 ? { parentCategoryName: CATEGORY_SEEDS[parent][1] } : {}),
        description: parent >= 0 ? `${categoryName} venues` : null,
        metadata: { icon: `${categoryCode}.png`, tags: [categoryCode], boost: 1 },
        createdAt: '2025-02-01T09:00:00.000Z',
        createdBy: uid(2, 1),
        updatedAt: null,
        updatedBy: null,
    }),
);

/** Timezones. */
export const MOCK_TIMEZONES: ApiTimezone[] = [
    ['America/New_York', ['US/Eastern'], true],
    ['America/Chicago', ['US/Central'], true],
    ['America/Denver', ['US/Mountain'], true],
    ['America/Phoenix', ['US/Arizona'], false],
    ['America/Los_Angeles', ['US/Pacific'], true],
    ['America/Anchorage', ['US/Alaska'], true],
    ['Pacific/Honolulu', ['US/Hawaii'], false],
    ['UTC', ['UTC'], false],
].map(([timezoneName, alias, usesDst], i) => ({
    timezoneId: i + 1,
    timezoneName: timezoneName as string,
    metadata: { alias: alias as string[], uses_dst: usesDst as boolean },
    createdBy: uid(2, 1),
    createdAt: '2026-03-20T06:15:22.938Z',
    updatedBy: uid(2, 1),
    updatedAt: '2026-03-20T06:15:22.938Z',
}));

/** Draft types. */
export const MOCK_DRAFT_TYPES: ApiDraftType[] = [
    ['playlist', 'Playlist'],
    ['host', 'Host'],
    ['license', 'License'],
    ['user', 'User'],
].map(([code, name], i) => ({
    draftTypeId: uid(7, i + 1),
    code,
    name,
    createdAt: '2025-03-01T09:00:00.000Z',
    createdBy: null,
    updatedAt: null,
    updatedBy: null,
    deletedAt: null,
    deletedBy: null,
}));

/** Drafts. */
export const MOCK_DRAFTS: ApiDraft[] = Array.from({ length: 14 }, (_, i) => {
    const type: ApiDraftType = MOCK_DRAFT_TYPES[i % MOCK_DRAFT_TYPES.length];
    return {
        draftId: uid(8, i + 1),
        name: `${type.name} draft ${i + 1}`,
        draftTypeId: type.draftTypeId,
        data: { step: (i % 4) + 1, title: `${type.name} draft ${i + 1}`, items: [] },
        ownerId: DEALER_IDS[i % DEALER_IDS.length],
        createdAt: hoursAgo(24 * (i + 1)),
        createdBy: DEALER_IDS[i % DEALER_IDS.length],
        updatedAt: i % 2 === 0 ? hoursAgo(12 * (i + 1)) : null,
        updatedBy: i % 2 === 0 ? DEALER_IDS[i % DEALER_IDS.length] : null,
    };
});

/** Territory seeds as `[name, state, region, center longitude, center latitude]`. */
const TERRITORY_SEEDS: [string, string, string, number, number][] = [
    ['Bay Area', 'CA', 'Region 6', -122.27, 37.77],
    ['North Texas', 'TX', 'Region 4', -96.8, 32.78],
    ['Metro Chicago', 'IL', 'Region 3', -87.63, 41.88],
    ['Central Florida', 'FL', 'Region 2', -81.38, 28.54],
    ['Front Range', 'CO', 'Region 5', -104.99, 39.74],
    ['Greater New York', 'NY', 'Region 1', -74.0, 40.71],
    ['Gulf Coast', 'LA', 'Region 4', -90.07, 29.95],
    ['Puget Sound', 'WA', 'Region 7', -122.33, 47.61],
    ['Ohio Valley', 'OH', 'Region 3', -83.0, 39.96],
    ['Acadiana', 'LA', 'Region 4', -91.15, 30.45],
    ['Metro Atlanta', 'GA', 'Region 2', -84.39, 33.75],
    ['Valley of the Sun', 'AZ', 'Region 5', -112.07, 33.45],
];

/** Corners of the territory outline as `[x, y]` offsets from its center, in units of its size. */
const TERRITORY_OUTLINE: [number, number][] = [
    [0.1, 1],
    [0.3, 0.85],
    [0.15, 0.3],
    [0.45, 0.1],
    [0.42, -0.55],
    [0.15, -0.75],
    [-0.25, -0.62],
    [-0.4, -0.35],
    [-0.38, 0.05],
    [-0.2, 0.05],
    [-0.05, 0.45],
];

/**
 * Builds a closed, irregular GeoJSON polygon around a center point.
 *
 * @param lng - Center longitude.
 * @param lat - Center latitude.
 * @param size - Distance in degrees from the center to the farthest corner.
 * @returns The polygon.
 */
function territoryOutline(lng: number, lat: number, size: number): GeoJsonPolygon {
    const ring = TERRITORY_OUTLINE.map(([x, y]) => [lng + x * size * 1.6, lat + y * size]);
    return { type: 'Polygon', coordinates: [[...ring, ring[0]]] };
}

/**
 * Id ending of the dealer in `people.mock.ts` that owns each territory seed, in the same order,
 * matched by state. Null keeps the seed on its own id, so no listed dealer owns it.
 */
const TERRITORY_OWNER_SUFFIXES: (string | null)[] = [
    '04',
    '01',
    '03',
    '0b',
    '07',
    '05',
    '08',
    '09',
    '0d',
    null,
    '06',
    '02',
];

/**
 * Picks the owner of a territory seed: the matching dealer in `people.mock.ts`, or the seed's
 * own id when no listed dealer owns it.
 *
 * @param index - Index of the seed in {@link TERRITORY_SEEDS}.
 * @returns The owner's user id.
 */
function territoryOwnerId(index: number): string {
    const suffix = TERRITORY_OWNER_SUFFIXES[index];
    return suffix ? `00000001-0000-4000-8000-${suffix.padStart(12, '0')}` : DEALER_IDS[index];
}

/** Territories. */
export const MOCK_TERRITORIES: ApiTerritory[] = TERRITORY_SEEDS.map(
    ([territoryName, state, region], i) => ({
        territoryId: uid(9, i + 1),
        territoryName,
        ownerId: territoryOwnerId(i),
        region,
        state,
        country: 'US',
        metadata: { mapColor: `hsl(${(i * 30) % 360}, 70%, 50%)` },
        statusId: 1,
        createdAt: '2025-04-01T09:00:00.000Z',
        updatedAt: null,
    }),
);

/** Territory shapes. */
export const MOCK_TERRITORY_BOUNDARIES: ApiTerritoryGeoBoundary[] = TERRITORY_SEEDS.map(
    ([territoryName, , , lng, lat], i) => ({
        boundaryId: uid(9, 100 + i + 1),
        territoryId: uid(9, i + 1),
        boundaryGeo: territoryOutline(lng, lat, 0.6),
        label: `${territoryName} Area`,
        createdAt: '2025-04-01T09:05:00.000Z',
    }),
);

/** Serp business pool for the place search. */
export const MOCK_SERP_BUSINESSES: ApiSerpBusiness[] = [
    [
        'Jollibee',
        ['Fast food restaurant', 'Chicken restaurant'],
        '2375 Junipero Serra Blvd, Daly City, CA 94014',
        37.6702,
        -122.4697,
        1840,
        4.2,
    ],
    [
        'Taco Bell',
        ['Fast food restaurant', 'Mexican restaurant'],
        '1801 N Rice Ave, Oxnard, CA 93030',
        34.2175,
        -119.1637,
        920,
        3.8,
    ],
    [
        'Starbucks',
        ['Coffee shop', 'Cafe'],
        '1600 Glenarm Pl, Denver, CO 80202',
        39.7456,
        -104.9887,
        612,
        4.4,
    ],
    [
        'Chipotle Mexican Grill',
        ['Mexican restaurant', 'Fast food restaurant'],
        '11601 Domain Dr, Austin, TX 78758',
        30.4021,
        -97.7253,
        1290,
        4.1,
    ],
    [
        'Dunkin',
        ['Coffee shop', 'Donut shop'],
        '455 Boylston St, Boston, MA 02116',
        42.3511,
        -71.0745,
        540,
        4.0,
    ],
    [
        'Planet Fitness',
        ['Gym', 'Health club'],
        '3350 Peachtree Rd NE, Atlanta, GA 30326',
        33.8484,
        -84.3629,
        705,
        4.3,
    ],
    [
        'Panda Express',
        ['Chinese restaurant', 'Fast food restaurant'],
        '401 S Figueroa St, Los Angeles, CA 90071',
        34.0522,
        -118.2557,
        860,
        3.9,
    ],
    [
        'Walgreens',
        ['Pharmacy', 'Convenience store'],
        '151 N State St, Chicago, IL 60601',
        41.8853,
        -87.6279,
        430,
        3.6,
    ],
].map(([title, types, address, latitude, longitude, reviews, rating], i) => ({
    placeId: `ChIJmock${String(i + 1).padStart(6, '0')}`,
    title: title as string,
    types: types as string[],
    address: address as string,
    thumbnail: `https://picsum.photos/seed/place${i + 1}/200/200`,
    latitude: latitude as number,
    longitude: longitude as number,
    reviews: reviews as number,
    rating: rating as number,
    operatingHours: {
        monday: { open: '08:00', close: '22:00' },
        tuesday: { open: '08:00', close: '22:00' },
        wednesday: { open: '08:00', close: '22:00' },
        thursday: { open: '08:00', close: '22:00' },
        friday: { open: '08:00', close: '23:00' },
        saturday: { open: '09:00', close: '23:00' },
        sunday: { open: '09:00', close: '21:00' },
    },
    weekdayText: [
        'Monday: 8:00 AM – 10:00 PM',
        'Tuesday: 8:00 AM – 10:00 PM',
        'Wednesday: 8:00 AM – 10:00 PM',
        'Thursday: 8:00 AM – 10:00 PM',
        'Friday: 8:00 AM – 11:00 PM',
        'Saturday: 9:00 AM – 11:00 PM',
        'Sunday: 9:00 AM – 9:00 PM',
    ],
}));

/** Runtime environment config with dummy values. */
export const MOCK_ENV_CONFIG: EnvironmentConfig = {
    filestack: { apiKey: 'mock-api-key' },
    s3: { region: 'us-east-1', bucketName: 'mock-bucket' },
    wsUrl: '',
    googleMapsApiKey: '',
    timezoneKey: '',
    showcaseUrl: '',
};

/** In-memory territory store. */
const territoryStore: MockStore<ApiTerritory> = createStore<ApiTerritory>(
    MOCK_TERRITORIES,
    'territoryId',
);

/** In-memory territory boundary store. */
const boundaryStore: MockStore<ApiTerritoryGeoBoundary> = createStore<ApiTerritoryGeoBoundary>(
    MOCK_TERRITORY_BOUNDARIES,
    'boundaryId',
);

/** In-memory draft store. */
const draftStore: MockStore<ApiDraft> = createStore<ApiDraft>(MOCK_DRAFTS, 'draftId');

/**
 * Parses a territory metadata JSON string, falling back to null.
 *
 * @param raw - Metadata JSON string.
 * @returns The parsed object, or null.
 */
function parseMetadata(raw: string | undefined): Record<string, unknown> | null {
    if (!raw) return null;
    try {
        return JSON.parse(raw) as Record<string, unknown>;
    } catch {
        return null;
    }
}

/** Mock routes for dashboard, activity logs, territories, lookups, drafts, serpapi and config. */
export const MISC_MOCK_ROUTES: MockRoute[] = [
    { method: 'GET', path: '/api/config', handler: () => MOCK_ENV_CONFIG },

    { method: 'GET', path: '/api/dashboard/dealers', handler: () => MOCK_DASHBOARD_DEALERS },
    {
        method: 'GET',
        path: '/api/dashboard/advertisers',
        handler: () => MOCK_DASHBOARD_ADVERTISERS,
    },
    { method: 'GET', path: '/api/dashboard/licenses', handler: () => MOCK_DASHBOARD_LICENSES },
    { method: 'GET', path: '/api/dashboard/users', handler: () => MOCK_DASHBOARD_USERS },
    { method: 'GET', path: '/api/dashboard/hosts', handler: () => MOCK_DASHBOARD_HOSTS },
    { method: 'GET', path: '/api/dashboard/contents', handler: () => MOCK_DASHBOARD_CONTENTS },
    { method: 'GET', path: '/api/dashboard/global', handler: () => single(MOCK_DASHBOARD_GLOBAL) },
    {
        method: 'GET',
        path: '/api/dashboard/installations',
        handler: () => single(MOCK_DASHBOARD_INSTALLATIONS),
    },
    { method: 'GET', path: '/api/dashboard/raspi', handler: () => MOCK_DASHBOARD_RASPI },
    {
        method: 'GET',
        path: '/api/dashboard/top-dealers',
        handler: () => ({ data: MOCK_DASHBOARD_TOP_DEALERS }),
    },
    {
        method: 'GET',
        path: '/api/dashboard/graph',
        handler: (req) => {
            const month: number | undefined = req.query.get('month')
                ? Number(req.query.get('month'))
                : undefined;
            return buildGraph(req.query.get('type') ?? 'hosts', month);
        },
    },

    { method: 'GET', path: '/api/activity-logs/kpi', handler: () => single(MOCK_ACTIVITY_KPI) },
    { method: 'GET', path: '/api/activity-logs/meta', handler: () => MOCK_ACTIVITY_META_RESPONSE },
    {
        method: 'GET',
        path: '/api/activity-logs/feed',
        handler: (req) => pageActivity(MOCK_ACTIVITY_ROWS, req.query),
    },
    {
        method: 'GET',
        path: '/api/activity-logs/entity/:type/:uuid',
        handler: (req) => {
            const exact: ApiActivityFeedRow[] = MOCK_ACTIVITY_ROWS.filter(
                (row) =>
                    row.target.uuid === req.params['uuid'] ||
                    (row.related ?? []).some((r) => r.uuid === req.params['uuid']),
            );
            const rows: ApiActivityFeedRow[] =
                exact.length > 0
                    ? exact
                    : MOCK_ACTIVITY_ROWS.filter((row) => row.target.type === req.params['type']);
            return pageActivity(rows, req.query);
        },
    },

    {
        method: 'GET',
        path: '/api/territories',
        handler: (req) => query(territoryStore.all(), req, ['territoryName']),
    },
    {
        method: 'POST',
        path: '/api/territories',
        handler: (req) => {
            const dto = req.body as CreateTerritoryDto;
            return single(
                territoryStore.create({
                    territoryName: dto.territoryName,
                    ownerId: dto.ownerId,
                    region: dto.region ?? null,
                    state: dto.state ?? null,
                    country: dto.country ?? 'US',
                    metadata: parseMetadata(dto.metadata),
                    statusId: dto.statusId,
                    createdAt: new Date().toISOString(),
                    updatedAt: null,
                }),
            );
        },
    },
    {
        method: 'GET',
        path: '/api/territory-geo-boundaries',
        handler: (req) => query(boundaryStore.all(), req, ['label']),
    },
    {
        method: 'POST',
        path: '/api/territory-geo-boundaries',
        handler: (req) => {
            const dto = req.body as CreateTerritoryGeoBoundaryDto;
            return single(
                boundaryStore.create({
                    territoryId: dto.territoryId,
                    boundaryGeo: dto.boundaryGeo,
                    label: dto.label ?? null,
                    createdAt: new Date().toISOString(),
                }),
            );
        },
    },

    {
        method: 'GET',
        path: '/api/cities-state-data',
        handler: (req) => query(MOCK_CITIES, req, ['city', 'state']),
    },
    {
        method: 'GET',
        path: '/api/cities-state-data/:id',
        handler: (req) =>
            single(MOCK_CITIES.find((c) => String(c.id) === req.params['id']) ?? MOCK_CITIES[0]),
    },

    {
        method: 'GET',
        path: '/api/business-categories',
        handler: (req) => query(MOCK_BUSINESS_CATEGORIES, req, ['categoryName', 'categoryCode']),
    },
    {
        method: 'GET',
        path: '/api/business-categories/:id',
        handler: (req) =>
            single(
                MOCK_BUSINESS_CATEGORIES.find((c) => c.categoryId === req.params['id']) ??
                    MOCK_BUSINESS_CATEGORIES[0],
            ),
    },

    { method: 'GET', path: '/api/timezones', handler: () => list(MOCK_TIMEZONES) },
    {
        method: 'GET',
        path: '/api/timezones/:id',
        handler: (req) =>
            single(
                MOCK_TIMEZONES.find((t) => String(t.timezoneId) === req.params['id']) ??
                    MOCK_TIMEZONES[0],
            ),
    },

    {
        method: 'GET',
        path: '/api/draft-types',
        handler: (req) => query(MOCK_DRAFT_TYPES, req, ['name', 'code']),
    },
    {
        method: 'GET',
        path: '/api/drafts',
        handler: (req) => query(draftStore.all(), req, ['name']),
    },
    {
        method: 'POST',
        path: '/api/drafts',
        handler: (req) => {
            const dto = req.body as Partial<ApiDraft>;
            return single(
                draftStore.create({
                    ...dto,
                    draftId: makeId(),
                    createdAt: new Date().toISOString(),
                    createdBy: dto.createdBy ?? null,
                    updatedAt: null,
                    updatedBy: null,
                }),
            );
        },
    },
    {
        method: 'GET',
        path: '/api/drafts/:id',
        handler: (req) => single(draftStore.get(req.params['id']) ?? draftStore.all()[0]),
    },
    {
        method: 'PATCH',
        path: '/api/drafts/:id',
        handler: (req) =>
            single(
                draftStore.update(req.params['id'], {
                    ...(req.body as Partial<ApiDraft>),
                    updatedAt: new Date().toISOString(),
                }) ?? draftStore.all()[0],
            ),
    },
    {
        method: 'DELETE',
        path: '/api/drafts/:id',
        handler: (req) => ({ success: draftStore.remove(req.params['id']) }),
    },

    {
        method: 'GET',
        path: '/api/serpapi/searchbusiness',
        handler: (req) => {
            const term: string = (req.query.get('business') ?? '').trim().toLowerCase();
            const matches: ApiSerpBusiness[] = MOCK_SERP_BUSINESSES.filter(
                (b) => !term || String(getByPath(b, 'title')).toLowerCase().includes(term),
            );
            return single({
                google_search: matches.length > 0 ? matches : MOCK_SERP_BUSINESSES.slice(0, 3),
            });
        },
    },
    {
        method: 'GET',
        path: '/api/activity-logs/export',
        handler: (): Blob =>
            new Blob(['Activity log export is not available in the demo build.'], {
                type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
            }),
    },
];
