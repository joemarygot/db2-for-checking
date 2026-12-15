/** Shared Imports */
import { QueryFilter } from '@shared/interfaces';
import { advertiserUploads } from './advertiser-uploads.mock';

/** Core Imports */
import { CreateUserDTO } from '@core/dto';
import { AssignUserDealersDto, UpdateUserAccountStatusDto } from '@core/dto/users.dto';
import {
    AdvertiserProofReportDto,
    ApiAdvertiser,
    ApiAdvertiserAnalytics,
    ApiAdvertiserChange,
    ApiAdvertiserContent,
    ApiAdvertiserDealer,
    ApiAdvertiserDetail,
    ApiAdvertiserLocation,
    ApiAdvertiserPlayLocation,
    ApiAdvertiserProfile,
    ApiCategoryShare,
    ApiPlaysThresholdPoint,
    CreateAdvertiserDto,
    UpdateAdvertiserDto,
} from '@core/services/advertisers/advertisers.interface';
import {
    ApiClientInformation,
    ApiDealerHost,
    ApiDealerInformation,
    ApiDealerRiskStat,
    ApiDealerSetupProgressStat,
    ApiDealerStats,
    DealerPatchBody,
    DealerRiskStatus,
    DealerStatusInformation,
    DealerUserClientAssignment,
    DealerUserInfo,
} from '@core/services/dealer/dealer.interface';
import {
    ApiHostAdvertiser,
    ApiHostAnalytics,
    ApiHostAnalyticsPoint,
    ApiHostLicenseStats,
    ApiHostLocation,
    ApiHostStats,
    CreateHostDto,
    HostStatsBucket,
    UpdateHostDto,
} from '@core/services/hosts/hosts.interfaces';
import { ApiClientType } from '@core/services/interfaces';
import { MetadataRecord } from '@core/services/licenses/licenses.interfaces';
import {
    ApiRole,
    ApiUser,
    ApiUserActivity,
    ApiUserAssignedDealer,
    ApiUserClientAssignment,
    ApiUserSessions,
    ApiUsersStats,
    UsersQueryParams,
} from '@core/services/users/users.interface';

/** Feature Imports */

/** Local Imports */
import {
    ADVERTISER_HOST_SEEDS,
    advertiserExtras,
    buildAdvertiserProfile,
    buildProofReport,
    DEALER_HAS_PROSPECT_ANALYZER,
    MockPlaysPeriod,
    RECENT_ADVERTISER_AGES,
} from './advertisers.mock';
import { buildDealerLicenses } from './dealer-licenses.mock';
import { MockRequest, MockRoute } from './mock-backend.types';
import {
    buildMeta,
    createStore,
    list,
    makeId,
    MockStore,
    query,
    single,
} from './mock-backend.util';

/** Client/role association row of `/api/user-client-assignments`, keyed by the owning user. */
export type MockClientAssignment = ApiUserClientAssignment & { ownerId: string };

/** Static description of a seeded dealer. */
interface DealerSeed {
    /** Short alias shown in the table. */
    alias: string;
    /** Registered business name. */
    business: string;
    /** Contact first name. */
    first: string;
    /** Contact last name. */
    last: string;
    /** Street address. */
    address: string;
    /** City name. */
    city: string;
    /** State code. */
    state: string;
    /** Region code. */
    region: string;
    /** ZIP code. */
    zip: string;
    /** Latitude. */
    lat: number;
    /** Longitude. */
    lng: number;
    /** Dealer age in days. */
    ageDays: number;
    /** Whether the dealer is active. */
    active: boolean;
    /** License risk band. */
    risk: DealerRiskStatus;
    /** Licenses not yet assigned to a host. */
    unassigned: number;
    /** Timezone id, 1 Eastern, 2 Central, 3 Mountain, 4 Pacific. */
    tz: number;
}

/** Static description of a seeded host: name, category, dealer index, address, city, licenses, status. */
type HostSeed = [string, string, number, string, string, number, number];

/** Static description of a seeded advertiser: business, alias, dealer index, city, state, active. */
type AdvertiserSeed = [string, string, number, string, string, boolean];

/** Builds a deterministic uuid from a group and an index. */
function mockUuid(group: number, index: number): string {
    return `${group.toString(16).padStart(8, '0')}-0000-4000-8000-${index.toString(16).padStart(12, '0')}`;
}

/** Returns an ISO timestamp the given number of days in the past. */
function daysAgo(days: number): string {
    return new Date(Date.now() - days * 86_400_000).toISOString();
}

/** Reads a request body as the given type. */
function bodyOf<T>(req: MockRequest): T {
    return (req.body ?? {}) as T;
}

/** Parses a JSON-encoded metadata string, returning an empty record on failure. */
function parseMetadata(value: unknown): MetadataRecord {
    if (typeof value !== 'string') return {};
    try {
        const parsed: unknown = JSON.parse(value);
        return parsed && typeof parsed === 'object' ? (parsed as MetadataRecord) : {};
    } catch {
        return {};
    }
}

/** Copies the listed keys that are defined on the source. */
function pickDefined(source: object | undefined, keys: string[]): Record<string, unknown> {
    const record = (source ?? {}) as Record<string, unknown>;
    return Object.fromEntries(
        keys.filter((key) => record[key] !== undefined).map((key) => [key, record[key]]),
    );
}

/** Builds an empty single-record envelope for an unknown id. */
function notFound(): { data: null; meta: ReturnType<typeof buildMeta> } {
    return { data: null, meta: buildMeta(1, 1, 0) };
}

/** Organization every mock user signs in to. */
const ORG_ID: string = mockUuid(0xa0, 1);

/** Client information id used for staff accounts that belong to no dealer. */
const ORG_CLIENT_INFORMATION_ID: string = mockUuid(0xa0, 2);

/** Fixed audit user id for seeded rows. */
const SYSTEM_USER_ID: string = mockUuid(7, 1);

/** Client types the app knows about. */
const CLIENT_TYPES: ApiClientType[] = [
    ['super_admin', 'Super Admin', 'Full platform access'],
    ['dealer_admin', 'Dealer Admin', 'Manages a group of dealers'],
    ['dealer', 'Dealer', 'Owns hosts, licenses and screens'],
    ['sub_dealer', 'Sub Dealer', 'Works under a dealer'],
    ['advertiser', 'Advertiser', 'Buys ad placement on hosts'],
    ['host', 'Host', 'Venue that displays content'],
    ['user', 'User', 'Standard platform user'],
].map(([code, name, description], index): ApiClientType => ({
    clientTypeId: mockUuid(9, index + 1),
    clientTypeCode: code,
    clientTypeName: name,
    clientTypeDescription: description,
    organizationId: ORG_ID,
    createdAt: daysAgo(900),
    updatedAt: daysAgo(900),
    createdBy: SYSTEM_USER_ID,
    updatedBy: SYSTEM_USER_ID,
}));

/** Looks up a client type by its code. */
function clientTypeByCode(code: string): ApiClientType {
    return CLIENT_TYPES.find((type) => type.clientTypeCode === code) ?? CLIENT_TYPES[6];
}

/** Roles, each tied to a client type code. */
const ROLES: (ApiRole & { clientTypeCode: string })[] = [
    ['super_admin', 'Super Admin', 'super_admin'],
    ['admin', 'Admin', 'user'],
    ['dealer_admin', 'Dealer Admin', 'dealer_admin'],
    ['dealer', 'Dealer', 'dealer'],
    ['sub_dealer', 'Sub Dealer', 'sub_dealer'],
    ['advertiser', 'Advertiser', 'advertiser'],
].map(([roleCode, roleName, clientTypeCode], index) => ({
    roleId: mockUuid(8, index + 1),
    roleCode,
    roleName,
    description: `${roleName} role`,
    clientTypeCode,
}));

/** Looks up a role by its code. */
function roleByCode(code: string): ApiRole & { clientTypeCode: string } {
    return ROLES.find((role) => role.roleCode === code) ?? ROLES[1];
}

/** Active status lookup row. */
const ACTIVE_STATUS: DealerStatusInformation = {
    statusId: 1,
    statusLabel: 'active',
    description: 'Active',
    createdBy: null,
    updatedBy: null,
    createdAt: null,
    updatedAt: null,
};

/** Inactive status lookup row. */
const INACTIVE_STATUS: DealerStatusInformation = {
    statusId: 2,
    statusLabel: 'inactive',
    description: 'Inactive',
    createdBy: null,
    updatedBy: null,
    createdAt: null,
    updatedAt: null,
};

/** Seeded dealers. */
const DEALER_SEEDS: DealerSeed[] = [
    {
        alias: 'lonestar-signage',
        business: 'Lone Star Signage LLC',
        first: 'Marcus',
        last: 'Delgado',
        address: '1200 Congress Ave',
        city: 'Austin',
        state: 'TX',
        region: 'SW',
        zip: '78701',
        lat: 30.2711,
        lng: -97.7437,
        ageDays: 640,
        active: true,
        risk: 'onTrack',
        unassigned: 3,
        tz: 2,
    },
    {
        alias: 'sunbelt-digital',
        business: 'Sunbelt Digital Media',
        first: 'Rachel',
        last: 'Nguyen',
        address: '455 N Central Ave',
        city: 'Phoenix',
        state: 'AZ',
        region: 'SW',
        zip: '85004',
        lat: 33.4568,
        lng: -112.0734,
        ageDays: 512,
        active: true,
        risk: 'atRisk',
        unassigned: 5,
        tz: 3,
    },
    {
        alias: 'great-lakes',
        business: 'Great Lakes Display Co',
        first: 'Thomas',
        last: 'Kowalski',
        address: '230 W Washington St',
        city: 'Chicago',
        state: 'IL',
        region: 'MW',
        zip: '60606',
        lat: 41.8832,
        lng: -87.6342,
        ageDays: 801,
        active: true,
        risk: 'onTrack',
        unassigned: 2,
        tz: 2,
    },
    {
        alias: 'pacific-coast',
        business: 'Pacific Coast Screens',
        first: 'Elena',
        last: 'Ramirez',
        address: '900 Broadway',
        city: 'San Diego',
        state: 'CA',
        region: 'W',
        zip: '92101',
        lat: 32.7157,
        lng: -117.1611,
        ageDays: 372,
        active: true,
        risk: 'highRisk',
        unassigned: 8,
        tz: 4,
    },
    {
        alias: 'empire-visuals',
        business: 'Empire State Visuals Inc',
        first: 'Jonathan',
        last: 'Pierce',
        address: '75 State St',
        city: 'Albany',
        state: 'NY',
        region: 'NE',
        zip: '12207',
        lat: 42.6526,
        lng: -73.7562,
        ageDays: 955,
        active: true,
        risk: 'onTrack',
        unassigned: 1,
        tz: 1,
    },
    {
        alias: 'peach-state',
        business: 'Peach State Media Group',
        first: 'Danielle',
        last: 'Brooks',
        address: '191 Peachtree St NE',
        city: 'Atlanta',
        state: 'GA',
        region: 'SE',
        zip: '30303',
        lat: 33.7596,
        lng: -84.388,
        ageDays: 288,
        active: true,
        risk: 'atRisk',
        unassigned: 4,
        tz: 1,
    },
    {
        alias: 'rocky-mountain',
        business: 'Rocky Mountain Signals',
        first: 'Kevin',
        last: 'Haas',
        address: '1600 Glenarm Pl',
        city: 'Denver',
        state: 'CO',
        region: 'W',
        zip: '80202',
        lat: 39.745,
        lng: -104.9916,
        ageDays: 430,
        active: true,
        risk: 'onTrack',
        unassigned: 0,
        tz: 3,
    },
    {
        alias: 'bayou-broadcast',
        business: 'Bayou Broadcast Group',
        first: 'Amelie',
        last: 'Boudreaux',
        address: '650 Poydras St',
        city: 'New Orleans',
        state: 'LA',
        region: 'SE',
        zip: '70130',
        lat: 29.949,
        lng: -90.071,
        ageDays: 205,
        active: false,
        risk: 'highRisk',
        unassigned: 6,
        tz: 2,
    },
    {
        alias: 'evergreen-display',
        business: 'Evergreen Display Partners',
        first: 'Nathan',
        last: 'Olsen',
        address: '801 Second Ave',
        city: 'Seattle',
        state: 'WA',
        region: 'W',
        zip: '98104',
        lat: 47.604,
        lng: -122.3301,
        ageDays: 77,
        active: true,
        risk: 'onTrack',
        unassigned: 2,
        tz: 4,
    },
    {
        alias: 'midwest-marquee',
        business: 'Midwest Marquee LLC',
        first: 'Patricia',
        last: 'Whitfield',
        address: '1100 Main St',
        city: 'Kansas City',
        state: 'MO',
        region: 'MW',
        zip: '64105',
        lat: 39.0997,
        lng: -94.5786,
        ageDays: 590,
        active: true,
        risk: 'atRisk',
        unassigned: 3,
        tz: 2,
    },
    {
        alias: 'sunshine-screens',
        business: 'Sunshine Screens Florida',
        first: 'Carlos',
        last: 'Mendoza',
        address: '400 S Orange Ave',
        city: 'Orlando',
        state: 'FL',
        region: 'SE',
        zip: '32801',
        lat: 28.5383,
        lng: -81.3792,
        ageDays: 150,
        active: true,
        risk: 'onTrack',
        unassigned: 7,
        tz: 1,
    },
    {
        alias: 'keystone-signs',
        business: 'Keystone Digital Signs',
        first: 'Margaret',
        last: 'Sullivan',
        address: '525 Liberty Ave',
        city: 'Pittsburgh',
        state: 'PA',
        region: 'NE',
        zip: '15222',
        lat: 40.4406,
        lng: -79.9959,
        ageDays: 710,
        active: true,
        risk: 'onTrack',
        unassigned: 1,
        tz: 1,
    },
    {
        alias: 'buckeye-media',
        business: 'Buckeye Media Works',
        first: 'Isaac',
        last: 'Turner',
        address: '88 E Broad St',
        city: 'Columbus',
        state: 'OH',
        region: 'MW',
        zip: '43215',
        lat: 39.9612,
        lng: -82.9988,
        ageDays: 33,
        active: true,
        risk: 'onTrack',
        unassigned: 9,
        tz: 1,
    },
    {
        alias: 'music-city',
        business: 'Music City Displays',
        first: 'Hannah',
        last: 'Fletcher',
        address: '211 Commerce St',
        city: 'Nashville',
        state: 'TN',
        region: 'SE',
        zip: '37201',
        lat: 36.1627,
        lng: -86.7816,
        ageDays: 468,
        active: false,
        risk: 'highRisk',
        unassigned: 4,
        tz: 2,
    },
    {
        alias: 'granite-state',
        business: 'Granite State Signage',
        first: 'Owen',
        last: 'Callahan',
        address: '1000 Elm St',
        city: 'Manchester',
        state: 'NH',
        region: 'NE',
        zip: '03101',
        lat: 42.9956,
        lng: -71.4548,
        ageDays: 262,
        active: true,
        risk: 'atRisk',
        unassigned: 2,
        tz: 1,
    },
    {
        alias: 'high-desert',
        business: 'High Desert Media',
        first: 'Lucia',
        last: 'Archuleta',
        address: '201 3rd St NW',
        city: 'Albuquerque',
        state: 'NM',
        region: 'SW',
        zip: '87102',
        lat: 35.0844,
        lng: -106.6504,
        ageDays: 120,
        active: true,
        risk: 'onTrack',
        unassigned: 0,
        tz: 3,
    },
];

/** Seeded hosts. */
const HOST_SEEDS: HostSeed[] = [
    ['Barton Springs Taqueria', 'Restaurant', 0, '2201 Barton Springs Rd', 'Austin', 4, 1],
    ['Republic Square Coffee', 'Coffee Shop', 0, '422 Guadalupe St', 'Austin', 2, 1],
    ['Hill Country Fitness', 'Gym', 0, '9500 Research Blvd', 'Austin', 6, 1],
    ['Desert Bloom Cafe', 'Coffee Shop', 1, '3120 E Camelback Rd', 'Phoenix', 3, 1],
    ['Saguaro Auto Spa', 'Car Wash', 1, '1815 W Indian School Rd', 'Phoenix', 2, 0],
    ['Copper State Barbers', 'Barber Shop', 1, '705 N 7th St', 'Phoenix', 1, 1],
    ['Lakeshore Bagels', 'Bakery', 2, '1520 N Clark St', 'Chicago', 3, 1],
    ['Windy City Lanes', 'Bowling Alley', 2, '2350 S Archer Ave', 'Chicago', 8, 1],
    ['Loop Eye Care', 'Optometrist', 2, '35 E Wacker Dr', 'Chicago', 2, 1],
    ['Gaslamp Sushi Bar', 'Restaurant', 3, '540 Fifth Ave', 'San Diego', 5, 1],
    ['Mission Beach Surf Shop', 'Retail', 3, '3702 Mission Blvd', 'San Diego', 2, 1],
    ['Coronado Dental', 'Dentist', 3, '1150 Orange Ave', 'Coronado', 3, 0],
    ['Hudson Valley Pizza', 'Restaurant', 4, '112 Central Ave', 'Albany', 2, 1],
    ['Capitol Hill Pharmacy', 'Pharmacy', 4, '44 Madison Ave', 'Albany', 3, 1],
    ['Magnolia Soul Kitchen', 'Restaurant', 5, '840 Ponce de Leon Ave', 'Atlanta', 4, 1],
    ['Midtown Laundry', 'Laundromat', 5, '1090 Piedmont Ave', 'Atlanta', 2, 1],
    ['Buckhead Cuts', 'Barber Shop', 5, '3393 Peachtree Rd', 'Atlanta', 1, 0],
    ['Mile High Brewing', 'Brewery', 6, '1900 Blake St', 'Denver', 6, 1],
    ['Larimer Yoga Studio', 'Gym', 6, '2640 Larimer St', 'Denver', 3, 1],
    ['French Quarter Po-Boys', 'Restaurant', 7, '811 Bourbon St', 'New Orleans', 3, 0],
    ['Garden District Books', 'Retail', 7, '2727 Prytania St', 'New Orleans', 1, 1],
    ['Pike Place Fish Counter', 'Grocery', 8, '85 Pike St', 'Seattle', 4, 1],
    ['Ballard Bike Works', 'Retail', 8, '5420 Leary Ave NW', 'Seattle', 2, 1],
    ['Country Club Plaza Salon', 'Salon', 9, '4700 Wornall Rd', 'Kansas City', 3, 1],
    ['Barbecue Junction', 'Restaurant', 9, '3205 Main St', 'Kansas City', 5, 1],
    ['International Drive Arcade', 'Arcade', 10, '8967 International Dr', 'Orlando', 7, 1],
    ['Lake Eola Smoothies', 'Cafe', 10, '120 N Orange Ave', 'Orlando', 2, 1],
    ['Steel City Tire & Lube', 'Auto Service', 11, '3300 Penn Ave', 'Pittsburgh', 3, 1],
    ['Strip District Market', 'Grocery', 11, '2100 Smallman St', 'Pittsburgh', 4, 1],
    ['Short North Gallery Cafe', 'Cafe', 12, '780 N High St', 'Columbus', 2, 1],
    ['Broadway Honky Tonk', 'Bar', 13, '417 Broadway', 'Nashville', 5, 0],
    ['Gulch Urgent Care', 'Clinic', 13, '1010 Division St', 'Nashville', 3, 1],
    ['Merrimack Hardware', 'Retail', 14, '299 Hanover St', 'Manchester', 2, 1],
    ['Old Town Taco Stand', 'Restaurant', 15, '1920 Central Ave SW', 'Albuquerque', 2, 1],
    ['Sandia Peak Gear', 'Retail', 15, '4400 Montgomery Blvd NE', 'Albuquerque', 3, 1],
];

/** Seeded advertisers. */
const ADVERTISER_SEEDS: AdvertiserSeed[] = [
    ['Rodeo Boots & Saddlery', 'rodeo-boots', 0, 'Austin', 'TX', true],
    ['Cactus Jack Realty', 'cactus-jack', 1, 'Phoenix', 'AZ', true],
    ['Lakefront Auto Group', 'lakefront-auto', 2, 'Chicago', 'IL', true],
    ['Blue Wave Insurance', 'blue-wave', 3, 'San Diego', 'CA', false],
    ['Hudson Credit Union', 'hudson-cu', 4, 'Albany', 'NY', true],
    ['Southern Comfort Furniture', 'southern-comfort', 5, 'Atlanta', 'GA', true],
    ['Summit Outdoor Co', 'summit-outdoor', 6, 'Denver', 'CO', true],
    ['Crescent City Tours', 'crescent-tours', 7, 'New Orleans', 'LA', false],
    ['Cascade Telecom', 'cascade-telecom', 8, 'Seattle', 'WA', true],
    ['Heartland Mortgage', 'heartland-mortgage', 9, 'Kansas City', 'MO', true],
    ['Palm Grove Resorts', 'palm-grove', 10, 'Orlando', 'FL', true],
    ['Allegheny Health Plans', 'allegheny-health', 11, 'Pittsburgh', 'PA', true],
    ['Scioto Home Loans', 'scioto-loans', 12, 'Columbus', 'OH', true],
    ['Cumberland Guitars', 'cumberland-guitars', 13, 'Nashville', 'TN', false],
    ['Presidential Pest Control', 'presidential-pest', 14, 'Manchester', 'NH', true],
    ['Turquoise Trail Jewelers', 'turquoise-trail', 15, 'Albuquerque', 'NM', true],
    ['Longhorn Fitness Club', 'longhorn-fitness', 0, 'Austin', 'TX', true],
    ['Desert Sky Solar', 'desert-sky-solar', 1, 'Phoenix', 'AZ', true],
    ['Bridgeport Movers', 'bridgeport-movers', 2, 'Chicago', 'IL', true],
    ['Surf City Realty', 'surf-city', 3, 'San Diego', 'CA', true],
];

/** Builds a client information record. */
function buildClientInformation(
    index: number,
    ownerId: string,
    clientTypeCode: string,
    fields: Pick<
        ApiClientInformation,
        'businessName' | 'alias' | 'address' | 'city' | 'state' | 'region' | 'zip'
    >,
    ageDays: number,
    contactPerson: string,
): ApiClientInformation {
    return {
        clientInformationId: mockUuid(clientTypeCode === 'advertiser' ? 11 : 2, index),
        clientTypeId: clientTypeByCode(clientTypeCode).clientTypeId,
        ...fields,
        dateActivated: daysAgo(ageDays),
        logoUrl: `https://picsum.photos/seed/${fields.alias}/200/200`,
        metadata: { contactPerson },
        ownerId,
        createdAt: daysAgo(ageDays),
        updatedAt: daysAgo(Math.max(1, Math.floor(ageDays / 3))),
        createdBy: SYSTEM_USER_ID,
        updatedBy: SYSTEM_USER_ID,
    };
}

/** Builds a client/role association. */
function buildAssignment(
    userId: string,
    index: number,
    roleCode: string,
    clientInformation?: ApiClientInformation,
): DealerUserClientAssignment {
    const role = roleByCode(roleCode);
    const clientType = clientTypeByCode(role.clientTypeCode);
    return {
        userClientAssignmentId: mockUuid(3, index),
        userId,
        clientTypeId: clientType.clientTypeId,
        clientTypeName: clientType.clientTypeName,
        clientInformationId: clientInformation?.clientInformationId ?? ORG_CLIENT_INFORMATION_ID,
        organizationId: ORG_ID,
        roleId: role.roleId,
        roleName: role.roleName,
        createdBy: SYSTEM_USER_ID,
        updatedBy: SYSTEM_USER_ID,
        createdAt: daysAgo(400),
        updatedAt: daysAgo(30),
        clientInformation,
    };
}

/** Builds a user account. */
function buildUser(
    id: string,
    index: number,
    names: [string, string],
    roleCode: string,
    options: {
        ageDays: number;
        verified: boolean;
        statusId?: number;
        contact?: string;
        clientInformation?: ApiClientInformation;
        assignments: DealerUserClientAssignment[];
    },
): ApiUser {
    const [firstName, lastName] = names;
    const email =
        `${firstName}.${lastName}@${roleCode === 'dealer' ? 'dealer.example.com' : 'ntv360.example.com'}`.toLowerCase();
    return {
        userId: id,
        username: `${firstName}.${lastName}`.toLowerCase(),
        emailAddress: email,
        firstName,
        lastName,
        contactNumber:
            options.contact ??
            `555${String(100 + index).padStart(3, '0')}${String(1000 + index * 37).slice(0, 4)}`,
        profilePicture: `https://i.pravatar.cc/200?u=${id}`,
        auth0UserId: `auth0|${id.replace(/-/g, '').slice(0, 24)}`,
        statusId: options.statusId ?? 1,
        lastLoginAt: daysAgo(index % 9),
        disabled: false,
        metadata: { roleName: roleByCode(roleCode).roleName },
        createdAt: daysAgo(options.ageDays),
        updatedAt: daysAgo(Math.max(1, Math.floor(options.ageDays / 4))),
        createdBy: id === STAFF_IDS[0] ? 'System' : STAFF_IDS[0],
        updatedBy: SYSTEM_USER_ID,
        organizationIdSignin: ORG_ID,
        userClientAssignments: options.assignments,
        clientInformation: options.clientInformation,
        userSettings: {
            userId: id,
            allowEmail: index % 3 !== 0,
            allowTargetReleasePermission: roleCode !== 'dealer',
        },
        lastPasswordReset: options.verified ? daysAgo(60 + index) : undefined,
        emailVerified: options.verified ? true : null,
    };
}

/** Dealer user ids. */
export const MOCK_DEALER_IDS: string[] = DEALER_SEEDS.map((_, index) => mockUuid(1, index + 1));

/** Host location ids. */
export const MOCK_HOST_IDS: string[] = HOST_SEEDS.map((_, index) => mockUuid(4, index + 1));

/** Dealer client information records, in seed order. */
const DEALER_CLIENT_INFORMATION: ApiClientInformation[] = DEALER_SEEDS.map((seed, index) =>
    buildClientInformation(
        index + 1,
        MOCK_DEALER_IDS[index],
        'dealer',
        {
            businessName: seed.business,
            alias: seed.alias,
            address: seed.address,
            city: seed.city,
            state: seed.state,
            region: seed.region,
            zip: seed.zip,
        },
        seed.ageDays,
        `${seed.first} ${seed.last}`,
    ),
);

/** Staff user ids. */
const STAFF_IDS: string[] = [1, 2, 3, 4].map((index) => mockUuid(7, 10 + index));

/** Id of the mock Super Admin (Alex Morgan), used as the creator of seeded media records. */
export const MOCK_SUPER_ADMIN_ID: string = STAFF_IDS[0];

/** Dealer indexes managed by each dealer admin. */
const DEALER_ADMIN_SCOPE: number[][] = [
    [0, 3, 5],
    [1, 2, 8, 9],
];

/** Seeded user accounts. */
const SEED_USERS: ApiUser[] = [
    buildUser(STAFF_IDS[0], 1, ['Alex', 'Morgan'], 'super_admin', {
        ageDays: 1100,
        verified: true,
        assignments: [buildAssignment(STAFF_IDS[0], 1, 'super_admin')],
    }),
    ...DEALER_ADMIN_SCOPE.map((scope, adminIndex) =>
        buildUser(
            STAFF_IDS[2 + adminIndex],
            3 + adminIndex,
            adminIndex === 0 ? ['Daniel', 'Brooks'] : ['Sofia', 'Alvarez'],
            'dealer_admin',
            {
                ageDays: 500 - adminIndex * 90,
                verified: true,
                assignments: scope.map((dealerIndex, order) =>
                    buildAssignment(
                        STAFF_IDS[2 + adminIndex],
                        20 + adminIndex * 10 + order,
                        'dealer_admin',
                        DEALER_CLIENT_INFORMATION[dealerIndex],
                    ),
                ),
            },
        ),
    ),
    ...DEALER_SEEDS.map((seed, index) =>
        buildUser(MOCK_DEALER_IDS[index], 10 + index, [seed.first, seed.last], 'dealer', {
            ageDays: seed.ageDays,
            verified: index % 5 !== 4,
            statusId: seed.active ? 1 : 2,
            clientInformation: DEALER_CLIENT_INFORMATION[index],
            assignments: [
                buildAssignment(
                    MOCK_DEALER_IDS[index],
                    100 + index,
                    'dealer',
                    DEALER_CLIENT_INFORMATION[index],
                ),
            ],
        }),
    ),
];

/** Devices each user is signed in on, keyed by user id. */
const sessionsByUser = new Map<string, ApiUserSessions>();

/** Reads a user's sessions, seeding a deterministic count the first time. */
function sessionsFor(userId: string): ApiUserSessions {
    const existing = sessionsByUser.get(userId);
    if (existing) return existing;
    const seed = [...userId].reduce((sum, char) => sum + char.charCodeAt(0), 0);
    const created: ApiUserSessions = {
        userId,
        deviceCount: (seed % 3) + 1,
        lastLocation: ['Denver, USA', 'Austin, USA', 'Atlanta, USA'][seed % 3],
    };
    sessionsByUser.set(userId, created);
    return created;
}

/** Activity templates cycled for every user. */
const ACTIVITY_TEMPLATES: Pick<ApiUserActivity, 'action' | 'module' | 'details'>[] = [
    { action: 'Signed in', module: 'Account', details: 'Signed in from a new browser' },
    { action: 'Updated', module: 'Playlists', details: 'Edited a playlist schedule' },
    { action: 'Created', module: 'Hosts', details: 'Added a host location' },
    { action: 'Uploaded', module: 'Media Library', details: 'Uploaded a new media file' },
    { action: 'Updated', module: 'Account', details: 'Changed the contact number' },
    { action: 'Deleted', module: 'Licenses', details: 'Removed an unused license' },
];

/** Builds a user's activity log, newest first. */
function activitiesFor(userId: string): ApiUserActivity[] {
    return ACTIVITY_TEMPLATES.map((template, index) => ({
        ...template,
        activityId: `${userId}-activity-${index + 1}`,
        userId,
        createdAt: daysAgo(index * 2 + 1),
    }));
}

/** Users store. */
const usersStore: MockStore<ApiUser> = createStore<ApiUser>(SEED_USERS, 'userId');

/** Converts a user account into the `user` block of a dealer record. */
function toDealerUserInfo(user: ApiUser): DealerUserInfo {
    return {
        userId: user.userId,
        username: user.username,
        emailAddress: user.emailAddress,
        firstName: user.firstName,
        lastName: user.lastName,
        contactNumber: user.contactNumber ?? null,
        profilePicture: user.profilePicture ?? null,
        auth0UserId: user.auth0UserId,
        statusId: user.statusId,
        lastLoginAt: user.lastLoginAt ?? null,
        metadata: user.metadata ?? null,
        createdAt: user.createdAt ?? daysAgo(0),
        updatedAt: user.updatedAt ?? daysAgo(0),
        createdBy: user.createdBy ?? SYSTEM_USER_ID,
        updatedBy: user.updatedBy ?? SYSTEM_USER_ID,
        deletedAt: null,
        deletedBy: '',
        organizationIdSignin: user.organizationIdSignin,
        emailVerified: user.emailVerified,
        lastPasswordReset: user.lastPasswordReset ?? null,
        userClientAssignments: user.userClientAssignments as
            DealerUserClientAssignment[] | undefined,
        clientInformation: user.clientInformation,
        userSettings: user.userSettings,
    };
}

/** Builds a dealer record around a user and its client information. */
function buildDealerRecord(
    user: ApiUser,
    clientInformation: ApiClientInformation,
    seed: Pick<DealerSeed, 'ageDays' | 'active' | 'risk' | 'unassigned'>,
): ApiDealerInformation {
    return {
        userId: user.userId,
        user: toDealerUserInfo(user),
        clientInformation,
        status: seed.active ? ACTIVE_STATUS : INACTIVE_STATUS,
        userClientAssignmentId: user.userClientAssignments?.[0]?.userClientAssignmentId ?? makeId(),
        licenses: {
            total: seed.unassigned,
            unassigned: seed.unassigned,
            online: 0,
            offline: 0,
            active: 0,
            inactive: seed.unassigned,
            lan: 0,
            wifi: 0,
        },
        hosts: { total: 0, schedule: 0, active: 0, inactive: 0 },
        advertisers: { total: 0, active: 0, inactive: 0 },
        age: seed.ageDays,
        riskStatus: seed.risk,
    };
}

/** Dealers store; license, host and advertiser counts are recomputed on read. */
const dealersStore: MockStore<ApiDealerInformation> = createStore<ApiDealerInformation>(
    DEALER_SEEDS.map((seed, index) =>
        buildDealerRecord(SEED_USERS[3 + index], DEALER_CLIENT_INFORMATION[index], seed),
    ),
    'userId',
);

/** Business hours shared by seeded hosts. */
const BUSINESS_HOURS: MetadataRecord = {
    mon: { open: '08:00', close: '18:00' },
    tue: { open: '08:00', close: '18:00' },
    wed: { open: '08:00', close: '18:00' },
    thu: { open: '08:00', close: '20:00' },
    fri: { open: '08:00', close: '20:00' },
    sat: { open: '09:00', close: '17:00' },
    sun: { open: '10:00', close: '15:00' },
};

/** Timezone names by id. */
const TIMEZONES: Record<number, string> = {
    1: 'America/New_York',
    2: 'America/Chicago',
    3: 'America/Denver',
    4: 'America/Los_Angeles',
};

/** Seeded host locations. */
const SEED_HOSTS: ApiHostLocation[] = HOST_SEEDS.map(
    ([name, category, dealerIndex, address, city, licenses, statusId], index) => {
        const dealer = DEALER_SEEDS[dealerIndex];
        return {
            hostLocationId: MOCK_HOST_IDS[index],
            sourceType: index % 4 === 0 ? 'manual' : 'google_places',
            googlePlaceId: index % 4 === 0 ? null : `ChIJmock${String(index).padStart(4, '0')}`,
            ownerId: MOCK_DEALER_IDS[dealerIndex],
            tags: index % 3 === 0 ? ['priority'] : [],
            hostLocationName: name,
            category,
            contactPerson: `${dealer.first} ${dealer.last}`,
            contactNumber: `+1 (555) 0${String(index).padStart(2, '0')}-${String(2000 + index * 11).slice(0, 4)}`,
            emailAddress: `manager${index + 1}@${name.toLowerCase().replace(/[^a-z]/g, '')}.example.com`,
            addressLine1: address,
            addressLine2: null,
            city,
            state: dealer.state,
            region: dealer.region,
            zip: dealer.zip,
            country: 'United States',
            latitude: (dealer.lat + (index % 5) * 0.012).toFixed(6),
            longitude: (dealer.lng - (index % 3) * 0.015).toFixed(6),
            boundaryId: mockUuid(13, dealerIndex + 1),
            timezoneId: dealer.tz,
            notes: null,
            installDate: daysAgo(30 + index * 9),
            statusId,
            logo: `https://picsum.photos/seed/host${index + 1}/200/200`,
            businessHours: BUSINESS_HOURS,
            metadata: null,
            createdBy: MOCK_DEALER_IDS[dealerIndex],
            createdAt: daysAgo(20 + index * 11),
            updatedBy: MOCK_DEALER_IDS[dealerIndex],
            updatedAt: daysAgo(index % 14),
            deletedAt: null,
            deletedBy: '',
            totalLicenses: licenses,
            dealerName: dealer.alias,
            timezoneName: TIMEZONES[dealer.tz],
        };
    },
);

/** Hosts store. */
const hostsStore: MockStore<ApiHostLocation> = createStore<ApiHostLocation>(
    SEED_HOSTS,
    'hostLocationId',
);

/** Host-dealer ownership store. */
const ownershipStore: MockStore<ApiDealerHost> = createStore<ApiDealerHost>(
    SEED_HOSTS.map((host, index) => ({
        hostDealerOwnershipId: mockUuid(6, index + 1),
        dealerOwnerId: host.ownerId,
        hostLocationId: host.hostLocationId,
        hostOwnerId: host.ownerId,
        createdAt: host.createdAt,
        updatedAt: host.createdAt,
        createdBy: SYSTEM_USER_ID,
        updatedBy: SYSTEM_USER_ID,
    })),
    'hostDealerOwnershipId',
);

/**
 * Looks up a dealer by id.
 *
 * @param dealerId - Dealer id.
 * @returns The dealer reference; an unknown id keeps the id with a generic name.
 */
function dealerRef(dealerId: string): ApiAdvertiserDealer {
    const seed = DEALER_SEEDS[MOCK_DEALER_IDS.indexOf(dealerId)];
    return {
        dealerId,
        businessName: seed?.business ?? 'Assigned dealer',
        region: seed?.region ?? '',
    };
}

/** Seeded advertisers. */
const SEED_ADVERTISERS: ApiAdvertiser[] = ADVERTISER_SEEDS.map(
    ([business, alias, dealerIndex, city, state, active], index) => {
        const dealer = DEALER_SEEDS[dealerIndex];
        return {
            advertiserId: mockUuid(5, index + 1),
            clientInformationId: mockUuid(11, index + 1),
            businessName: business,
            ownerId: MOCK_DEALER_IDS[dealerIndex],
            alias,
            region: dealer.region,
            state,
            city,
            address: index % 7 === 3 ? '' : `${100 + index * 17} Commerce Way`,
            zip: dealer.zip,
            logoUrl: `https://picsum.photos/seed/${alias}/200/200`,
            createdAt: daysAgo(RECENT_ADVERTISER_AGES[index] ?? 30 + index * 23),
            updatedAt: daysAgo(index % 20),
            dealer: dealerRef(MOCK_DEALER_IDS[dealerIndex]),
            ...advertiserExtras(
                index,
                business,
                active,
                SEED_HOSTS.filter((host) => host.ownerId === MOCK_DEALER_IDS[dealerIndex]).length,
            ),
        };
    },
);

/** Advertisers store. */
const advertisersStore: MockStore<ApiAdvertiser> = createStore<ApiAdvertiser>(
    SEED_ADVERTISERS,
    'advertiserId',
);

/** Whether each advertiser is active, by advertiser id. */
const advertiserActive: Map<string, boolean> = new Map(
    ADVERTISER_SEEDS.map(([, , , , , active], index) => [
        SEED_ADVERTISERS[index].advertiserId,
        active,
    ]),
);

/**
 * Looks up a seeded or created advertiser.
 *
 * @param id - Advertiser id.
 * @returns The advertiser, or undefined.
 */
export function findMockAdvertiser(id: string): ApiAdvertiser | undefined {
    return advertisersStore.get(id);
}

/**
 * Lists a dealer's advertisers, created ones included.
 *
 * @param dealerId - Owner id of the dealer.
 * @returns The dealer's advertisers.
 */
export function mockAdvertisersOfDealer(dealerId: string): ApiAdvertiser[] {
    return advertisersStore.all().filter((advertiser) => advertiser.ownerId === dealerId);
}

/**
 * Lists a dealer's host locations.
 *
 * @param dealerId - Owner id of the dealer.
 * @returns The dealer's hosts.
 */
export function mockHostsOfDealer(dealerId: string): ApiHostLocation[] {
    return hostsStore.all().filter((host) => host.ownerId === dealerId);
}

/** Advertiser placements under host locations. */
const advertiserLocationsStore: MockStore<ApiAdvertiserLocation> =
    createStore<ApiAdvertiserLocation>(
        SEED_ADVERTISERS.flatMap((advertiser, index) =>
            SEED_HOSTS.filter((host) => host.ownerId === advertiser.ownerId)
                .slice(0, 2)
                .map((host, order) => ({
                    advertiserLocationId: mockUuid(14, index * 4 + order + 1),
                    hostLocationId: host.hostLocationId,
                    ownerId: advertiser.ownerId,
                    advertiserLocationName: `${advertiser.businessName} @ ${host.hostLocationName}`,
                })),
        ),
        'advertiserLocationId',
    );

/** User-client-assignments store, derived from the seeded users. */
const assignmentsStore: MockStore<MockClientAssignment> = createStore<MockClientAssignment>(
    SEED_USERS.flatMap((user) =>
        (user.userClientAssignments ?? []).map((assignment) => ({
            ...assignment,
            ownerId: user.userId,
        })),
    ),
    'userClientAssignmentId',
);

/** Client types store. */
const clientTypesStore: MockStore<ApiClientType> = createStore<ApiClientType>(
    CLIENT_TYPES,
    'clientTypeId',
);

/** Builds the dealer view with counts derived from the host and advertiser stores. */
function dealerView(dealer: ApiDealerInformation): ApiDealerInformation {
    const ownerId = dealer.user.userId;
    const hosts = hostsStore.all().filter((host) => host.ownerId === ownerId);
    const assigned = hosts.reduce((sum, host) => sum + (host.totalLicenses ?? 0), 0);
    const online = Math.round(assigned * 0.7);
    const lan = Math.round(assigned * 0.4);
    const activeHosts = hosts.filter((host) => host.statusId === 1).length;
    const advertisers = advertisersStore
        .all()
        .filter((advertiser) => advertiser.ownerId === ownerId);
    const activeAdvertisers = advertisers.filter(
        (advertiser) => advertiserActive.get(advertiser.advertiserId) ?? true,
    ).length;
    return {
        ...dealer,
        licenses: {
            total: assigned + dealer.licenses.unassigned,
            unassigned: dealer.licenses.unassigned,
            online,
            offline: assigned - online,
            active: assigned,
            inactive: dealer.licenses.unassigned,
            lan,
            wifi: assigned - lan,
        },
        hosts: {
            total: hosts.length,
            schedule: Math.floor(hosts.length / 3),
            active: activeHosts,
            inactive: hosts.length - activeHosts,
        },
        advertisers: {
            total: advertisers.length,
            active: activeAdvertisers,
            inactive: advertisers.length - activeAdvertisers,
        },
    };
}

/** Finds a dealer by user id or client information id. */
function findDealer(id: string): ApiDealerInformation | undefined {
    return dealersStore
        .all()
        .find(
            (dealer) =>
                dealer.user.userId === id || dealer.clientInformation.clientInformationId === id,
        );
}

/** One dealer's account, as seen when an admin impersonates that dealer. */
export interface MockDealerAccount {
    /** Dealer's user id. */
    dealerId: string;
    /** Contact person's first name. */
    firstName: string;
    /** Contact person's last name. */
    lastName: string;
    /** Dealer business name. */
    businessName: string;
    /** Dealer alias. */
    alias: string;
    /** Hosts the dealer owns. */
    hosts: number;
    /** Hosts the dealer owned at the end of last month. */
    hostsLastMonth: number;
    /** Advertisers the dealer owns. */
    advertisers: number;
    /** Advertisers the dealer owned at the end of last month. */
    advertisersLastMonth: number;
    /** Assigned licenses that are online. */
    onlineLicenses: number;
    /** Assigned licenses that are offline. */
    offlineLicenses: number;
    /** Licenses not yet assigned. */
    pendingLicenses: number;
}

/**
 * Builds the account of one dealer for an impersonation session.
 *
 * @param dealerId - The dealer's user id.
 * @returns The account, or null when the id is not a seeded dealer.
 */
export function mockDealerAccount(dealerId: string): MockDealerAccount | null {
    const seed = DEALER_SEEDS[MOCK_DEALER_IDS.indexOf(dealerId)];
    const dealer = findDealer(dealerId);
    if (!seed || !dealer) {
        return null;
    }
    const view = dealerView(dealer);
    return {
        dealerId,
        firstName: seed.first,
        lastName: seed.last,
        businessName: seed.business,
        alias: seed.alias,
        hosts: view.hosts.total,
        hostsLastMonth: Math.max(0, view.hosts.total - 1),
        advertisers: view.advertisers.total,
        advertisersLastMonth: Math.max(0, view.advertisers.total - 1),
        onlineLicenses: view.licenses.online,
        offlineLicenses: view.licenses.offline,
        pendingLicenses: view.licenses.unassigned,
    };
}

/**
 * Lists the licenses placed under one host, taken from its dealer's license rows.
 *
 * @param req - The mock request, `:id` being the host location id.
 * @returns A page of the host's licenses.
 */
function queryHostLicenses(req: MockRequest): unknown {
    const host = hostsStore.get(String(req.params['id']));
    const dealer = host ? findDealer(host.ownerId) : undefined;
    if (!host || !dealer) return list([]);
    const licenses = buildDealerLicenses({
        owner: dealer.user,
        hosts: hostsStore.all().filter((item) => item.ownerId === dealer.user.userId),
        total: dealerView(dealer).licenses.total,
    }).filter((license) => license.hostLocationId === host.hostLocationId);
    const statuses = (req.query.getAll('licenseStatus') ?? [])
        .flatMap((value) => value.split(','))
        .map((value) => value.trim())
        .filter(Boolean);
    const state = (license: (typeof licenses)[number]): string =>
        String((license as unknown as { state?: string }).state ?? '');
    const matching = statuses.length
        ? licenses.filter((license) =>
              statuses.some((status) =>
                  status === 'inactive' ? state(license) !== 'online' : state(license) === status,
              ),
          )
        : licenses;
    return query(matching, req, ['alias', 'licenseKey']);
}

/**
 * Host advertisers handler: the advertisers placed at one host, searchable by name.
 *
 * @param req - The mock request, `:id` being the host location id.
 * @returns A page of the host's advertisers.
 */
function queryHostAdvertisers(req: MockRequest): unknown {
    const hostId = String(req.params['id']);
    const advertisers = advertisersStore.all();
    const rows: ApiHostAdvertiser[] = advertiserLocationsStore
        .all()
        .filter((location) => location.hostLocationId === hostId)
        .flatMap((location) => {
            const advertiser = advertisers.find((item) =>
                location.advertiserLocationName.startsWith(`${item.businessName} @ `),
            );
            return advertiser
                ? [
                      {
                          advertiserId: advertiser.advertiserId,
                          businessName: advertiser.businessName,
                          category: advertiser.category ?? null,
                          city: advertiser.city ?? null,
                          state: advertiser.state ?? null,
                          isActive: advertiserActive.get(advertiser.advertiserId) ?? true,
                          contentCount: advertiser.contentCount ?? 0,
                          createdAt: advertiser.createdAt ?? new Date().toISOString(),
                      },
                  ]
                : [];
        });
    return query(rows, req, ['businessName']);
}

/** Dealer licenses handler: the dealer's players, searchable by alias, key and host. */
function queryDealerLicenses(req: MockRequest): unknown {
    const dealer = findDealer(String(req.params['id']));
    if (!dealer) return list([]);
    const licenses = buildDealerLicenses({
        owner: dealer.user,
        hosts: hostsStore.all().filter((host) => host.ownerId === dealer.user.userId),
        total: dealerView(dealer).licenses.total,
    });
    return query(licenses, req, [
        'alias',
        'licenseKey',
        'hostLocation.hostLocationName',
        'deviceInfo.macAddress',
    ]);
}

/** Dealer user ids with a pending change-password cooldown, mapped to the expiry time in ms. */
const passwordCooldowns: Map<string, number> = new Map();

/** Weekly stat bucket for a set of timestamps. */
function weeklyBucket(dates: string[]): HostStatsBucket {
    const now = Date.now();
    const inWeek = (date: string, from: number, to: number): boolean => {
        const age = (now - new Date(date).getTime()) / 86_400_000;
        return age >= from && age < to;
    };
    return {
        thisWeek: dates.filter((date) => inWeek(date, 0, 7)).length + 1,
        lastWeek: dates.filter((date) => inWeek(date, 7, 14)).length + 2,
        twoWeeksAgo: dates.filter((date) => inWeek(date, 14, 21)).length + 1,
        overall: dates.length,
    };
}

/** Builds the users stat bucket for a set of users. */
function userBucket(users: ApiUser[]): ApiUsersStats['all'] {
    const dates = users.map((user) => user.createdAt ?? daysAgo(0));
    return weeklyBucket(dates);
}

/** Returns the role code of a user. */
function userRoleName(user: ApiUser): string {
    return user.userClientAssignments?.[0]?.roleName ?? '';
}

/** Dealers assigned to each Dealer Admin, keyed by user id, with the date each was added. */
const assignedDealersByUser = new Map<string, { dealerId: string; dateAdded: string }[]>();

/** Reads a Dealer Admin's assignments, seeded from `DEALER_ADMIN_SCOPE` the first time. */
function assignmentsFor(userId: string): { dealerId: string; dateAdded: string }[] {
    const existing = assignedDealersByUser.get(userId);
    if (existing) return existing;
    const scope = DEALER_ADMIN_SCOPE[STAFF_IDS.indexOf(userId) - 2] ?? [];
    const created = scope.map((dealerIndex, order) => ({
        dealerId: MOCK_DEALER_IDS[dealerIndex],
        dateAdded: daysAgo(order * 37 + 12),
    }));
    assignedDealersByUser.set(userId, created);
    return created;
}

/** Builds the assigned dealer rows of a Dealer Admin, newest first. */
function assignedDealersFor(userId: string): ApiUserAssignedDealer[] {
    return assignmentsFor(userId)
        .map(({ dealerId, dateAdded }): ApiUserAssignedDealer | null => {
            const dealer = dealersStore.get(dealerId);
            if (!dealer) return null;
            const view = dealerView(dealer);
            return {
                dealerId,
                businessName: view.clientInformation.businessName,
                alias: view.clientInformation.alias,
                hostCount: view.hosts?.total ?? 0,
                licenseCount: view.licenses?.total ?? 0,
                dateAdded,
            };
        })
        .filter((row): row is ApiUserAssignedDealer => row !== null)
        .sort((a, b) => b.dateAdded.localeCompare(a.dateAdded));
}

/** Runs the users list query, resolving the client type filter against the assignments. */
function queryUsers(req: MockRequest): ReturnType<typeof query<ApiUser>> {
    const filters = (req.filters ?? {}) as Record<string, unknown>;
    const typeFilter = filters['userClientAssignments.clientTypeId'] as
        { _in?: unknown[] } | undefined;
    const emailFilter = filters['userSettings.allowEmail'] as { _eq?: boolean } | undefined;
    const rest = Object.fromEntries(
        Object.entries(filters).filter(
            ([key]) =>
                key !== 'userClientAssignments.clientTypeId' && key !== 'userSettings.allowEmail',
        ),
    );
    const ids = typeFilter?._in?.map(String);
    const byRole = ids
        ? usersStore
              .all()
              .filter((user) =>
                  user.userClientAssignments?.some((assignment) =>
                      ids.includes(assignment.clientTypeId),
                  ),
              )
        : usersStore.all();
    const users =
        emailFilter?._eq === undefined
            ? byRole
            : byRole.filter((user) => (user.userSettings?.allowEmail ?? false) === emailFilter._eq);
    return query(
        users,
        { ...req, filters: Object.keys(rest).length ? (rest as QueryFilter) : null },
        ['firstName', 'lastName', 'emailAddress', 'username'],
    );
}

/** Maps the camelCase create-user role to a role code. */
function roleCodeForClientType(clientType: CreateUserDTO['clientType']): string {
    const map: Record<string, string> = {
        superAdmin: 'super_admin',
        dealer: 'dealer',
        subDealer: 'sub_dealer',
        dealerAdmin: 'dealer_admin',
        techOfficer: 'admin',
        advertiser: 'advertiser',
        guest: 'admin',
    };
    const key = String(clientType).replace(/_([a-z])/g, (_, letter: string) =>
        letter.toUpperCase(),
    );
    return map[key] ?? 'admin';
}

/** Creates a user, plus a dealer record when the role is dealer. */
function createUserFromDto(dto: CreateUserDTO): ApiUser {
    const roleCode = roleCodeForClientType(dto.clientType);
    const userId = makeId();
    const ci: ApiClientInformation | undefined = dto.clientInformation
        ? {
              ...buildClientInformation(
                  usersStore.all().length + 100,
                  userId,
                  roleByCode(roleCode).clientTypeCode,
                  {
                      businessName: dto.clientInformation.businessName,
                      alias:
                          dto.clientInformation.alias ??
                          dto.clientInformation.businessName.toLowerCase().replace(/\W+/g, '-'),
                      address: dto.clientInformation.address ?? '',
                      city: dto.clientInformation.city ?? '',
                      state: dto.clientInformation.state ?? '',
                      region: dto.clientInformation.region ?? '',
                      zip: dto.clientInformation.zip ?? '',
                  },
                  0,
                  `${dto.userDetails.firstName} ${dto.userDetails.lastName}`,
              ),
              clientInformationId: makeId(),
          }
        : undefined;
    const user: ApiUser = {
        ...buildUser(
            userId,
            usersStore.all().length + 1,
            [dto.userDetails.firstName, dto.userDetails.lastName],
            roleCode,
            {
                ageDays: 0,
                verified: false,
                statusId: dto.userDetails.statusId,
                contact: dto.userDetails.contactNumber,
                clientInformation: ci,
                assignments: [
                    {
                        ...buildAssignment(userId, usersStore.all().length + 500, roleCode, ci),
                        userClientAssignmentId: makeId(),
                    },
                ],
            },
        ),
        username: dto.userDetails.username ?? dto.userDetails.emailAddress,
        emailAddress: dto.userDetails.emailAddress,
    };
    const created = usersStore.create(user);
    created.userClientAssignments?.forEach((assignment) =>
        assignmentsStore.create({ ...assignment, ownerId: userId }),
    );
    if (dto.assignedDealers?.length) {
        const now = new Date().toISOString();
        assignedDealersByUser.set(
            userId,
            dto.assignedDealers.map((dealerId) => ({ dealerId, dateAdded: now })),
        );
    }
    if (roleCode === 'dealer' && ci) {
        dealersStore.create(
            buildDealerRecord(created, ci, {
                ageDays: 0,
                active: dto.userDetails.statusId === 1,
                risk: 'onTrack',
                unassigned: 0,
            }),
        );
    }
    return created;
}

/** Applies a dealer patch to the dealer and the matching user account. */
function patchDealer(
    dealer: ApiDealerInformation,
    body: DealerPatchBody,
): ApiDealerInformation | undefined {
    const userId = dealer.user.userId;
    const userFields = pickDefined(body.user, [
        'username',
        'emailAddress',
        'firstName',
        'lastName',
        'contactNumber',
        'profilePicture',
        'auth0UserId',
        'statusId',
        'organizationIdSignin',
    ]);
    const ciFields = pickDefined(body.clientInformation, [
        'clientTypeId',
        'businessName',
        'ownerId',
        'region',
        'state',
        'city',
        'address',
        'zip',
        'alias',
        'dateActivated',
        'logoUrl',
        'updatedBy',
    ]);
    const nextCi: ApiClientInformation = {
        ...dealer.clientInformation,
        ...ciFields,
        metadata: {
            ...(dealer.clientInformation.metadata ?? {}),
            ...parseMetadata(body.clientInformation?.metadata),
        },
        updatedAt: new Date().toISOString(),
    };
    const nextUser: DealerUserInfo = {
        ...dealer.user,
        ...userFields,
        metadata: { ...(dealer.user.metadata ?? {}), ...parseMetadata(body.user?.metadata) },
        clientInformation: nextCi,
        updatedAt: new Date().toISOString(),
    };
    if (typeof body.status === 'boolean') nextUser.statusId = body.status ? 1 : 2;
    usersStore.update(userId, {
        ...userFields,
        metadata: nextUser.metadata ?? undefined,
        clientInformation: nextCi,
        statusId: nextUser.statusId,
    } as Partial<ApiUser>);
    return dealersStore.update(userId, {
        user: nextUser,
        clientInformation: nextCi,
        status: nextUser.statusId === 1 ? ACTIVE_STATUS : INACTIVE_STATUS,
    });
}

/** Removes a dealer together with its user account and assignments. */
function removeDealer(userId: string): void {
    dealersStore.remove(userId);
    usersStore.remove(userId);
    assignmentsStore
        .all()
        .filter((assignment) => assignment.ownerId === userId)
        .forEach((assignment) =>
            assignmentsStore.remove(String(assignment.userClientAssignmentId)),
        );
}

/** Month count reported by the dashboard-style stat endpoints. */
function currentMonth(): number {
    return new Date().getMonth() + 1;
}

/** Builds monthly entries with a per-week breakdown. */
function monthlySeries<TCounts extends object>(
    build: (month: number, week: number) => TCounts,
): (TCounts & { month: number; week: Record<string, TCounts> })[] {
    return Array.from({ length: currentMonth() }, (_, index) => {
        const month = index + 1;
        const weeks: Record<string, TCounts> = {};
        [1, 2, 3, 4].forEach((week) => {
            weeks[String(week)] = build(month, week);
        });
        return { ...build(month, 0), month, week: weeks };
    });
}

/** Monthly dealer counts per setup-progress state, January first. */
const SETUP_MONTHLY: Record<keyof ApiDealerSetupProgressStat['week'][string], number[]> = {
    onboarding: [12, 7, 1, 3, 2, 7, 4, 7, 13, 6, 7, 5],
    new: [4, 3, 2, 5, 3, 4, 6, 3, 5, 4, 6, 1],
    active: [42, 28, 31, 38, 44, 38, 49, 51, 61, 75, 96, 91],
    inactive: [2, 3, 1, 2, 4, 2, 3, 1, 2, 3, 2, 4],
};

/** Monthly license counts per risk band, January first. */
const RISK_MONTHLY: Record<keyof ApiDealerRiskStat['week'][string], number[]> = {
    onTrack: [16, 23, 33, 41, 42, 39, 47, 41, 30, 8, 42, 23],
    atRisk: [24, 26, 44, 11, 7, 9, 19, 39, 47, 40, 2, 7],
    highRisk: [55, 49, 37, 26, 22, 10, 6, 1, 1, 2, 1, 11],
};

/**
 * Reads a month's value from a monthly table, or a week's share of it.
 *
 * @param table - Twelve monthly values, January first.
 * @param month - 1-based month.
 * @param week - 1-based week of the month, or 0 for the whole month.
 * @returns The month's value, or the week's share with the remainder on week 4.
 */
function monthlyValue(table: number[], month: number, week: number): number {
    const total = table[month - 1] ?? 0;
    if (week === 0) return total;
    const base = Math.floor(total / 4);
    return week === 4 ? total - base * 3 : base;
}

/** Setup progress counts for a month, or for a week of it when `week` is above zero. */
function setupCounts(month: number, week: number): ApiDealerSetupProgressStat['week'][string] {
    return {
        onboarding: monthlyValue(SETUP_MONTHLY.onboarding, month, week),
        new: monthlyValue(SETUP_MONTHLY.new, month, week),
        active: monthlyValue(SETUP_MONTHLY.active, month, week),
        inactive: monthlyValue(SETUP_MONTHLY.inactive, month, week),
    };
}

/** License risk counts for a month, or for a week of it when `week` is above zero. */
function riskCounts(month: number, week: number): ApiDealerRiskStat['week'][string] {
    return {
        onTrack: monthlyValue(RISK_MONTHLY.onTrack, month, week),
        atRisk: monthlyValue(RISK_MONTHLY.atRisk, month, week),
        highRisk: monthlyValue(RISK_MONTHLY.highRisk, month, week),
    };
}

/** Builds the dealer stat cards. */
function dealerStats(): ApiDealerStats {
    const dealers = dealersStore.all();
    const bucket = (items: ApiDealerInformation[]): ApiDealerStats['totalDealers'] =>
        weeklyBucket(items.map((dealer) => dealer.user.createdAt));
    return {
        totalDealers: bucket(dealers),
        activeDealers: bucket(dealers.filter((dealer) => dealer.status.statusId === 1)),
        inactiveDealers: bucket(dealers.filter((dealer) => dealer.status.statusId !== 1)),
    };
}

/** Hosts list handler with the preset, dealer and search params applied. */
function queryHosts(req: MockRequest): ReturnType<typeof query<ApiHostLocation>> {
    let hosts = hostsStore.all();
    const dealerIds = [
        req.query.get('dealerId'),
        ...(req.query.get('dealerIds')?.split(',') ?? []),
    ].filter((id): id is string => !!id);
    if (dealerIds.length) hosts = hosts.filter((host) => dealerIds.includes(host.ownerId));
    const licensePreset = req.query.get('totalLicenses');
    if (licensePreset) {
        hosts = hosts.filter((host) => {
            const total = host.totalLicenses ?? 0;
            if (licensePreset === 'licenses_0_5') return total <= 5;
            if (licensePreset === 'licenses_6_10') return total >= 6 && total <= 10;
            return total >= 11;
        });
    }
    const agePreset = req.query.get('monthAsHost');
    if (agePreset) {
        hosts = hosts.filter((host) => {
            const months = (Date.now() - new Date(host.createdAt).getTime()) / (30 * 86_400_000);
            if (agePreset === 'months_0_3') return months < 4;
            if (agePreset === 'months_4_9') return months >= 4 && months < 10;
            return months >= 10;
        });
    }
    return query(hosts, req, [
        'hostLocationName',
        'city',
        'addressLine1',
        'category',
        'dealerName',
    ]);
}

/** Builds the monthly host analytics. */
function hostAnalytics(year: number, month: number | null): ApiHostAnalytics {
    const total = hostsStore.all().length;
    const dataPoints: ApiHostAnalyticsPoint[] = Array.from(
        { length: 12 },
        (_, index): ApiHostAnalyticsPoint => {
            const m = index + 1;
            const totalHost = Math.round((total * m) / 12);
            const newHost = Math.max(0, totalHost - Math.round((total * (m - 1)) / 12));
            const point: ApiHostAnalyticsPoint = { month: m, totalHost, newHost };
            if (month === m) {
                point.week = Object.fromEntries(
                    [1, 2, 3, 4, 5].map((week) => [
                        String(week),
                        {
                            totalHost: totalHost - Math.max(0, newHost - week),
                            newHost: week <= newHost ? 1 : 0,
                        },
                    ]),
                );
            }
            return point;
        },
    );
    return { dataPoints: year > new Date().getFullYear() ? [] : dataPoints };
}

/** Builds one host's license stat cards. */
function hostLicenseStats(host: ApiHostLocation): ApiHostLicenseStats {
    const licenses = host.totalLicenses ?? 0;
    const online = Math.ceil(licenses * 0.7);
    return {
        statusCount: { online, offline: licenses - online },
        usageTrend: {
            thisWeek: online * 6,
            lastWeek: online * 5,
            twoWeeksAgo: online * 5,
            overall: online * 20,
        },
        newlyActivated: { thisWeek: 1, lastWeek: 0, twoWeeksAgo: 1, overall: licenses },
    };
}

/** Builds a host record from the create-host payload. */
function hostFromDto(dto: CreateHostDto): ApiHostLocation {
    const details = dto.host;
    const dealerIndex = Math.max(0, MOCK_DEALER_IDS.indexOf(details.ownerId));
    const now = new Date().toISOString();
    const host: ApiHostLocation = {
        hostLocationId: makeId(),
        sourceType: details.googlePlaceId ? 'google_places' : 'manual',
        googlePlaceId: details.googlePlaceId ?? null,
        ownerId: details.ownerId,
        tags: [],
        hostLocationName: details.businessName,
        category: details.category,
        contactPerson: details.contactPerson || null,
        contactNumber: details.contactNumber,
        emailAddress: null,
        addressLine1: details.address,
        addressLine2: null,
        city: details.city,
        state: details.state,
        region: details.region,
        zip: details.postalCode,
        country: 'United States',
        latitude: details.latitude,
        longitude: details.longitude,
        boundaryId: mockUuid(13, dealerIndex + 1),
        timezoneId: DEALER_SEEDS[dealerIndex]?.tz ?? 1,
        notes: null,
        installDate: dto.licenses[0]?.installDate ?? null,
        statusId: 1,
        logo: details.logo || null,
        businessHours: parseMetadata(details.businessHours),
        metadata: null,
        createdBy: details.ownerId,
        createdAt: now,
        updatedBy: details.ownerId,
        updatedAt: now,
        deletedAt: null,
        deletedBy: '',
        totalLicenses: dto.licenses.length,
        dealerName: DEALER_SEEDS[dealerIndex]?.alias,
        timezoneName: TIMEZONES[DEALER_SEEDS[dealerIndex]?.tz ?? 1],
    };
    const created = hostsStore.create(host);
    ownershipStore.create({
        dealerOwnerId: created.ownerId,
        hostLocationId: created.hostLocationId,
        hostOwnerId: created.ownerId,
        createdAt: now,
        updatedAt: now,
        createdBy: created.ownerId,
        updatedBy: created.ownerId,
    });
    return created;
}

/** Applies a host patch, reassigning ownership when the owner changes. */
function patchHost(id: string, dto: UpdateHostDto): ApiHostLocation | undefined {
    const current = hostsStore.get(id);
    if (!current) return undefined;
    const fields: Partial<ApiHostLocation> = {
        ...(pickDefined(dto, [
            'logo',
            'ownerId',
            'hostLocationName',
            'category',
            'contactPerson',
            'contactNumber',
            'addressLine1',
            'city',
            'state',
            'region',
            'zip',
            'timezoneId',
            'statusId',
        ]) as Partial<ApiHostLocation>),
        ...(dto.latitude !== undefined && { latitude: String(dto.latitude) }),
        ...(dto.longitude !== undefined && { longitude: String(dto.longitude) }),
        ...(dto.businessHours !== undefined && { businessHours: parseMetadata(dto.businessHours) }),
        updatedAt: new Date().toISOString(),
    };
    if (dto.ownerId && dto.ownerId !== current.ownerId) {
        const dealerIndex = MOCK_DEALER_IDS.indexOf(dto.ownerId);
        fields.dealerName = DEALER_SEEDS[dealerIndex]?.alias;
        ownershipStore
            .all()
            .filter((ownership) => ownership.hostLocationId === id)
            .forEach((ownership) =>
                ownershipStore.update(ownership.hostDealerOwnershipId, {
                    dealerOwnerId: dto.ownerId,
                    hostOwnerId: dto.ownerId,
                }),
            );
    }
    return hostsStore.update(id, fields);
}

/** Builds an advertiser detail response. */
function advertiserDetail(advertiser: ApiAdvertiser): ApiAdvertiserDetail {
    return {
        clientInformation: {
            clientInformationId: advertiser.clientInformationId,
            clientTypeId: clientTypeByCode('advertiser').clientTypeId,
            businessName: advertiser.businessName,
            region: advertiser.region,
            state: advertiser.state,
            city: advertiser.city,
            address: advertiser.address,
            zip: advertiser.zip,
            alias: advertiser.alias,
            dateActivated: advertiser.createdAt,
            logoUrl: advertiser.logoUrl,
            ownerId: advertiser.ownerId,
            createdAt: advertiser.createdAt,
            updatedAt: advertiser.updatedAt,
            createdBy: SYSTEM_USER_ID,
            updatedBy: SYSTEM_USER_ID,
        },
        isActive: advertiserActive.get(advertiser.advertiserId) ?? true,
    };
}

/** Advertisers list handler: placements under a host when filtered by host, otherwise dealer advertisers. */
function queryAdvertisers(req: MockRequest): unknown {
    const filters = (req.filters ?? {}) as Record<string, unknown>;
    if (filters['hostLocationId']) {
        return query(advertiserLocationsStore.all(), req, ['advertiserLocationName']);
    }
    const dealerId = req.query.get('dealerId');
    const advertisers = dealerId
        ? advertisersStore.all().filter((advertiser) => advertiser.ownerId === dealerId)
        : advertisersStore.all();
    return query(advertisers.map(withMonthlyPlays), req, ['businessName', 'alias']);
}

/** Day keys of `businessHours`, Sunday first like `Date.getDay()`. */
const WEEKDAY_KEYS: readonly string[] = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'];

/**
 * Counts the seconds a Host is open on a date, from its business hours.
 *
 * @param host - Host to read.
 * @param date - Day to check.
 * @returns Open seconds; 0 when closed or without hours.
 */
function hostOpenSeconds(host: ApiHostLocation, date: Date): number {
    const hours = host.businessHours?.[WEEKDAY_KEYS[date.getDay()]] as unknown as
        { open?: string; close?: string } | undefined;
    if (!hours?.open || !hours.close) return 0;
    const seconds = (time: string): number => {
        const [hour, minute] = time.split(':').map(Number);
        return hour * 3600 + minute * 60;
    };
    return Math.max(0, seconds(hours.close) - seconds(hours.open));
}

/**
 * Works out the plays one advertiser should get on a date: open seconds ÷ loop seconds, per screen.
 *
 * @param hosts - Hosts the advertiser's ads play at.
 * @param date - Day to count.
 * @returns Expected plays that day.
 */
function expectedPlays(hosts: ApiHostLocation[], date: Date): number {
    return hosts.reduce((sum, host) => {
        const loopSeconds = 120 + (MOCK_HOST_IDS.indexOf(host.hostLocationId) % 5) * 30;
        const screens = Math.max(1, Math.min(host.totalLicenses ?? 1, 4));
        return sum + Math.floor(hostOpenSeconds(host, date) / loopSeconds) * screens;
    }, 0);
}

/**
 * Builds the Show Analytics figures: expected vs actual plays per period, and category shares.
 *
 * @param year - Requested year.
 * @param month - Requested month, 0 to 11, or null for the whole year by month.
 * @param dealerId - Dealer to narrow to, or null for every advertiser.
 * @returns The analytics reply.
 */
function advertiserAnalytics(
    year: number,
    month: number | null,
    dealerId: string | null,
): ApiAdvertiserAnalytics {
    const today = new Date();
    const advertisers = advertisersStore
        .all()
        .filter((advertiser) => !dealerId || advertiser.ownerId === dealerId);
    const hosts = hostsStore.all();
    const placed = advertisers.map((advertiser, index) => {
        const ids = advertiserProfile(advertiser).locations.map(
            (location) => location.hostLocationId,
        );
        return {
            advertiser,
            hosts: hosts.filter((host) => ids.includes(host.hostLocationId)),
            delivery: 0.6 + ((index * 37) % 45) / 100,
            since: new Date(advertiser.createdAt ?? 0),
            threshold: 0,
            plays: 0,
        };
    });

    const first = new Date(year, month ?? 0, 1);
    const end = new Date(year, month === null ? 12 : month + 1, 1);
    const points: ApiPlaysThresholdPoint[] = [];
    for (let day = new Date(first); day < end && day <= today; day.setDate(day.getDate() + 1)) {
        const label =
            month === null
                ? day.toLocaleString('en-US', { month: 'short' })
                : `${day.toLocaleString('en-US', { weekday: 'short' })} ${String(day.getDate()).padStart(2, '0')}`;
        let point = points[points.length - 1];
        if (!point || point.label !== label) {
            point = { label, threshold: 0, plays: 0 };
            points.push(point);
        }
        placed.forEach((row, index) => {
            if (row.since > day) return;
            const expected = expectedPlays(row.hosts, day);
            const noise = 1 - ((day.getDate() * 7 + index * 3) % 9) / 100;
            const actual = Math.round(expected * Math.min(1, row.delivery * noise));
            row.threshold += expected;
            row.plays += actual;
            point.threshold += expected;
            point.plays += actual;
        });
    }

    const threshold = points.reduce((sum, point) => sum + point.threshold, 0);
    const plays = points.reduce((sum, point) => sum + point.plays, 0);
    const counts = new Map<string, number>();
    advertisers.forEach((advertiser) => {
        const name = advertiser.category ?? 'Other';
        counts.set(name, (counts.get(name) ?? 0) + 1);
    });
    const categories: ApiCategoryShare[] = [...counts.entries()]
        .map(([generalCategory, advertiserCount]) => ({
            generalCategory,
            advertiserCount,
            sharePercent: Math.round((advertiserCount / Math.max(1, advertisers.length)) * 100),
        }))
        .sort((a, b) => b.advertiserCount - a.advertiserCount)
        .slice(0, 10);

    return {
        points,
        summary: {
            advertiserCount: advertisers.length,
            threshold,
            plays,
            deliveryPercent: threshold ? Math.round((plays / threshold) * 100) : 0,
            underDeliveredCount: placed.filter(
                (row) => row.threshold > 0 && row.plays < row.threshold * 0.9,
            ).length,
        },
        categories,
    };
}

/** Adds the plays of this month so far, from the same figures the profile shows. */
function withMonthlyPlays(advertiser: ApiAdvertiser): ApiAdvertiser {
    const { locations } = advertiserProfile(advertiser);
    return {
        ...advertiser,
        monthlyPlays: locations.reduce((sum, location) => sum + location.plays, 0),
    };
}

/** Changes the dealer made this session, newest first, by advertiser id. */
const advertiserChanges: Map<string, ApiAdvertiserChange[]> = new Map();

/** When each advertiser's last proof report was sent, by advertiser id. */
const proofReports: Map<string, string> = new Map();

/** Time the mock takes to generate a proof report, so the loading toast can be seen. */
const PROOF_REPORT_LATENCY_MS: number = 3500;

/**
 * Picks the host locations one file plays at, so files differ from each other.
 *
 * @param locations - Scheduled locations of the advertiser, with their dealers.
 * @param order - Position of the file in the library.
 * @returns One to four locations, wrapping around the list.
 */
function contentLocations(
    locations: ApiAdvertiserPlayLocation[],
    order: number,
): ApiAdvertiserContent['locations'] {
    if (!locations.length) return [];
    const count = 1 + (order % Math.min(locations.length, 4));
    return Array.from({ length: count }, (_, step) => {
        const location = locations[(order + step) % locations.length];
        return {
            hostLocationId: location.hostLocationId,
            hostName: location.hostName,
            dealerId: location.dealerId ?? '',
            dealerName: location.dealerName ?? '',
        };
    });
}

/** Builds the profile reply of one advertiser, including this session's changes. */
function advertiserProfile(
    advertiser: ApiAdvertiser,
    period: MockPlaysPeriod = { from: null, to: null },
): ApiAdvertiserProfile {
    const hosts = hostsStore.all();
    const seedIndex = SEED_ADVERTISERS.findIndex(
        (item) => item.advertiserId === advertiser.advertiserId,
    );
    const picked = ADVERTISER_HOST_SEEDS[seedIndex]?.flatMap((hostSeed) =>
        hosts.filter((host) => host.hostLocationId === MOCK_HOST_IDS[hostSeed]),
    );
    const own = picked ?? hosts.filter((host) => host.ownerId === advertiser.ownerId);
    const profile = buildAdvertiserProfile(
        advertiser,
        Math.max(0, seedIndex),
        own,
        hosts.filter((host) => !own.includes(host)),
        period,
    );
    const changes = advertiserChanges.get(advertiser.advertiserId) ?? [];
    const isRestored = changes.some((change) => change.changeId.startsWith('restore-'));

    const earlier = profile.history.find((change) => change.changeId === 'location');
    const reverted =
        isRestored && earlier
            ? {
                  lastAdTitle: profile.content[1]?.title ?? profile.lastAdTitle,
                  lastAdReadAt: earlier.changedAt,
              }
            : {};

    const locations = profile.locations.map((location) => {
        const owner = hosts.find(
            (host) => host.hostLocationId === location.hostLocationId,
        )?.ownerId;
        const dealer = dealerRef(owner ?? advertiser.ownerId);
        return { ...location, dealerId: dealer.dealerId, dealerName: dealer.businessName };
    });

    return {
        ...profile,
        ...reverted,
        locations,
        content: [
            ...advertiserUploads(advertiser.advertiserId),
            ...profile.content.map((item, order) => ({
                ...item,
                locations: item.isScheduled ? contentLocations(locations, order) : [],
            })),
        ],
        proofReportSentAt: proofReports.get(advertiser.advertiserId) ?? null,
        history: [
            ...changes,
            ...profile.history.map((change) =>
                isRestored ? { ...change, restorablePhone: null } : change,
            ),
        ],
    };
}

/** Adds one dealer change to the top of an advertiser's history. */
function recordAdvertiserChange(
    advertiserId: string,
    entry: Pick<ApiAdvertiserChange, 'changeId' | 'field' | 'change' | 'source'>,
): void {
    advertiserChanges.set(advertiserId, [
        { ...entry, changedAt: new Date().toISOString(), isByDealer: true, restorablePhone: null },
        ...(advertiserChanges.get(advertiserId) ?? []),
    ]);
}

/** Creates an advertiser, with the ads picked in the create-from-ads flow when there are any. */
function createAdvertiser(body: CreateAdvertiserDto): ApiAdvertiser {
    const now = new Date().toISOString();
    return advertisersStore.create({
        advertiserId: makeId(),
        clientInformationId: makeId(),
        businessName: body.businessName,
        ownerId: body.ownerId,
        alias: body.businessName.toLowerCase().replace(/[^a-z0-9]+/g, '-'),
        region: body.region,
        state: body.state,
        city: body.city,
        address: body.address,
        zip: body.zip,
        logoUrl: body.logoUrl,
        createdAt: now,
        updatedAt: now,
        category: body.category,
        dealer: dealerRef(body.dealerId || body.ownerId),
        isActive: true,
        contentCount: body.contentCount ?? 0,
        activeContentCount: body.contentCount ?? 0,
        lastContentUpdatedAt: body.contentCount ? now : null,
        hasProspectAnalyzer: DEALER_HAS_PROSPECT_ANALYZER,
        locationCount: 0,
        downLocationCount: 0,
        monthlyPlays: 0,
        dealEndDate: null,
        phone: body.phone ?? '',
        email: body.email ?? '',
        website: body.website ?? '',
        socialLinks: body.socialLinks ?? [],
        brandColors: body.brandColors ?? [],
        latitude: body.latitude,
        longitude: body.longitude,
    });
}

/** Applies a dealer's edit and records each changed field. */
function updateAdvertiser(id: string, body: UpdateAdvertiserDto): ApiAdvertiser | undefined {
    const current = advertisersStore.get(id);
    if (!current) return undefined;
    const { dealerId, ...fields } = body;
    const dealer = dealerId ? dealerRef(dealerId) : current.dealer;
    if (dealerId && dealerId !== current.dealer?.dealerId) {
        recordAdvertiserChange(id, {
            changeId: makeId(),
            field: 'Assigned dealer',
            change: `${current.dealer?.businessName ?? 'none'} → ${dealer?.businessName ?? 'none'}`,
            source: 'Edited by you',
        });
    }
    Object.entries(fields).forEach(([field, value]) => {
        const before = String(current[field as keyof ApiAdvertiser] ?? '');
        if (before === String(value ?? '')) return;
        recordAdvertiserChange(id, {
            changeId: makeId(),
            field,
            change: `${before || 'empty'} → ${String(value) || 'empty'}`,
            source: 'Edited by you',
        });
    });
    return advertisersStore.update(id, { ...fields, dealer, updatedAt: new Date().toISOString() });
}

/** Puts the previous phone number back. */
function restoreAdvertiserPhone(id: string): void {
    const advertiser = advertisersStore.get(id);
    if (!advertiser) return;
    const previous = advertiserProfile(advertiser).history.find(
        (change) => change.restorablePhone,
    )?.restorablePhone;
    if (!previous) return;
    recordAdvertiserChange(id, {
        changeId: `restore-${makeId()}`,
        field: 'Phone',
        change: `${advertiser.phone} → ${previous}`,
        source: 'Reverted by you',
    });
    advertisersStore.update(id, { phone: previous });
}

/** Mock routes for dealers, users, assignments, client types, advertisers, hosts and genres. */
export const PEOPLE_MOCK_ROUTES: MockRoute[] = [
    { method: 'GET', path: '/api/dealers/stats', handler: () => single(dealerStats()) },
    {
        method: 'GET',
        path: '/api/dealers/setup-progress-stats',
        handler: () => single(monthlySeries(setupCounts)),
    },
    {
        method: 'GET',
        path: '/api/dealers/risk-stats',
        handler: () => single(monthlySeries(riskCounts)),
    },
    {
        method: 'POST',
        path: '/api/dealers/bulk-delete',
        handler: (req) => {
            const { clientInformationIds = [] } = bodyOf<{ clientInformationIds?: string[] }>(req);
            clientInformationIds.forEach((id) => {
                const dealer = findDealer(id);
                if (dealer) removeDealer(dealer.user.userId);
            });
            return { data: null, meta: buildMeta(1, 1, 0) };
        },
    },
    {
        method: 'GET',
        path: '/api/dealers',
        handler: (req) =>
            query(dealersStore.all().map(dealerView), req, [
                'clientInformation.alias',
                'clientInformation.businessName',
                'user.firstName',
                'user.lastName',
            ]),
    },
    {
        method: 'GET',
        path: '/api/dealers/:id/licenses',
        handler: (req) => queryDealerLicenses(req),
    },
    {
        method: 'GET',
        path: '/api/dealers/:id/advertisers',
        handler: (req) =>
            query(
                advertisersStore
                    .all()
                    .filter((advertiser) => advertiser.ownerId === req.params['id']),
                req,
                ['businessName', 'alias'],
            ),
    },
    {
        method: 'POST',
        path: '/api/dealers/:id/change-password',
        handler: (req) => {
            passwordCooldowns.set(String(req.params['id']), Date.now() + 60_000);
            return { message: 'Password change email sent' };
        },
    },
    {
        method: 'GET',
        path: '/api/dealers/:id/change-password-expiry',
        handler: (req) => ({
            ttl: Math.max(
                0,
                Math.ceil(
                    ((passwordCooldowns.get(String(req.params['id'])) ?? 0) - Date.now()) / 1000,
                ),
            ),
        }),
    },
    {
        method: 'GET',
        path: '/api/dealers/:id',
        handler: (req) => {
            const dealer = findDealer(String(req.params['id']));
            return dealer ? single(dealerView(dealer)) : notFound();
        },
    },
    {
        method: 'PATCH',
        path: '/api/dealers/:id',
        handler: (req) => {
            const dealer = findDealer(String(req.params['id']));
            const updated = dealer ? patchDealer(dealer, bodyOf<DealerPatchBody>(req)) : undefined;
            return updated ? single(dealerView(updated)) : notFound();
        },
    },
    {
        method: 'DELETE',
        path: '/api/dealers/:id',
        handler: (req) => {
            const dealer = findDealer(String(req.params['id']));
            if (dealer) removeDealer(dealer.user.userId);
            return null;
        },
    },
    {
        method: 'GET',
        path: '/api/users/stats',
        handler: () => {
            const users = usersStore.all();
            const byRole = (name: string): ApiUser[] =>
                users.filter((user) => userRoleName(user) === name);
            const stats: ApiUsersStats = {
                all: userBucket(users),
                superAdmin: userBucket(byRole('Super Admin')),
                dealerAdmin: userBucket(byRole('Dealer Admin')),
                dealer: userBucket(byRole('Dealer')),
            };
            return single(stats);
        },
    },
    { method: 'GET', path: '/api/users', handler: (req) => queryUsers(req) },
    {
        method: 'POST',
        path: '/api/users',
        handler: (req) => single(createUserFromDto(bodyOf<CreateUserDTO>(req))),
    },
    {
        method: 'DELETE',
        path: '/api/users',
        handler: (req) => {
            const ids = Array.isArray(req.body) ? (req.body as string[]) : [];
            ids.forEach((id) => (dealersStore.get(id) ? removeDealer(id) : usersStore.remove(id)));
            return null;
        },
    },
    {
        method: 'POST',
        path: '/api/users/:id/auth0-verified-email-change',
        handler: () => single({ message: 'Verification email sent' }),
    },
    {
        method: 'POST',
        path: '/api/users/:id/force-password-change',
        handler: () => ({ message: 'Password reset email sent and session revoked' }),
    },
    {
        method: 'GET',
        path: '/api/users/:id/activities',
        handler: (req) =>
            query(activitiesFor(String(req.params['id'])), req, ['action', 'details']),
    },
    {
        method: 'GET',
        path: '/api/users/:id/dealers',
        handler: (req) => list(assignedDealersFor(String(req.params['id']))),
    },
    {
        method: 'POST',
        path: '/api/users/:id/dealers',
        handler: (req) => {
            const id = String(req.params['id']);
            const current = assignmentsFor(id);
            const known = new Set(current.map((item) => item.dealerId));
            const now = new Date().toISOString();
            const added = bodyOf<AssignUserDealersDto>(req)
                .dealerIds.filter((dealerId) => !known.has(dealerId))
                .map((dealerId) => ({ dealerId, dateAdded: now }));
            assignedDealersByUser.set(id, [...current, ...added]);
            return list(assignedDealersFor(id));
        },
    },
    {
        method: 'DELETE',
        path: '/api/users/:id/dealers/:dealerId',
        handler: (req) => {
            const id = String(req.params['id']);
            const dealerId = String(req.params['dealerId']);
            assignedDealersByUser.set(
                id,
                assignmentsFor(id).filter((item) => item.dealerId !== dealerId),
            );
            return list(assignedDealersFor(id));
        },
    },
    {
        method: 'GET',
        path: '/api/users/:id/sessions',
        handler: (req) => single(sessionsFor(String(req.params['id']))),
    },
    {
        method: 'DELETE',
        path: '/api/users/:id/sessions',
        handler: (req) => {
            const id = String(req.params['id']);
            const cleared: ApiUserSessions = { ...sessionsFor(id), deviceCount: 0 };
            sessionsByUser.set(id, cleared);
            return single(cleared);
        },
    },
    {
        method: 'PATCH',
        path: '/api/users/:id/account-status',
        handler: (req) => {
            const id = String(req.params['id']);
            if (!usersStore.get(id)) return notFound();
            const body = bodyOf<UpdateUserAccountStatusDto>(req);
            return single(usersStore.update(id, { disabled: body.disabled } as Partial<ApiUser>));
        },
    },
    {
        method: 'GET',
        path: '/api/users/:id',
        handler: (req) => {
            const user = usersStore.get(String(req.params['id']));
            return user ? single(user) : notFound();
        },
    },
    {
        method: 'PATCH',
        path: '/api/users/:id',
        handler: (req) => {
            const id = String(req.params['id']);
            const current = usersStore.get(id);
            if (!current) return notFound();
            const dto = bodyOf<UsersQueryParams & Record<string, unknown>>(req);
            const fields = pickDefined(dto, [
                'username',
                'emailAddress',
                'firstName',
                'middleName',
                'lastName',
                'contactNumber',
                'profilePicture',
                'auth0UserId',
                'statusId',
                'organizationIdSignin',
            ]);
            const assignmentPatch = dto['userClientAssignment'] as
                Partial<ApiUserClientAssignment> | undefined;
            const role = ROLES.find((item) => item.roleId === assignmentPatch?.roleId);
            const assignments = current.userClientAssignments?.map((assignment, index) =>
                index === 0 && assignmentPatch
                    ? {
                          ...assignment,
                          ...assignmentPatch,
                          ...(role && { roleName: role.roleName }),
                      }
                    : assignment,
            );
            const updated = usersStore.update(id, {
                ...fields,
                metadata: { ...(current.metadata ?? {}), ...parseMetadata(dto['metadata']) },
                userClientAssignments: assignments,
                updatedAt: new Date().toISOString(),
            } as Partial<ApiUser>);
            const dealer = dealersStore.get(id);
            if (dealer && updated) dealersStore.update(id, { user: toDealerUserInfo(updated) });
            return single(updated);
        },
    },
    {
        method: 'DELETE',
        path: '/api/users/:id',
        handler: (req) => {
            const id = String(req.params['id']);
            if (dealersStore.get(id)) removeDealer(id);
            else usersStore.remove(id);
            return null;
        },
    },
    {
        method: 'GET',
        path: '/api/roles/:id',
        handler: (req) => {
            const role = ROLES.find((item) => item.roleId === req.params['id']);
            return role
                ? single<ApiRole>({
                      roleId: role.roleId,
                      roleCode: role.roleCode,
                      roleName: role.roleName,
                      description: role.description,
                  })
                : notFound();
        },
    },
    {
        method: 'GET',
        path: '/api/user-client-assignments',
        handler: (req) => query(assignmentsStore.all(), req, ['roleName', 'clientTypeName']),
    },
    {
        method: 'POST',
        path: '/api/user-client-assignments',
        handler: (req) => {
            const { dealerIds = [], dealerAdminId = '' } = bodyOf<{
                dealerIds?: string[];
                dealerAdminId?: string;
            }>(req);
            const created = dealerIds.map((dealerId, index) => {
                const dealer = dealersStore.get(dealerId);
                const assignment: MockClientAssignment = {
                    ...buildAssignment(
                        dealerAdminId,
                        900 + assignmentsStore.all().length + index,
                        'dealer_admin',
                        dealer?.clientInformation,
                    ),
                    userClientAssignmentId: makeId(),
                    ownerId: dealerAdminId,
                };
                return assignmentsStore.create(assignment);
            });
            const admin = usersStore.get(dealerAdminId);
            if (admin)
                usersStore.update(dealerAdminId, {
                    userClientAssignments: [...(admin.userClientAssignments ?? []), ...created],
                });
            return single(created[0] ?? null);
        },
    },
    {
        method: 'GET',
        path: '/api/client-types',
        handler: (req) => query(clientTypesStore.all(), req, ['clientTypeName', 'clientTypeCode']),
    },
    {
        method: 'GET',
        path: '/api/advertisers',
        handler: (req) => queryAdvertisers(req),
    },
    {
        method: 'GET',
        path: '/api/advertisers/analytics',
        handler: (req) =>
            single(
                advertiserAnalytics(
                    Number(req.query.get('year')) || new Date().getFullYear(),
                    req.query.get('month') === null ? null : Number(req.query.get('month')),
                    req.query.get('dealerId'),
                ),
            ),
    },
    {
        method: 'POST',
        path: '/api/advertisers',
        handler: (req) => single(createAdvertiser(bodyOf<CreateAdvertiserDto>(req))),
    },
    {
        method: 'GET',
        path: '/api/advertisers/:id/profile',
        handler: (req) => {
            const advertiser = advertisersStore.get(String(req.params['id']));
            const period = { from: req.query.get('from'), to: req.query.get('to') };
            return advertiser ? single(advertiserProfile(advertiser, period)) : notFound();
        },
    },
    {
        method: 'POST',
        path: '/api/advertisers/:id/history/:changeId/restore',
        handler: (req) => {
            restoreAdvertiserPhone(String(req.params['id']));
            return null;
        },
    },
    {
        method: 'POST',
        path: '/api/advertisers/:id/proof-report',
        latencyMs: PROOF_REPORT_LATENCY_MS,
        handler: (req) => {
            const advertiser = advertisersStore.get(String(req.params['id']));
            if (!advertiser) return notFound();
            const body = bodyOf<AdvertiserProofReportDto>(req);
            const period = { from: body.from, to: body.to };
            proofReports.set(advertiser.advertiserId, new Date().toISOString());
            return single(
                buildProofReport(
                    advertiserProfile(advertiser, period),
                    hostsStore.all(),
                    period,
                    body.goalPlays,
                ),
            );
        },
    },
    {
        method: 'POST',
        path: '/api/advertisers/:id/prospect-requests',
        handler: (req) => {
            advertisersStore.update(String(req.params['id']), {
                prospectRequestedAt: new Date().toISOString(),
            });
            return null;
        },
    },
    {
        method: 'PATCH',
        path: '/api/advertisers/:id',
        handler: (req) => {
            const updated = updateAdvertiser(
                String(req.params['id']),
                bodyOf<UpdateAdvertiserDto>(req),
            );
            return updated ? single(updated) : notFound();
        },
    },
    {
        method: 'DELETE',
        path: '/api/advertisers/:id',
        handler: (req) => {
            advertisersStore.remove(String(req.params['id']));
            return null;
        },
    },
    {
        method: 'GET',
        path: '/api/advertisers/:id',
        handler: (req) => {
            const advertiser = advertisersStore.get(String(req.params['id']));
            return advertiser ? single(advertiserDetail(advertiser)) : notFound();
        },
    },
    {
        method: 'GET',
        path: '/api/host-dealer-ownerships',
        handler: (req) => query(ownershipStore.all(), req, []),
    },
    {
        method: 'GET',
        path: '/api/hosts/stats',
        handler: () => {
            const hosts = hostsStore.all();
            const stats: ApiHostStats = {
                totalHosts: weeklyBucket(hosts.map((host) => host.createdAt)),
                activeHosts: weeklyBucket(
                    hosts.filter((host) => host.statusId === 1).map((host) => host.createdAt),
                ),
                inactiveHosts: weeklyBucket(
                    hosts.filter((host) => host.statusId !== 1).map((host) => host.createdAt),
                ),
            };
            return single(stats);
        },
    },
    {
        method: 'GET',
        path: '/api/hosts/analytics',
        handler: (req) => {
            const month = Number(req.query.get('month')) || null;
            return single(
                hostAnalytics(Number(req.query.get('year')) || new Date().getFullYear(), month),
            );
        },
    },
    { method: 'GET', path: '/api/hosts', handler: (req) => queryHosts(req) },
    {
        method: 'POST',
        path: '/api/hosts',
        handler: (req) => single(hostFromDto(bodyOf<CreateHostDto>(req))),
    },
    {
        method: 'GET',
        path: '/api/hosts/:id/stats',
        handler: (req) => {
            const host = hostsStore.get(String(req.params['id']));
            return host ? single(hostLicenseStats(host)) : notFound();
        },
    },
    {
        method: 'GET',
        path: '/api/hosts/:id/licenses',
        handler: (req) => queryHostLicenses(req),
    },
    {
        method: 'GET',
        path: '/api/hosts/:id/advertisers',
        handler: (req) => queryHostAdvertisers(req),
    },
    {
        method: 'GET',
        path: '/api/hosts/:id',
        handler: (req) => {
            const host = hostsStore.get(String(req.params['id']));
            return host ? single(host) : notFound();
        },
    },
    {
        method: 'PATCH',
        path: '/api/hosts/:id',
        handler: (req) => {
            const updated = patchHost(String(req.params['id']), bodyOf<UpdateHostDto>(req));
            return updated ? single(updated) : notFound();
        },
    },
    {
        method: 'DELETE',
        path: '/api/hosts/:id',
        handler: (req) => {
            const id = String(req.params['id']);
            hostsStore.remove(id);
            ownershipStore
                .all()
                .filter((ownership) => ownership.hostLocationId === id)
                .forEach((ownership) => ownershipStore.remove(ownership.hostDealerOwnershipId));
            advertiserLocationsStore
                .all()
                .filter((location) => location.hostLocationId === id)
                .forEach((location) =>
                    advertiserLocationsStore.remove(location.advertiserLocationId),
                );
            return null;
        },
    },
];
