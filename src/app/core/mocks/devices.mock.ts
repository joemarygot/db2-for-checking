/** Core Imports */
import { CreateChecklistDto, CreateEntityChecklistDto, LicenseAssignmentDto } from '@core/dto';
import { ApiGetAllResponse } from '@core/services/interfaces';
import {
    AnyDesk,
    ApiChecklists,
    ApiDeviceStatusResponse,
    ApiDeviceTelemetry,
    ApiEntityChecklist,
    ApiLicense,
    ApiLicensePlaylistContent,
    ApiLicenseScreen,
    BusinessHourDay,
    DeviceInfo,
    DeviceStatus,
    HostLocation,
    InternetMetric,
    LicenseOwner,
    LicenseStats,
    LicenseStatus,
    LicenseTag,
    LicenseTimestamp,
    PlayerInfo,
    UiLicenseContentStats,
} from '@core/services/licenses/licenses.interfaces';
import {
    ApiLicenseScreenLink,
    ApiScreen,
    ApiScreensStats,
    ApiScreenType,
    ApiScreenZonePlaylist,
    CreateScreenDto,
    CreateScreenZonePlaylistDto,
    UpdateScreenDto,
} from '@core/services/screens/screens.interfaces';

/** Local Imports */
import { MockHttpError, MockRequest, MockRoute } from './mock-backend.types';
import {
    buildMeta,
    createStore,
    list,
    makeId,
    MockStore,
    query,
    single,
} from './mock-backend.util';
import {
    demoScreenOf,
    licenseContentPlan,
    MOCK_EMPTY_PLAYLIST_IDS,
    MOCK_POPULATED_PLAYLIST_IDS,
    MOCK_SEED_TEMPLATES,
    MockDemoScreen,
    MockLicenseContentPlan,
    recordPushRun,
} from './playlists.mock';

/** Milliseconds in one day. */
const DAY_MS: number = 86_400_000;

/**
 * Builds a deterministic uuid from a one-character family prefix and a counter.
 *
 * @param prefix - Single hex character identifying the record family.
 * @param n - Counter within the family.
 * @returns A uuid-shaped string.
 */
function mockUuid(prefix: string, n: number): string {
    return `${prefix.repeat(8)}-0000-4000-8000-${String(n).padStart(12, '0')}`;
}

/**
 * Builds an ISO timestamp a number of days (and hours) before now.
 *
 * @param days - Days ago.
 * @param hours - Extra hours ago.
 * @returns The ISO timestamp.
 */
function ago(days: number, hours: number = 0): string {
    return new Date(Date.now() - days * DAY_MS - hours * 3_600_000).toISOString();
}

/** System user id used for createdBy and updatedBy. */
const SYSTEM_USER_ID: string = mockUuid('9', 1);

/** Dealer owner seed rows. */
const OWNER_SEEDS: { first: string; last: string; username: string; phone: string }[] = [
    { first: 'Marcus', last: 'Delgado', username: 'mdelgado', phone: '+1 415-555-0142' },
    { first: 'Rachel', last: 'Nguyen', username: 'rnguyen', phone: '+1 312-555-0178' },
    { first: 'Thomas', last: 'Kowalski', username: 'tkowalski', phone: '+1 214-555-0163' },
    { first: 'Elena', last: 'Ramirez', username: 'eramirez', phone: '+1 305-555-0119' },
];

/** Dealer owners expanded on the license payload. */
export const DEVICES_MOCK_OWNERS: LicenseOwner[] = OWNER_SEEDS.map((o, i): LicenseOwner => ({
    userId: `00000001-0000-4000-8000-${String(i + 1).padStart(12, '0')}`,
    username: o.username,
    emailAddress: `${o.username}@brightviewmedia.example`,
    firstName: o.first,
    lastName: o.last,
    contactNumber: o.phone,
    profilePicture: `https://i.pravatar.cc/150?img=${i + 12}`,
    auth0UserId: `auth0|mock${i + 1}`,
    statusId: 1,
    lastLoginAt: ago(i + 1),
    metadata: null,
    createdAt: ago(400 + i * 20),
    updatedAt: ago(10 + i),
    createdBy: SYSTEM_USER_ID,
    updatedBy: SYSTEM_USER_ID,
    deletedAt: null,
    deletedBy: '',
    organizationIdSignin: 'org_mock',
}));

/** Host seed rows. */
const HOST_SEEDS: {
    name: string;
    business: string;
    category: string;
    address: string;
    city: string;
    state: string;
    zip: string;
    lat: string;
    lng: string;
    tz: number;
}[] = [
    {
        name: 'Golden Gate Diner',
        business: 'Golden Gate Diner LLC',
        category: 'Restaurant',
        address: '1280 Market St',
        city: 'San Francisco',
        state: 'CA',
        zip: '94102',
        lat: '37.7793',
        lng: '-122.4193',
        tz: 4,
    },
    {
        name: 'Lakeshore Fitness',
        business: 'Lakeshore Fitness Inc',
        category: 'Gym',
        address: '455 N Lake Shore Dr',
        city: 'Chicago',
        state: 'IL',
        zip: '60611',
        lat: '41.8902',
        lng: '-87.6168',
        tz: 2,
    },
    {
        name: 'Lone Star Auto Care',
        business: 'Lone Star Auto Care',
        category: 'Automotive',
        address: '9021 Greenville Ave',
        city: 'Dallas',
        state: 'TX',
        zip: '75243',
        lat: '32.8693',
        lng: '-96.7403',
        tz: 2,
    },
    {
        name: 'Biscayne Bay Cafe',
        business: 'Biscayne Bay Cafe Co',
        category: 'Cafe',
        address: '210 NE 2nd Ave',
        city: 'Miami',
        state: 'FL',
        zip: '33132',
        lat: '25.7794',
        lng: '-80.1893',
        tz: 1,
    },
    {
        name: 'Pike Place Pharmacy',
        business: 'Pike Place Pharmacy',
        category: 'Pharmacy',
        address: '1501 1st Ave',
        city: 'Seattle',
        state: 'WA',
        zip: '98101',
        lat: '47.6086',
        lng: '-122.3401',
        tz: 4,
    },
    {
        name: 'Desert Sun Salon',
        business: 'Desert Sun Salon LLC',
        category: 'Salon',
        address: '3344 E Camelback Rd',
        city: 'Phoenix',
        state: 'AZ',
        zip: '85018',
        lat: '33.5097',
        lng: '-112.0136',
        tz: 5,
    },
    {
        name: 'Beacon Hill Bakery',
        business: 'Beacon Hill Bakery',
        category: 'Bakery',
        address: '75 Charles St',
        city: 'Boston',
        state: 'MA',
        zip: '02114',
        lat: '42.3586',
        lng: '-71.0701',
        tz: 1,
    },
    {
        name: 'Rocky Mountain Outfitters',
        business: 'Rocky Mountain Outfitters',
        category: 'Retail',
        address: '1650 Wazee St',
        city: 'Denver',
        state: 'CO',
        zip: '80202',
        lat: '39.7552',
        lng: '-105.0003',
        tz: 3,
    },
    {
        name: 'Music City Barbecue',
        business: 'Music City Barbecue Inc',
        category: 'Restaurant',
        address: '412 Broadway',
        city: 'Nashville',
        state: 'TN',
        zip: '37203',
        lat: '36.1608',
        lng: '-86.7773',
        tz: 2,
    },
    {
        name: 'Magnolia Medical Group',
        business: 'Magnolia Medical Group',
        category: 'Healthcare',
        address: '800 Peachtree St NE',
        city: 'Atlanta',
        state: 'GA',
        zip: '30308',
        lat: '33.7810',
        lng: '-84.3830',
        tz: 1,
    },
    {
        name: 'Harborview Dental',
        business: 'Harborview Dental PC',
        category: 'Healthcare',
        address: '600 Pratt St',
        city: 'Baltimore',
        state: 'MD',
        zip: '21202',
        lat: '39.2865',
        lng: '-76.6120',
        tz: 1,
    },
    {
        name: 'Sunset Boulevard Sports Bar',
        business: 'Sunset Sports Group',
        category: 'Bar',
        address: '8150 Sunset Blvd',
        city: 'Los Angeles',
        state: 'CA',
        zip: '90046',
        lat: '34.0985',
        lng: '-118.3665',
        tz: 4,
    },
    {
        name: 'Riverwalk Hardware',
        business: 'Riverwalk Hardware Co',
        category: 'Retail',
        address: '230 E Houston St',
        city: 'San Antonio',
        state: 'TX',
        zip: '78205',
        lat: '29.4259',
        lng: '-98.4894',
        tz: 2,
    },
    {
        name: 'Liberty Bell Coffee',
        business: 'Liberty Bell Coffee Roasters',
        category: 'Cafe',
        address: '1100 Walnut St',
        city: 'Philadelphia',
        state: 'PA',
        zip: '19107',
        lat: '39.9486',
        lng: '-75.1597',
        tz: 1,
    },
    {
        name: 'Great Lakes Tire & Lube',
        business: 'Great Lakes Tire & Lube',
        category: 'Automotive',
        address: '2900 W Fort St',
        city: 'Detroit',
        state: 'MI',
        zip: '48216',
        lat: '42.3140',
        lng: '-83.0884',
        tz: 1,
    },
    {
        name: 'Bayou Seafood House',
        business: 'Bayou Seafood House LLC',
        category: 'Restaurant',
        address: '701 Poydras St',
        city: 'New Orleans',
        state: 'LA',
        zip: '70130',
        lat: '29.9456',
        lng: '-90.0715',
        tz: 2,
    },
];

/**
 * Builds the weekly business-hours array for a host.
 *
 * @param closeHour - Closing hour in 24h time.
 * @returns Seven days, Sunday first.
 */
function buildBusinessHours(closeHour: number): BusinessHourDay[] {
    const days: string[] = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'];
    const labels: string[] = [
        'Sunday',
        'Monday',
        'Tuesday',
        'Wednesday',
        'Thursday',
        'Friday',
        'Saturday',
    ];
    const clock = (hour: number): string => {
        const suffix: string = hour >= 12 ? 'PM' : 'AM';
        return `${hour % 12 === 0 ? 12 : hour % 12}:00 ${suffix}`;
    };
    return days.map((day: string, index: number): BusinessHourDay => ({
        id: index + 1,
        day,
        label: labels[index],
        status: index !== 0,
        periods:
            index === 0
                ? []
                : [
                      {
                          id: mockUuid('7', index),
                          open: clock(8),
                          close: clock(closeHour),
                          day_id: index + 1,
                          openingHourData: { hour: 8, minute: 0, second: 0 },
                          closingHourData: { hour: closeHour, minute: 0, second: 0 },
                      },
                  ],
    }));
}

/** Host locations expanded on the license payload. */
export const DEVICES_MOCK_HOSTS: HostLocation[] = HOST_SEEDS.map((h, i): HostLocation => ({
    hostLocationId:
        i < 12
            ? `00000004-0000-4000-8000-${(i + 1).toString(16).padStart(12, '0')}`
            : mockUuid('b', i + 1),
    sourceType: 'manual',
    googlePlaceId: null,
    ownerId:
        DEVICES_MOCK_OWNERS[i < 12 ? Math.floor(i / 3) : i % DEVICES_MOCK_OWNERS.length].userId,
    hostLocationName: h.name,
    businessName: h.business,
    category: h.category,
    contactPerson: `${h.name.split(' ')[0]} Manager`,
    contactNumber: `+1 555-010-01${String(40 + i).padStart(2, '0')}`,
    emailAddress: `contact${i + 1}@${h.name.toLowerCase().replace(/[^a-z]/g, '')}.example`,
    addressLine1: h.address,
    addressLine2: null,
    city: h.city,
    state: h.state,
    region: h.state,
    zip: h.zip,
    country: 'US',
    latitude: h.lat,
    longitude: h.lng,
    boundaryId: mockUuid('8', i + 1),
    timezoneId: h.tz,
    notes: null,
    installDate: ago(300 - i * 10),
    statusId: 1,
    logo: `https://placehold.co/120x120?text=${encodeURIComponent(h.name.charAt(0))}`,
    businessHours: buildBusinessHours(18 + (i % 5)),
    metadata: null,
    createdBy: SYSTEM_USER_ID,
    createdAt: ago(320 - i * 10),
    updatedBy: SYSTEM_USER_ID,
    updatedAt: ago(5 + i),
    deletedAt: null,
    deletedBy: '',
}));

/** Screen type records returned by `/api/screen-types`. */
export const DEVICES_MOCK_SCREEN_TYPES: ApiScreenType[] = [
    ['ad', 'Advertising display rotating sponsor creatives.'],
    ['menu', 'Digital menu board listing products and prices.'],
    ['closed', 'Screen shown while the host location is closed.'],
].map(([name, description], i): ApiScreenType => ({
    screenTypeId: mockUuid('e', i + 1),
    name,
    description,
    createdAt: ago(500),
    createdBy: SYSTEM_USER_ID,
    updatedAt: null,
    updatedBy: null,
    deletedAt: null,
    deletedBy: null,
}));

/** License statuses expanded on the license payload. */
const LICENSE_STATUSES: LicenseStatus[] = [
    [1, 'Active', 'License is assigned and running.'],
    [2, 'Ready for Pairing', 'License is installed and waiting for a device to be paired.'],
    [3, 'Unassigned', 'License is not assigned to a host.'],
    [4, 'Pending Install', 'License is assigned and the installation is still to be done.'],
    [5, 'Disabled', 'License has been switched off.'],
].map(([id, label, description]): LicenseStatus => ({
    statusId: id as number,
    statusLabel: label as string,
    description: description as string,
    createdBy: SYSTEM_USER_ID,
    updatedBy: SYSTEM_USER_ID,
    createdAt: ago(500),
    updatedAt: ago(500),
}));

/** License tag palette. */
const TAG_SEEDS: { label: string; color: string }[] = [
    { label: 'VIP', color: '#8DCB2C' },
    { label: 'Priority', color: '#F59E0B' },
    { label: 'Needs Review', color: '#EF4444' },
    { label: 'Pilot', color: '#3B82F6' },
];

/** Templates the mock screens use: the ones the Templates page lists, with their zone ids, main zone first and the background last. */
const TEMPLATE_SEEDS: { id: string; name: string; zones: string[] }[] = MOCK_SEED_TEMPLATES.map(
    (item) => ({
        id: item.templateId,
        name: item.name,
        zones: [...item.zones]
            .sort(
                (a, b) =>
                    (a.isMainZone ? -1 : a.order || 99) - (b.isMainZone ? -1 : b.order || 99),
            )
            .map((z) => z.templateZoneId),
    }),
);

/** License status values driving the generated fleet. */
type FleetState =
    'online' | 'offline' | 'standby' | 'ready' | 'pendingInstall' | 'disabled' | 'unassigned';

/** Fleet layout: one entry per license. */
const FLEET_STATES: FleetState[] = [
    'online',
    'online',
    'offline',
    'ready',
    'online',
    'pendingInstall',
    'online',
    'offline',
    'online',
    'ready',
    'disabled',
    'online',
    'offline',
    'online',
    'pendingInstall',
    'online',
    'standby',
    'online',
    'offline',
    'online',
    'ready',
    'online',
    'disabled',
    'online',
    'unassigned',
    'online',
    'pendingInstall',
    'online',
    'disabled',
    'standby',
    'unassigned',
    'unassigned',
    'online',
    'pendingInstall',
    'ready',
    'online',
    'pendingInstall',
    'offline',
    'ready',
    'pendingInstall',
    'online',
    'pendingInstall',
    'ready',
    'online',
    'pendingInstall',
    'ready',
    'online',
    'pendingInstall',
    'pendingInstall',
];

/** Days from today an unpaired license's installation is booked for; negative is in the past. */
const INSTALL_OFFSETS: number[] = [
    -45, -20, -9, -4, -2, 0, 1, 2, 3, 5, 8, 12, 17, 24, -33, -1, 6, 10,
];

/**
 * Builds a timestamp at local noon, a number of days from today, so the day never shifts with
 * the time zone.
 *
 * @param days - Days from today; negative is in the past.
 * @returns The ISO timestamp.
 */
function onDay(days: number): string {
    const date = new Date();
    date.setHours(12, 0, 0, 0);
    date.setDate(date.getDate() + days);
    return date.toISOString();
}

/**
 * Works out how many days from today a license's installation is booked for.
 *
 * @param state - Fleet state of the license.
 * @param i - Position of the license in the fleet.
 * @returns The day offset, or null for a license with no host.
 */
function installOffsetOf(state: FleetState, i: number): number | null {
    if (state === 'unassigned') return null;
    if (state === 'pendingInstall' || state === 'ready') {
        return INSTALL_OFFSETS[i % INSTALL_OFFSETS.length];
    }
    return -(((i * 3) % 40) + 1);
}

/** Alias words. */
const ALIAS_WORDS: string[] = [
    'Lobby',
    'Counter',
    'Entrance',
    'Patio',
    'Waiting Area',
    'Bar',
    'Window',
    'Menu Wall',
];

/** Internet types. */
const INTERNET_TYPES: string[] = ['Wi-Fi', 'Ethernet', 'LTE'];

/** Pi models. */
const PI_MODELS: string[] = ['Raspberry Pi 4 Model B', 'Raspberry Pi 5', 'Raspberry Pi 3 Model B+'];

/**
 * Builds a license key in the `XXXX-XXXX-XXXX` shape.
 *
 * @param n - Counter.
 * @returns The key.
 */
function buildLicenseKey(n: number): string {
    const part = (seed: number): string =>
        ((seed * 2654435761) >>> 0).toString(16).toUpperCase().padStart(8, '0').slice(0, 4);
    return `${part(n)}-${part(n + 101)}-${part(n + 202)}`;
}

/** Screens belonging to licenses, built later; hoisted so licenses can expand them. */
const SCREEN_COUNT: number = 36;

/** Device statuses by license id. */
const DEVICE_STATUSES: DeviceStatus[] = [];
/** Device info by license id. */
const DEVICE_INFOS: DeviceInfo[] = [];
/** Internet metrics by license id. */
const INTERNET_METRICS: InternetMetric[] = [];
/** Player info by license id. */
const PLAYER_INFOS: PlayerInfo[] = [];
/** License timestamps by license id. */
const LICENSE_TIMESTAMPS: LicenseTimestamp[] = [];

/** Raw screens built from the fleet. */
export const DEVICES_MOCK_SCREENS: ApiScreen[] = Array.from(
    { length: SCREEN_COUNT },
    (_: unknown, i: number): ApiScreen => {
        const host: HostLocation = DEVICES_MOCK_HOSTS[i % DEVICES_MOCK_HOSTS.length];
        const owner: LicenseOwner = DEVICES_MOCK_OWNERS.find(
            (o: LicenseOwner) => o.userId === host.ownerId,
        ) as LicenseOwner;
        const type: ApiScreenType = DEVICES_MOCK_SCREEN_TYPES[i % DEVICES_MOCK_SCREEN_TYPES.length];
        const template = TEMPLATE_SEEDS[i % TEMPLATE_SEEDS.length];
        return {
            screenId: mockUuid('d', i + 1),
            screenName: `${host.hostLocationName} ${ALIAS_WORDS[(i + Math.floor(i / DEVICES_MOCK_HOSTS.length)) % ALIAS_WORDS.length]}`,
            description: i % 3 === 0 ? 'Primary customer-facing display.' : null,
            hostLocationId: host.hostLocationId,
            hostLocationName: host.hostLocationName,
            templateId: template.id,
            templateName: template.name,
            ownerId: owner.userId,
            ownerName: `${owner.firstName} ${owner.lastName}`,
            dealerAlias: `${owner.lastName.toLowerCase().slice(0, 4)}-00${(i % 4) + 1}`,
            screenTypeId: type.screenTypeId,
            screenTypeName: type.name,
            metadata: i % 2 === 0 ? { notes: 'Mounted at eye level near the entrance.' } : null,
            createdAt: ago(200 - i * 9, i),
            createdBy: SYSTEM_USER_ID,
            createdByName: `${owner.firstName} ${owner.lastName}`,
            updatedAt: ago(i + 1),
            updatedBy: SYSTEM_USER_ID,
            tags:
                i % 3 === 0
                    ? [{ tagLabel: 'Flagship' }]
                    : i % 3 === 1
                      ? [{ tagLabel: 'Pilot' }]
                      : [],
        };
    },
);

/**
 * Narrows a raw screen to the shape expanded on a license payload.
 *
 * @param screen - The raw screen.
 * @returns The license screen.
 */
function toLicenseScreen(screen: ApiScreen): ApiLicenseScreen {
    return {
        screenId: screen.screenId,
        screenName: screen.screenName,
        description: screen.description,
        hostLocationId: screen.hostLocationId,
        templateId: screen.templateId,
        ownerId: screen.ownerId,
        screenTypeId: screen.screenTypeId,
        metadata: screen.metadata as ApiLicenseScreen['metadata'],
        createdAt: screen.createdAt,
        createdBy: screen.createdBy,
        updatedAt: screen.updatedAt ?? null,
        updatedBy: screen.updatedBy ?? SYSTEM_USER_ID,
        deletedAt: null,
        deletedBy: '',
    };
}

/** Links between licenses and screens, filled while the fleet is built. */
const LICENSE_SCREEN_LINKS: ApiLicenseScreenLink[] = [];

/** Raw licenses with their expanded relations. */
export const DEVICES_MOCK_LICENSES: ApiLicense[] = FLEET_STATES.map(
    (state: FleetState, i: number): ApiLicense => {
        const licenseId: string = mockUuid('c', i + 1);
        const assigned: boolean = state !== 'unassigned';
        const host: HostLocation | undefined = assigned
            ? DEVICES_MOCK_HOSTS[i % DEVICES_MOCK_HOSTS.length]
            : undefined;
        const owner: LicenseOwner = host
            ? (DEVICES_MOCK_OWNERS.find(
                  (o: LicenseOwner) => o.userId === host.ownerId,
              ) as LicenseOwner)
            : DEVICES_MOCK_OWNERS[i % DEVICES_MOCK_OWNERS.length];
        const screen: ApiScreen | undefined = assigned
            ? DEVICES_MOCK_SCREENS[i % SCREEN_COUNT]
            : undefined;
        const online: boolean = state === 'online';
        const standby: boolean = state === 'standby';
        const paired: boolean =
            state === 'online' ||
            state === 'offline' ||
            state === 'standby' ||
            state === 'disabled';
        const offlineDays: number = state === 'offline' ? [2, 7, 12, 45][i % 4] : 0;
        const installOffset: number | null = installOffsetOf(state, i);

        const deviceStatus: DeviceStatus = {
            licenseId,
            displayStatus: online,
            piStatus: online || standby,
            playerStatus: online,
            tvDisplayStatus: online,
            tvPowerStatus: online || standby,
            isCecEnabled: i % 2 === 0,
            updatedAt: ago(offlineDays, i % 5),
        };
        const deviceInfo: DeviceInfo = {
            licenseId,
            macAddress: paired
                ? `DC:A6:32:${(10 + i).toString(16).toUpperCase()}:4B:${(90 + i).toString(16).toUpperCase()}`
                : null,
            serialKey: paired ? `NTV${String(100000 + i * 37)}` : null,
            machineId: paired ? `machine-${mockUuid('6', i + 1).slice(-8)}` : null,
            memory: paired ? '4096' : null,
            totalStorage: paired ? '32' : null,
            freeStorage: paired ? String(12 + (i % 15)) : null,
            publicIp: paired ? `73.${40 + i}.${100 + i}.${20 + i}` : null,
            prevPublicIp: null,
            anydeskId: paired ? `${612345678 + i * 11}` : null,
            tvBrand: paired ? ['Samsung', 'LG', 'Sony', 'TCL'][i % 4] : null,
            rpiModel: paired ? PI_MODELS[i % PI_MODELS.length] : null,
            localDatetime: paired ? ago(0) : null,
            backgroundImageUrl: null,
            updatedAt: ago(offlineDays),
        };
        const internetMetric: InternetMetric = {
            internetMetricId: mockUuid('5', i + 1),
            licenseId,
            downloadMbps: paired ? String(i % 6 === 0 ? 3.2 : 40 + i * 3.5) : '0',
            uploadMbps: paired ? String(10 + i) : '0',
            pingMs: paired ? String(12 + i) : '0',
            internetType: INTERNET_TYPES[i % INTERNET_TYPES.length],
            dateCreated: ago(offlineDays, 1),
        };
        const playerInfo: PlayerInfo = {
            licenseId,
            piSocketId: `sock-${i + 1}`,
            serverVersion: i % 5 === 0 ? '1.12.4' : '2.11.0',
            uiVersion: i % 4 === 0 ? '2.10.0-pi5' : '2.11.0',
            nodeVersion: '20.11.1',
            chromiumVersion: '124.0.6367.78',
            updatedAt: new Date(ago(offlineDays)),
        };
        const timestamp: LicenseTimestamp = {
            licenseId,
            displayStatus: online,
            timeIn: paired ? ago(offlineDays + 1, 3) : null,
            timeOut: state === 'offline' ? ago(offlineDays) : null,
            contentsUpdated: paired ? ago(offlineDays, 6) : null,
            updatedAt: new Date(ago(offlineDays)),
        };
        DEVICE_STATUSES.push(deviceStatus);
        DEVICE_INFOS.push(deviceInfo);
        INTERNET_METRICS.push(internetMetric);
        PLAYER_INFOS.push(playerInfo);
        LICENSE_TIMESTAMPS.push(timestamp);
        if (screen) {
            LICENSE_SCREEN_LINKS.push({
                licenseScreenId: mockUuid('4', i + 1),
                licenseId,
                screenId: screen.screenId,
            });
        }

        const anyDesk: AnyDesk = paired
            ? { id: deviceInfo.anydeskId, password: `pw${1000 + i}` }
            : { id: null, password: null };
        const tags: LicenseTag[] =
            i % 4 === 0
                ? [
                      {
                          tagId: mockUuid('3', (i % 4) + 1),
                          tagLabel: TAG_SEEDS[i % 4].label,
                          color: TAG_SEEDS[i % 4].color,
                      },
                  ]
                : i % 5 === 0
                  ? [
                        {
                            tagId: mockUuid('3', 2),
                            tagLabel: TAG_SEEDS[1].label,
                            color: TAG_SEEDS[1].color,
                        },
                    ]
                  : [];
        const status: LicenseStatus =
            LICENSE_STATUSES[
                state === 'unassigned'
                    ? 2
                    : state === 'ready'
                      ? 1
                      : state === 'pendingInstall'
                        ? 3
                        : state === 'disabled'
                          ? 4
                          : 0
            ];

        return {
            licenseId,
            licenseKey: buildLicenseKey(i + 1),
            ownerId: owner.userId,
            hostLocationId: host?.hostLocationId,
            alias: assigned ? `${ALIAS_WORDS[i % ALIAS_WORDS.length]} Player` : null,
            installRequestDate: installOffset === null ? ago(120 - i) : onDay(installOffset - 11),
            installDate: installOffset === null ? null : onDay(installOffset),
            isActivated: paired,
            isRegistered: paired,
            statusId: status.statusId,
            screenshotUrl: paired ? `https://picsum.photos/seed/license${i + 1}/640/360` : null,
            createdAt: ago(130 - i),
            createdBy: SYSTEM_USER_ID,
            updatedAt: ago(i % 9),
            updatedBy: SYSTEM_USER_ID,
            deletedAt: null,
            deletedBy: '',
            owner,
            hostLocation: host,
            status,
            deviceStatus,
            deviceInfo,
            tags,
            dealer: `${owner.firstName} ${owner.lastName}`,
            anyDesk,
            screen: screen ? toLicenseScreen(screen) : null,
            metadata: null,
            internetMetric,
            playerInfo,
            licenseTimestamp: timestamp,
            businessHours: host ? (host.businessHours as BusinessHourDay[]) : null,
        };
    },
);

/**
 * Stores a `YYYY-MM-DD` date as local noon, as a real API would return a timestamp, so the page
 * never reads it as midnight UTC and shows the day before.
 *
 * @param value - Date-only text or an ISO timestamp.
 * @returns An ISO timestamp, or the value unchanged when it is not date-only.
 */
function toNoonIso(value: string): string {
    const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value);
    if (!match) return value;
    return new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]), 12).toISOString();
}

/** Whole-day count since an ISO timestamp. */
function daysSince(iso: string | null | undefined): number {
    return iso ? (Date.now() - new Date(iso).getTime()) / DAY_MS : 0;
}

/**
 * Tests a license against one `licenseStatus` checklist value.
 *
 * @param license - The license.
 * @param status - Status keyword.
 * @returns True when it matches.
 */
function matchesLicenseStatus(license: ApiLicense, status: string): boolean {
    const assigned: boolean = !!license.hostLocationId;
    const online: boolean =
        !!license.deviceStatus?.piStatus && !!license.deviceStatus?.playerStatus;
    const outDays: number = daysSince(license.licenseTimestamp?.timeOut);
    const paired: boolean = !!license.deviceInfo?.serialKey;
    const special: boolean =
        license.statusId === 2 || license.statusId === 4 || license.statusId === 5;
    switch (status) {
        case 'assigned':
            return assigned;
        case 'unassigned':
            return !assigned;
        case 'online':
            return assigned && online && !special;
        case 'offline':
            return assigned && paired && !online && !special;
        case 'offline_5_days':
            return assigned && paired && !online && !special && outDays > 0 && outDays <= 5;
        case 'offline_6_30_days':
            return assigned && paired && !online && !special && outDays > 5 && outDays <= 30;
        case 'offline_over_30_days':
            return assigned && paired && !online && !special && outDays > 30;
        case 'ready_for_pairing':
            return license.statusId === 2;
        case 'pending_install':
            return license.statusId === 4;
        case 'disabled':
            return license.statusId === 5;
        case 'pending':
            return license.statusId === 2 || license.statusId === 4;
        case 'inactive':
            return !online;
        case 'recent_installs':
            return daysSince(license.installDate) <= 30 && !!license.installDate;
        default:
            return true;
    }
}

/**
 * Splits a comma list or repeated query value into trimmed items.
 *
 * @param req - Mock request.
 * @param key - Query key.
 * @returns The values.
 */
function queryList(req: MockRequest, key: string): string[] {
    return (
        req.query
            .getAll(key)
            ?.flatMap((v: string) => v.split(','))
            .map((v: string) => v.trim())
            .filter(Boolean) ?? []
    );
}

/** License store. */
export const LICENSE_STORE: MockStore<ApiLicense> = createStore<ApiLicense>(
    DEVICES_MOCK_LICENSES,
    'licenseId',
);
/** Screen store. */
const SCREEN_STORE: MockStore<ApiScreen> = createStore<ApiScreen>(DEVICES_MOCK_SCREENS, 'screenId');
/** Screen zone playlist records. */
const ZONE_PLAYLISTS: ApiScreenZonePlaylist[] = DEVICES_MOCK_SCREENS.flatMap(
    (screen: ApiScreen, i: number): ApiScreenZonePlaylist[] => {
        const template =
            TEMPLATE_SEEDS.find((t) => t.id === screen.templateId) ?? TEMPLATE_SEEDS[0];
        const isUnpopulated: boolean = i % 7 === 3;
        const isPartial: boolean = i % 7 === 5;
        if (isUnpopulated) return [];
        return template.zones
            .slice(0, isPartial ? 1 : template.zones.length)
            .map((zoneId: string, z: number): ApiScreenZonePlaylist => ({
                screenId: screen.screenId,
                templateId: template.id,
                templateZoneId: zoneId,
                playlistId:
                    i % 7 === 1 && z === 1
                        ? MOCK_EMPTY_PLAYLIST_IDS[i % MOCK_EMPTY_PLAYLIST_IDS.length]
                        : MOCK_POPULATED_PLAYLIST_IDS[
                              (i * 3 + z) % MOCK_POPULATED_PLAYLIST_IDS.length
                          ],
            }));
    },
);

/** Checklist sections of an installation, with their task labels. */
const CHECKLIST_SEEDS: { title: string; description: string; tasks: string[] }[] = [
    {
        title: 'Pre-Install TV',
        description: 'Checks on the TV before the visit.',
        tasks: ['TV mounted and powered', 'HDMI-CEC tested'],
    },
    {
        title: 'Pre-Install Player (Pi)',
        description: 'Getting the player ready.',
        tasks: [
            'Raspberry Pi imaged',
            'Wi-Fi configured',
            'Player app installed',
            'Speed test passed',
        ],
    },
    {
        title: 'Pre-Install Host (Software)',
        description: 'Host-side software checks.',
        tasks: [
            'Host contact confirmed',
            'Business hours recorded',
            'Anydesk installed',
            'Auto-updates disabled',
            'Screen saver turned off',
            'Backup access set',
        ],
    },
    {
        title: 'Actual Install (Game Day)',
        description: 'The visit that puts the license live.',
        tasks: ['Device paired with license', 'Content playback verified', 'Host sign-off'],
    },
];

/** Generic checklists. */
export const CHECKLIST_STORE: MockStore<ApiChecklists> = createStore<ApiChecklists>(
    CHECKLIST_SEEDS.map((c, i): ApiChecklists => ({
        checklistId: mockUuid('3', 10 + i),
        title: c.title,
        description: c.description,
        entityId: 33,
        items: '{}' as unknown as ApiChecklists['items'],
        createdAt: ago(300),
        createdBy: SYSTEM_USER_ID,
        updatedAt: ago(300),
        updatedBy: SYSTEM_USER_ID,
        deletedAt: null,
        deletedBy: null,
    })),
    'checklistId',
);

/**
 * Works out how many tasks of a license's checklist are done. Installed licenses are complete.
 * The others finish the pre-install sections in order, further along the closer or older their
 * installation date is, and never start the game-day section.
 *
 * @param state - Fleet state of the license.
 * @param i - Position of the license in the fleet.
 * @returns Completed tasks, counted across the sections in order.
 */
function doneTasksOf(state: FleetState, i: number): number {
    const total: number = CHECKLIST_SEEDS.reduce((sum, c) => sum + c.tasks.length, 0);
    if (state !== 'pendingInstall' && state !== 'ready') return total;
    const preInstall: number = total - CHECKLIST_SEEDS[CHECKLIST_SEEDS.length - 1].tasks.length;
    const offset: number = installOffsetOf(state, i) ?? 0;
    const shares: number[] =
        offset < 0 ? [0.4, 0.65, 0.85] : offset <= 7 ? [0.25, 0.5, 0.75] : [0, 0.1, 0.2];
    return Math.round(preInstall * shares[i % shares.length]);
}

/**
 * Positions in the fleet of unpaired licenses whose installation date was set but that never got a
 * checklist, so the Installations page and the Installation tab can show their empty states.
 */
const NO_CHECKLIST_INDEXES: ReadonlySet<number> = new Set([5, 9, 26, 34, 39, 42, 48]);

/** Entity checklist mappings: licenses with a host get the four installation sections, except a few. */
export const ENTITY_CHECKLIST_STORE: MockStore<ApiEntityChecklist> =
    createStore<ApiEntityChecklist>(
        DEVICES_MOCK_LICENSES.flatMap((license: ApiLicense, i: number): ApiEntityChecklist[] => {
            if (!license.hostLocationId || NO_CHECKLIST_INDEXES.has(i)) return [];
            let remaining: number = doneTasksOf(FLEET_STATES[i], i);
            return CHECKLIST_SEEDS.map((seed, c: number): ApiEntityChecklist => {
                const tasks = seed.tasks.map((label: string) => {
                    const completed: boolean = remaining > 0;
                    remaining -= 1;
                    return {
                        label,
                        completed,
                        createdBy: SYSTEM_USER_ID,
                        createdByName: 'Installer Team',
                        createdAt: ago(60 - (i % 40)),
                    };
                });
                return {
                    entityChecklistId: mockUuid('3', 100 + i * 4 + c),
                    targetId: license.licenseId as string,
                    checklistId: mockUuid('3', 10 + c),
                    items: JSON.stringify(tasks) as unknown as ApiEntityChecklist['items'],
                    createdAt: ago(60 - (i % 40)),
                    createdBy: SYSTEM_USER_ID,
                    updatedAt: ago(30 - (i % 25)),
                    updatedBy: SYSTEM_USER_ID,
                    deletedAt: null,
                    deletedBy: null,
                };
            });
        }),
        'entityChecklistId',
    );

/**
 * Looks up a license by id from the route params.
 *
 * @param req - Mock request.
 * @returns The license, or undefined.
 */
function licenseOf(req: MockRequest): ApiLicense | undefined {
    return LICENSE_STORE.get(req.params['id']);
}

/**
 * Builds the telemetry reading for a license.
 *
 * @param license - Target license.
 * @returns The telemetry payload.
 */
function buildTelemetry(license: ApiLicense | undefined): ApiDeviceTelemetry {
    const online: boolean = !!license?.deviceStatus?.piStatus;
    const metric: InternetMetric | null | undefined = license?.internetMetric;
    return {
        serial: license?.deviceInfo?.serialKey ?? '—',
        piStatus: online ? 'Online' : 'Offline',
        lastBootAt: license?.licenseTimestamp?.timeIn ?? ago(2),
        lastDisconnectAt: license?.licenseTimestamp?.timeOut ?? ago(9),
        lastUpdatedAt: ago(0, 0),
        playerStatus: { value: online ? 'running' : 'stopped', reportedAt: ago(0) },
        tvStatus: { value: online ? 'on' : 'standby', reportedAt: ago(0) },
        displayStatus: {
            state: online ? 'connected' : 'disconnected',
            source: 'hdmi',
            reportedAt: ago(0),
        },
        connectionType: { value: metric?.internetType ?? 'Wi-Fi', reportedAt: ago(0) },
        speedtest: {
            downloadMbps: Number(metric?.downloadMbps ?? 0),
            uploadMbps: Number(metric?.uploadMbps ?? 0),
            pingMs: Number(metric?.pingMs ?? 0),
            reportedAt: ago(0, 1),
        },
        storage: { usedPercent: 38, usedGb: 12.2, totalGb: 32, reportedAt: ago(0) },
        ram: { usedPercent: 54, totalMb: 4096, reportedAt: ago(0) },
        piModel: { value: license?.deviceInfo?.rpiModel ?? PI_MODELS[0], reportedAt: ago(1) },
        publicIp: { current: license?.deviceInfo?.publicIp ?? '73.40.100.20', changedAt: ago(14) },
        macAddress: { value: license?.deviceInfo?.macAddress ?? '—', reportedAt: ago(1) },
    };
}

/** Playlist content titles. */
const CONTENT_TITLES: string[] = [
    'Summer Promo',
    'Daily Specials',
    'Brand Intro',
    'Weekend Event',
    'New Arrivals',
    'Loyalty Program',
    'Happy Hour',
    'Seasonal Menu',
    'Community Spotlight',
    'Gift Cards',
    'Hiring Now',
    'Thank You',
];

/** Playlist contents attached to every license. */
const PLAYLIST_CONTENTS: ApiLicensePlaylistContent[] = CONTENT_TITLES.map(
    (title: string, i: number): ApiLicensePlaylistContent => {
        const video: boolean = i % 3 === 0;
        return {
            playlistContentId: mockUuid('0', i + 1),
            playlistId:
                MOCK_POPULATED_PLAYLIST_IDS[i % MOCK_POPULATED_PLAYLIST_IDS.length],
            contentType: 'content',
            contentId: mockUuid('0', 100 + i),
            channelId: mockUuid('0', 200 + (i % 3)),
            sourcePlaylistContentId: mockUuid('0', 300 + i),
            sequence: i + 1,
            duration: video ? 30 : 10,
            isFullscreen: i % 4 === 0,
            metadata: { capType: 'none', priority: 1, playbackMode: 'loop' },
            createdAt: ago(40 - i),
            createdBy: SYSTEM_USER_ID,
            updatedAt: ago(10),
            updatedBy: SYSTEM_USER_ID,
            deletedAt: null,
            deletedBy: '',
            content: {
                title,
                file_type: video ? 'video' : 'image',
                file_name: `${title.toLowerCase().replace(/\s+/g, '-')}.${video ? 'mp4' : 'jpg'}`,
                thumbnail: `https://picsum.photos/seed/content${i + 1}/320/180`,
                duration: video ? 30 : 10,
                url: `https://picsum.photos/seed/content${i + 1}/1280/720`,
                fileType: video ? 'video' : 'image',
                fileName: `${title.toLowerCase().replace(/\s+/g, '-')}.${video ? 'mp4' : 'jpg'}`,
                fileSize: 1_200_000 + i * 90_000,
            },
        };
    },
);

/** How the assets of a license split across the breakdown categories, as shares of its total. */
const CONTENT_CATEGORY_SHARES: [string, string, number][] = [
    ['hosts', 'Host Content', 0.4],
    ['advertisers', 'Advertisers', 0.3],
    ['dealers', 'Dealer Content', 0.2],
    ['channels', 'Channels', 0.1],
];

/**
 * Builds the asset and play-time breakdown of a license from the playlists its screen plays.
 *
 * @param license - The license, or undefined when it is unknown.
 * @returns The breakdown; all zeros for a license with no content yet.
 */
function contentStatsOf(license: ApiLicense | undefined): UiLicenseContentStats {
    const plan: MockLicenseContentPlan | null =
        (license?.screen || (license?.licenseId && demoScreenOf(license.licenseId))) &&
        license.licenseId
            ? licenseContentPlan(license.licenseId)
            : null;
    const assets: number = plan?.assetCount ?? 0;
    const seconds: number = plan?.durationSeconds ?? 0;
    return {
        totalAssets: assets,
        totalDurationSeconds: seconds,
        categories: CONTENT_CATEGORY_SHARES.map(([key, label, share]) => ({
            key,
            label,
            assetCount: Math.round(assets * share),
            assetPercent: assets ? Math.round(share * 100) : 0,
            durationSeconds: Math.round(seconds * share),
            durationPercent: seconds ? Math.round(share * 100) : 0,
        })),
    };
}

/**
 * Builds a weekly stats bucket.
 *
 * @param overall - Total count.
 * @param thisWeek - Count this week.
 * @param lastWeek - Count last week.
 * @param twoWeeksAgo - Count two weeks ago.
 * @returns The bucket.
 */
function weekBucket(
    overall: number,
    thisWeek: number,
    lastWeek: number,
    twoWeeksAgo: number,
): LicenseStats['totalAds'] {
    return { overall, thisWeek, lastWeek, twoWeeksAgo };
}

/**
 * Builds a license list response applying status filters and ordering before paging.
 *
 * @param req - Mock request.
 * @returns The paginated response.
 */
function listLicenses(req: MockRequest): ApiGetAllResponse<ApiLicense> {
    let items: ApiLicense[] = LICENSE_STORE.all();
    const statuses: string[] = queryList(req, 'licenseStatus');
    if (statuses.length) {
        items = items.filter((l: ApiLicense) =>
            statuses.some((s: string) => matchesLicenseStatus(l, s)),
        );
    }
    const orderBy: string | null = req.query.get('orderByLicenseStatus');
    if (orderBy && !req.query.get('sortBy')) {
        const keyOf = (l: ApiLicense): number => {
            const online: boolean = !!l.deviceStatus?.piStatus && !!l.deviceStatus?.playerStatus;
            const display: boolean = !!l.deviceStatus?.displayStatus;
            const hit: boolean =
                orderBy === 'online'
                    ? online
                    : orderBy === 'offline'
                      ? !online
                      : orderBy === 'display_on'
                        ? display
                        : !display;
            return hit ? 0 : 1;
        };
        items = [...items].sort((a: ApiLicense, b: ApiLicense) => keyOf(a) - keyOf(b));
    }
    return query(items, req, [
        'licenseId',
        'licenseKey',
        'alias',
        'hostLocation.city',
        'hostLocation.zip',
        'hostLocation.region',
        'hostLocation.hostLocationName',
        'owner.firstName',
        'owner.lastName',
    ]);
}

/**
 * Builds a license from a create body, filling server fields.
 *
 * @param body - Create body.
 * @param ownerId - Owner id.
 * @returns The new license.
 */
function createLicense(body: Partial<ApiLicense>, ownerId: string | undefined): ApiLicense {
    const n: number = LICENSE_STORE.all().length + 1;
    const owner: LicenseOwner =
        DEVICES_MOCK_OWNERS.find((o: LicenseOwner) => o.userId === (ownerId ?? body.ownerId)) ??
        DEVICES_MOCK_OWNERS[0];
    return LICENSE_STORE.create({
        licenseId: makeId(),
        licenseKey: buildLicenseKey(n + 500),
        ownerId: owner.userId,
        alias: null,
        installRequestDate: null,
        installDate: null,
        isActivated: false,
        isRegistered: false,
        statusId: 3,
        screenshotUrl: null,
        createdAt: new Date().toISOString(),
        createdBy: SYSTEM_USER_ID,
        updatedAt: new Date().toISOString(),
        updatedBy: SYSTEM_USER_ID,
        deletedAt: null,
        deletedBy: '',
        owner,
        status: LICENSE_STATUSES[2],
        tags: [],
        dealer: `${owner.firstName} ${owner.lastName}`,
        screen: null,
        ...body,
    });
}

/** Licenses whose first pairing code was already rejected, so the next code is accepted. */
const REJECTED_LINK_LICENSES: Set<string> = new Set();

/** Name of the device the sample pairing links. */
const SAMPLE_LINKED_DEVICE_NAME: string = 'TV Display 301';

/**
 * Attaches a sample online device to a license and fills in its player data.
 *
 * @param license - The license being linked.
 */
function linkLicenseToSampleDevice(license: ApiLicense): void {
    const licenseId: string = license.licenseId as string;
    const n: number = Number(licenseId.slice(-4).replace(/\D/g, '')) || 301;
    const now: string = new Date().toISOString();
    const deviceStatus: DeviceStatus = {
        licenseId,
        displayStatus: true,
        piStatus: true,
        playerStatus: true,
        tvDisplayStatus: true,
        tvPowerStatus: true,
        isCecEnabled: true,
        updatedAt: now,
    };
    const deviceInfo: DeviceInfo = {
        licenseId,
        macAddress: `DC:A6:32:${(10 + (n % 200)).toString(16).toUpperCase()}:4B:91`,
        serialKey: `NTV${String(100000 + n * 37)}`,
        machineId: `machine-${licenseId.slice(-8)}`,
        memory: '4096',
        totalStorage: '32',
        freeStorage: '24',
        publicIp: `73.${40 + (n % 100)}.112.45`,
        prevPublicIp: null,
        anydeskId: `${612345678 + n}`,
        tvBrand: 'Samsung',
        rpiModel: PI_MODELS[n % PI_MODELS.length],
        localDatetime: now,
        backgroundImageUrl: null,
        updatedAt: now,
    };
    LICENSE_STORE.update(licenseId, {
        deviceStatus,
        deviceInfo,
        isActivated: true,
        isRegistered: true,
        installDate: license.installDate ?? now,
        anyDesk: { id: deviceInfo.anydeskId, password: `pw${1000 + (n % 1000)}` },
        internetMetric: {
            internetMetricId: makeId(),
            licenseId,
            downloadMbps: '86.4',
            uploadMbps: '24.1',
            pingMs: '18',
            internetType: INTERNET_TYPES[n % INTERNET_TYPES.length],
            dateCreated: now,
        },
        playerInfo: {
            licenseId,
            piSocketId: `sock-${n}`,
            serverVersion: '2.11.0',
            uiVersion: '2.11.0',
            nodeVersion: '20.11.1',
            chromiumVersion: '124.0.6367.78',
            updatedAt: new Date(),
        },
        licenseTimestamp: {
            licenseId,
            displayStatus: true,
            timeIn: now,
            timeOut: null,
            contentsUpdated: now,
            updatedAt: new Date(),
        },
        updatedAt: now,
    });
}

/** Mock routes for licenses, screens, device control and checklists. */
export const DEVICES_MOCK_ROUTES: MockRoute[] = [
    {
        method: 'GET',
        path: '/api/licenses/stats',
        handler: () =>
            single({
                totalAds: weekBucket(120, 8, 6, 5),
                totalMenu: weekBucket(64, 4, 5, 3),
                totalClosed: weekBucket(18, 1, 2, 1),
                totalUnassigned: weekBucket(
                    LICENSE_STORE.all().filter((l: ApiLicense) => !l.hostLocationId).length,
                    2,
                    1,
                    2,
                ),
                totalLicenses: weekBucket(LICENSE_STORE.all().length, 14, 11, 9),
                playerUi: {
                    appDescription: 'Player UI',
                    currentVersion: '2.11.0',
                    dateCreated: ago(20),
                    dateUpdated: ago(20),
                },
                playerServer: {
                    appDescription: 'Player Server',
                    currentVersion: '2.11.0',
                    dateCreated: ago(25),
                    dateUpdated: ago(25),
                },
            }),
    },
    {
        method: 'GET',
        path: '/api/licenses/player-server-versions',
        handler: () => list<string>(['1.12.4', '2.10.0', '2.11.0']),
    },
    {
        method: 'GET',
        path: '/api/licenses/player-ui-versions',
        handler: () => list<string>(['1.12.4', '2.10.0-pi5', '2.11.0']),
    },
    {
        method: 'POST',
        path: '/api/licenses/bulk-delete',
        handler: (req: MockRequest) => {
            const body = req.body as { licenseIds?: string[]; ids?: string[] };
            (body.licenseIds ?? body.ids ?? []).forEach((id: string) => LICENSE_STORE.remove(id));
            return null;
        },
    },
    { method: 'GET', path: '/api/licenses', handler: (req: MockRequest) => listLicenses(req) },
    {
        method: 'POST',
        path: '/api/licenses',
        handler: (req: MockRequest) => {
            const body = req.body as Partial<ApiLicense> & {
                licenseCount?: number;
                ownerId?: string;
            };
            if (typeof body.licenseCount === 'number') {
                const created: ApiLicense[] = Array.from({ length: body.licenseCount }, () =>
                    createLicense({}, body.ownerId),
                );
                return list<ApiLicense>(created);
            }
            return createLicense(body, body.ownerId);
        },
    },
    {
        method: 'GET',
        path: '/api/licenses/:id/playlist-contents',
        handler: (req: MockRequest) => query(PLAYLIST_CONTENTS, req),
    },
    {
        method: 'GET',
        path: '/api/licenses/:id/internet-metrics',
        handler: (req: MockRequest) => {
            const metric: InternetMetric | null | undefined = licenseOf(req)?.internetMetric;
            return list<InternetMetric>(metric ? [metric] : []);
        },
    },
    {
        method: 'GET',
        path: '/api/licenses/:id/contents/stats',
        handler: (req: MockRequest) => single(contentStatsOf(licenseOf(req))),
    },
    {
        method: 'GET',
        path: '/api/licenses/:id/player-info',
        handler: (req: MockRequest) => single(licenseOf(req)?.playerInfo ?? PLAYER_INFOS[0]),
    },
    {
        method: 'GET',
        path: '/api/licenses/:id/device-info',
        handler: (req: MockRequest) => licenseOf(req)?.deviceInfo ?? null,
    },
    {
        method: 'GET',
        path: '/api/licenses/:id/screens',
        handler: (req: MockRequest) => {
            const license: ApiLicense | undefined = licenseOf(req);
            const demo: MockDemoScreen | null = license?.licenseId
                ? demoScreenOf(license.licenseId)
                : null;
            const plan: MockLicenseContentPlan | null =
                (license?.screen || demo) && license?.licenseId
                    ? licenseContentPlan(license.licenseId)
                    : null;
            return single({
                screenName: demo?.name ?? license?.screen?.screenName ?? '—',
                screenTemplate: plan?.templateName ?? '—',
                screenPlaylists: (plan?.zones ?? []).map((zone) => ({
                    playlistId: zone.playlistId,
                    playlistName: zone.playlistName,
                    zone: zone.zone,
                })),
                isDemoScreen: !!demo,
                demoScreenId: demo?.demoScreenId ?? null,
            });
        },
    },
    {
        method: 'POST',
        path: '/api/licenses/:id/link',
        latencyMs: 3000,
        handler: (req: MockRequest) => {
            const license: ApiLicense | undefined = licenseOf(req);
            if (!license?.licenseId) return new MockHttpError(404);

            if (!license.deviceInfo?.serialKey && !REJECTED_LINK_LICENSES.has(license.licenseId)) {
                REJECTED_LINK_LICENSES.add(license.licenseId);
                return new MockHttpError(404, { message: 'Code not found' });
            }

            linkLicenseToSampleDevice(license);
            return { status: 'accepted', deviceName: SAMPLE_LINKED_DEVICE_NAME };
        },
    },
    {
        method: 'GET',
        path: '/api/licenses/:id',
        handler: (req: MockRequest) => {
            const license: ApiLicense | undefined = licenseOf(req);
            return single(license ?? DEVICES_MOCK_LICENSES[0]);
        },
    },
    {
        method: 'PATCH',
        path: '/api/licenses/:id',
        handler: (req: MockRequest) => {
            const body = { ...(req.body as Partial<ApiLicense>) };
            if (body.installDate) body.installDate = toNoonIso(body.installDate);
            const updated: ApiLicense | undefined = LICENSE_STORE.update(req.params['id'], {
                ...body,
                updatedAt: new Date().toISOString(),
            });
            return updated ?? (req.body as Partial<ApiLicense>);
        },
    },
    {
        method: 'PUT',
        path: '/api/licenses/:id',
        handler: (req: MockRequest) =>
            LICENSE_STORE.update(req.params['id'], req.body as Partial<ApiLicense>) ?? null,
    },
    {
        method: 'DELETE',
        path: '/api/licenses/:id',
        handler: (req: MockRequest) => {
            LICENSE_STORE.remove(req.params['id']);
            return null;
        },
    },

    {
        method: 'GET',
        path: '/api/device-statuses/:id',
        handler: (req: MockRequest) => single(licenseOf(req)?.deviceStatus ?? DEVICE_STATUSES[0]),
    },
    {
        method: 'GET',
        path: '/api/device-info/:id',
        handler: (req: MockRequest) => single(licenseOf(req)?.deviceInfo ?? DEVICE_INFOS[0]),
    },
    {
        method: 'GET',
        path: '/api/device-info',
        handler: (req: MockRequest) =>
            query(
                LICENSE_STORE.all().map((l: ApiLicense) => l.deviceInfo as DeviceInfo),
                req,
                ['licenseId', 'macAddress', 'serialKey'],
            ),
    },
    {
        method: 'GET',
        path: '/api/license-timestamps/:id',
        handler: (req: MockRequest) =>
            single(licenseOf(req)?.licenseTimestamp ?? LICENSE_TIMESTAMPS[0]),
    },
    {
        method: 'POST',
        path: '/api/device-control',
        handler: (req: MockRequest) => {
            const body = req.body as { eventKey: string; licenseIds?: string[] };
            const license: ApiLicense | undefined = LICENSE_STORE.get(body.licenseIds?.[0] ?? '');
            const reqId: string = makeId();
            const base = {
                reqId,
                message: 'Request accepted',
                ack: { reqId, message: 'Request accepted' },
                skipped: [],
            };
            switch (body.eventKey) {
                case 'getDeviceStatus': {
                    const online: boolean = !!license?.deviceStatus?.piStatus;
                    const status: ApiDeviceStatusResponse = {
                        count: 1,
                        onlineCount: online ? 1 : 0,
                        offlineCount: online ? 0 : 1,
                        devices: [
                            {
                                serial: license?.deviceInfo?.serialKey ?? '—',
                                status: online ? 'Online' : 'Offline',
                                lastSeen: ago(0, 0),
                                caReady: 'true',
                                platform: 'linux/arm64',
                            },
                        ],
                    };
                    return single({ ...base, ...status });
                }
                case 'getTelemetry':
                    return single(buildTelemetry(license));
                case 'gatherTelemetry':
                    return single({ ...base, cooledDown: false });
                case 'updateContent':
                    recordPushRun(body.licenseIds ?? []);
                    return single(base);
                case 'unlinkLicense':
                    if (license) {
                        LICENSE_STORE.update(license.licenseId as string, { isRegistered: false });
                    }
                    return single(base);
                default:
                    return single(base);
            }
        },
    },

    {
        method: 'GET',
        path: '/api/screen-types',
        handler: (req: MockRequest) => query(DEVICES_MOCK_SCREEN_TYPES, req, ['name']),
    },

    {
        method: 'GET',
        path: '/api/screens/stats',
        handler: () => {
            const total: number = SCREEN_STORE.all().length;
            const stats: ApiScreensStats = {
                totalScreens: {
                    overall: total,
                    thisWeek: 3,
                    lastWeek: 2,
                    twoWeeksAgo: 4,
                    thisWeekChangePercent: 50,
                    thisWeekTrend: 'up',
                    lastWeekChangePercent: 50,
                    lastWeekTrend: 'down',
                },
            };
            return single(stats);
        },
    },
    {
        method: 'GET',
        path: '/api/screens',
        handler: (req: MockRequest) =>
            query(SCREEN_STORE.all(), req, ['screenName', 'dealerAlias']),
    },
    {
        method: 'POST',
        path: '/api/screens',
        handler: (req: MockRequest) => {
            const body = req.body as CreateScreenDto;
            const host: HostLocation | undefined = DEVICES_MOCK_HOSTS.find(
                (h: HostLocation) => h.hostLocationId === body.hostLocationId,
            );
            const owner: LicenseOwner =
                DEVICES_MOCK_OWNERS.find(
                    (o: LicenseOwner) => o.userId === (body.ownerId ?? host?.ownerId),
                ) ?? DEVICES_MOCK_OWNERS[0];
            const type: ApiScreenType | undefined = DEVICES_MOCK_SCREEN_TYPES.find(
                (t: ApiScreenType) => t.screenTypeId === body.screenTypeId,
            );
            const template = TEMPLATE_SEEDS.find((t) => t.id === body.templateId);
            const screen: ApiScreen = SCREEN_STORE.create({
                screenId: makeId(),
                screenName: body.screenName,
                description: body.description ?? null,
                hostLocationId: body.hostLocationId ?? '',
                hostLocationName: host?.hostLocationName ?? null,
                templateId: body.templateId,
                templateName: template?.name ?? null,
                ownerId: owner.userId,
                ownerName: `${owner.firstName} ${owner.lastName}`,
                dealerAlias: `${owner.lastName.toLowerCase().slice(0, 4)}-001`,
                screenTypeId: body.screenTypeId,
                screenTypeName: type?.name ?? null,
                metadata: null,
                createdAt: new Date().toISOString(),
                createdBy: SYSTEM_USER_ID,
                createdByName: `${owner.firstName} ${owner.lastName}`,
                updatedAt: null,
                updatedBy: null,
                tags: [],
            });
            (body.zones ?? []).forEach((z) =>
                ZONE_PLAYLISTS.push({
                    screenId: screen.screenId,
                    templateId: body.templateId,
                    templateZoneId: z.templateZoneId,
                    playlistId: z.playlistId,
                }),
            );
            (body.licenses ?? []).forEach((l) =>
                LICENSE_SCREEN_LINKS.push({
                    licenseScreenId: makeId(),
                    licenseId: l.licenseId,
                    screenId: screen.screenId,
                }),
            );
            return single(screen);
        },
    },
    {
        method: 'POST',
        path: '/api/screens/:id/licenses/assign',
        handler: (req: MockRequest) => {
            (req.body as LicenseAssignmentDto).licenseIds.forEach((licenseId: string) => {
                if (
                    !LICENSE_SCREEN_LINKS.some(
                        (l) => l.licenseId === licenseId && l.screenId === req.params['id'],
                    )
                ) {
                    LICENSE_SCREEN_LINKS.push({
                        licenseScreenId: makeId(),
                        licenseId,
                        screenId: req.params['id'],
                    });
                }
            });
            return single({ message: 'Licenses assigned successfully' });
        },
    },
    {
        method: 'POST',
        path: '/api/screens/:id/licenses/unassign',
        handler: (req: MockRequest) => {
            const ids: string[] = (req.body as LicenseAssignmentDto).licenseIds;
            for (let i: number = LICENSE_SCREEN_LINKS.length - 1; i >= 0; i--) {
                const link: ApiLicenseScreenLink = LICENSE_SCREEN_LINKS[i];
                if (link.screenId === req.params['id'] && ids.includes(link.licenseId)) {
                    LICENSE_SCREEN_LINKS.splice(i, 1);
                }
            }
            return single({ message: 'Licenses unassigned successfully' });
        },
    },
    {
        method: 'GET',
        path: '/api/screens/:id',
        handler: (req: MockRequest) => {
            const screen: ApiScreen | undefined = SCREEN_STORE.get(req.params['id']);
            return single(screen ?? DEVICES_MOCK_SCREENS[0]);
        },
    },
    {
        method: 'PATCH',
        path: '/api/screens/:id',
        handler: (req: MockRequest) => {
            const body = req.body as UpdateScreenDto;
            const patch: Partial<ApiScreen> = { updatedAt: new Date().toISOString() };
            if (body.screenName != null) patch.screenName = body.screenName;
            if (body.description !== undefined) patch.description = body.description;
            if (body.hostLocationId != null) {
                patch.hostLocationId = body.hostLocationId;
                patch.hostLocationName =
                    DEVICES_MOCK_HOSTS.find(
                        (h: HostLocation) => h.hostLocationId === body.hostLocationId,
                    )?.hostLocationName ?? null;
            }
            if (body.templateId != null) {
                patch.templateId = body.templateId;
                patch.templateName =
                    TEMPLATE_SEEDS.find((t) => t.id === body.templateId)?.name ?? null;
            }
            if (body.screenTypeId != null) {
                patch.screenTypeId = body.screenTypeId;
                patch.screenTypeName =
                    DEVICES_MOCK_SCREEN_TYPES.find(
                        (t: ApiScreenType) => t.screenTypeId === body.screenTypeId,
                    )?.name ?? null;
            }
            if (typeof body.metadata === 'string') {
                try {
                    patch.metadata = JSON.parse(body.metadata) as Record<string, unknown>;
                } catch {
                    patch.metadata = null;
                }
            }
            const updated: ApiScreen | undefined = SCREEN_STORE.update(req.params['id'], patch);
            return single(updated ?? DEVICES_MOCK_SCREENS[0]);
        },
    },
    {
        method: 'DELETE',
        path: '/api/screens/:id',
        handler: (req: MockRequest) => {
            SCREEN_STORE.remove(req.params['id']);
            return { message: 'Screen deleted successfully' };
        },
    },

    {
        method: 'GET',
        path: '/api/screen-zone-playlists',
        handler: (req: MockRequest) => query(ZONE_PLAYLISTS, req),
    },
    {
        method: 'POST',
        path: '/api/screen-zone-playlists',
        handler: (req: MockRequest) => {
            const body = req.body as CreateScreenZonePlaylistDto;
            const existing: ApiScreenZonePlaylist | undefined = ZONE_PLAYLISTS.find(
                (z: ApiScreenZonePlaylist) =>
                    z.screenId === body.screenId && z.templateZoneId === body.templateZoneId,
            );
            if (existing) {
                existing.playlistId = body.playlistId;
                return single({ ...existing });
            }
            ZONE_PLAYLISTS.push({ ...body });
            return single({ ...body });
        },
    },
    {
        method: 'PATCH',
        path: '/api/screen-zone-playlists/:screenId/:templateId/:zoneId',
        handler: (req: MockRequest) => {
            const row: ApiScreenZonePlaylist | undefined = ZONE_PLAYLISTS.find(
                (z: ApiScreenZonePlaylist) =>
                    z.screenId === req.params['screenId'] &&
                    z.templateId === req.params['templateId'] &&
                    z.templateZoneId === req.params['zoneId'],
            );
            const playlistId: string = (req.body as { playlistId: string }).playlistId;
            if (!row) {
                const created: ApiScreenZonePlaylist = {
                    screenId: req.params['screenId'],
                    templateId: req.params['templateId'],
                    templateZoneId: req.params['zoneId'],
                    playlistId,
                };
                ZONE_PLAYLISTS.push(created);
                return single(created);
            }
            row.playlistId = playlistId;
            return single({ ...row });
        },
    },
    {
        method: 'DELETE',
        path: '/api/screen-zone-playlists/:screenId/:templateId/:zoneId',
        handler: (req: MockRequest) => {
            const index: number = ZONE_PLAYLISTS.findIndex(
                (z: ApiScreenZonePlaylist) =>
                    z.screenId === req.params['screenId'] &&
                    z.templateId === req.params['templateId'] &&
                    z.templateZoneId === req.params['zoneId'],
            );
            if (index >= 0) ZONE_PLAYLISTS.splice(index, 1);
            return null;
        },
    },
    {
        method: 'GET',
        path: '/api/license-screens',
        handler: (req: MockRequest) => query(LICENSE_SCREEN_LINKS, req),
    },

    {
        method: 'GET',
        path: '/api/checklists',
        handler: (req: MockRequest) => query(CHECKLIST_STORE.all(), req, ['title']),
    },
    {
        method: 'POST',
        path: '/api/checklists',
        handler: (req: MockRequest) => {
            const body = req.body as CreateChecklistDto;
            return CHECKLIST_STORE.create({
                checklistId: makeId(),
                title: body.title,
                description: body.description,
                entityId: body.entityId,
                items: body.items as ApiChecklists['items'],
                createdAt: new Date().toISOString(),
                createdBy: body.createdBy ?? SYSTEM_USER_ID,
                updatedAt: new Date().toISOString(),
                updatedBy: body.createdBy ?? SYSTEM_USER_ID,
                deletedAt: null,
                deletedBy: null,
            });
        },
    },
    {
        method: 'PATCH',
        path: '/api/checklists/:id',
        handler: (req: MockRequest) =>
            CHECKLIST_STORE.update(req.params['id'], {
                ...(req.body as Partial<ApiChecklists>),
                updatedAt: new Date().toISOString(),
            }) ?? null,
    },
    {
        method: 'DELETE',
        path: '/api/checklists/:id',
        handler: (req: MockRequest) => {
            CHECKLIST_STORE.remove(req.params['id']);
            return null;
        },
    },

    {
        method: 'GET',
        path: '/api/entity-checklists',
        handler: (req: MockRequest) => {
            const response: ApiGetAllResponse<ApiEntityChecklist> = query(
                ENTITY_CHECKLIST_STORE.all(),
                req,
            );
            return req.query.get('limit')
                ? response
                : {
                      data: ENTITY_CHECKLIST_STORE.all(),
                      meta: buildMeta(
                          1,
                          ENTITY_CHECKLIST_STORE.all().length || 1,
                          ENTITY_CHECKLIST_STORE.all().length,
                      ),
                  };
        },
    },
    {
        method: 'POST',
        path: '/api/entity-checklists',
        handler: (req: MockRequest) => {
            const body = req.body as CreateEntityChecklistDto;
            return ENTITY_CHECKLIST_STORE.create({
                entityChecklistId: makeId(),
                targetId: body.targetId,
                checklistId: body.checklistId,
                items: body.items as ApiEntityChecklist['items'],
                createdAt: new Date().toISOString(),
                createdBy: body.createdBy ?? SYSTEM_USER_ID,
                updatedAt: new Date().toISOString(),
                updatedBy: body.createdBy ?? SYSTEM_USER_ID,
                deletedAt: null,
                deletedBy: null,
            });
        },
    },
    {
        method: 'PATCH',
        path: '/api/entity-checklists/:id',
        handler: (req: MockRequest) => {
            const body = req.body as Partial<CreateEntityChecklistDto>;
            return (
                ENTITY_CHECKLIST_STORE.update(req.params['id'], {
                    ...(body.items !== undefined
                        ? { items: body.items as ApiEntityChecklist['items'] }
                        : {}),
                    ...(body.checklistId ? { checklistId: body.checklistId } : {}),
                    updatedAt: new Date().toISOString(),
                }) ?? null
            );
        },
    },
    {
        method: 'DELETE',
        path: '/api/entity-checklists/:id',
        handler: (req: MockRequest) => {
            ENTITY_CHECKLIST_STORE.remove(req.params['id']);
            return null;
        },
    },
];
