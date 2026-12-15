/** Core Imports */
import {
    AssignContentsToPlaylistDto,
    AssignPlaylistBlockDto,
    AssignPlaylistContentItemDto,
    AssignPlaylistContentScheduleDto,
    BulkDeletePlaylistContentsDto,
    BulkUpdatePlaylistContentSettingsDto,
    ClonePlaylistDto,
    EditPlaylistContentDto,
    EditPlaylistInfoDto,
    LicenseAssignmentDto,
    PlaylistDto,
    ReorderPlaylistContentsDto,
    RetryPlaylistPushDto,
    SwapPlaylistContentDto,
    UpdateBlockDto,
    UpdatePlaylistContentSettingsDto,
} from '@core/dto';
import {
    ApiBlock,
    ApiBlockContent,
    ApiBlockPlaylist,
} from '@core/services/blocks/blocks.interface';
import { ContentScheduleRepeat } from '@core/services/content-schedules/content-schedules.interfaces';
import { ApiClientInformation } from '@core/services/dealer/dealer.interface';
import {
    ApiDemoScreen,
    ApiDemoScreenContent,
    ApiDemoScreenZone,
    DemoScreenContentType,
} from '@core/services/demo-screens/demo-screens.interfaces';
import { ApiContent } from '@core/services/media-library/media-library.interface';
import {
    ApiPlaylistHost,
    ApiPlaylistPushHost,
    ApiPlaylistPushLicense,
    ApiPlaylistPushStatus,
    ApiPlaylistScreen,
    ApiPlaylistScreenLicense,
    ApiPlaylistScreenPreviewZone,
} from '@core/services/playlists/playlist-screens/playlist-screens.interface';
import {
    ApiPlaylist,
    ApiPlaylistContent,
    ApiPlaylistContentLicense,
    ApiPlaylistContentSchedule,
    ApiPlaylistContentSettings,
    ApiPlaylistContentSettingsHost,
    ApiPlaylistStats,
    ApiSinglePlaylist,
} from '@core/services/playlists/playlists.interface';
import { ApiTemplateZone as ApiTemplateZoneRecord } from '@core/services/template-zones/template-zones.interface';
import { ApiTemplate, CreateTemplateDto } from '@core/services/templates/templates.interface';

/** Features Imports */
import { getScheduleTone } from '@features/playlists/utils/schedule-status.util';

/** Shared Imports */
import { QueryFilter } from '@shared/interfaces';

/** Local Imports */
import { MockRequest, MockRoute } from './mock-backend.types';
import { MockStore, buildMeta, createStore, makeId, query, single } from './mock-backend.util';
import { findMockWidgetFeed } from './widgets.mock';

/** Minimal dealer description used to build owners and client information. */
interface MockDealer {
    dealerId: string;
    businessName: string;
    alias: string;
    firstName: string;
    lastName: string;
    emailAddress: string;
    city: string;
    state: string;
    address: string;
    zip: string;
    region: string;
}

/** Host location description used by the playlist hosts and screens endpoints. */
interface MockHost {
    hostLocationId: string;
    hostLocationName: string;
    dealerIndex: number;
}

/** License description used by the Play Where rules. */
interface MockLicense {
    licenseId: string;
    licenseKey: string;
    alias: string;
    isActivated: boolean;
}

/** Screen description with the indexes it is wired to. */
interface MockScreen {
    screenId: string;
    screenName: string;
    hostIndex: number;
    templateIndex: number;
    licenseIndexes: number[];
    screenTypeId: string;
    screenTypeName: string;
}

/** Row sent to the Assigned Screens list, carrying the flat sort keys the UI requests. */
interface SortableScreen extends ApiPlaylistScreen {
    dealer: string;
    host: string;
    licenseKey: string;
    type: string;
    template: string;
}

/** Block row stored together with its owning dealer index. */
interface MockBlockEntry {
    /** Block id. */
    blockId: string;
    /** Number of the seeded channel the block plays first, as numbered in the media mock. */
    channel: number;
    /** That channel's display name. */
    channelName: string;
    /** Indexes into the seeded media, in play order after the channel. */
    mediaIndexes: number[];
}

/**
 * Builds a deterministic uuid-shaped id.
 *
 * @param group - Entity group, rendered in the first segment.
 * @param n - Sequence number inside the group.
 * @returns A uuid string.
 */
function uid(group: number, n: number): string {
    return `${group.toString(16).padStart(8, '0')}-0000-4000-8000-${n.toString().padStart(12, '0')}`;
}

/**
 * Builds an ISO timestamp relative to now.
 *
 * @param days - Whole days in the past.
 * @param hours - Extra hours in the past.
 * @returns An ISO date-time string.
 */
function ago(days: number, hours: number = 0): string {
    return new Date(Date.now() - days * 86400000 - hours * 3600000).toISOString();
}

/** Id of the seeded admin user stamped on audit fields. */
const ADMIN_ID: string = uid(10, 1);

/** Display name stamped on mock uploads and blocks. */
const ADMIN_NAME: string = 'Alex Morgan';

/** Dealer id prefix group shared with the other mock domains. */
const DEALER_GROUP: number = 1;

/** Host id prefix group shared with the other mock domains. */
const HOST_GROUP: number = 2;

/** License id prefix group shared with the other mock domains. */
const LICENSE_GROUP: number = 3;

/** Screen id prefix group shared with the other mock domains. */
const SCREEN_GROUP: number = 4;

/** Seeded dealers. */
const DEALERS: MockDealer[] = [
    {
        dealerId: uid(DEALER_GROUP, 1),
        businessName: 'Lakeside Dental Group',
        alias: 'Lakeside',
        firstName: 'Priya',
        lastName: 'Nair',
        emailAddress: 'priya.nair@lakesidedental.example',
        city: 'Austin',
        state: 'TX',
        address: '2150 Lakeshore Blvd',
        zip: '78703',
        region: 'South Central',
    },
    {
        dealerId: uid(DEALER_GROUP, 2),
        businessName: 'Harbor Coffee Roasters',
        alias: 'Harbor Coffee',
        firstName: 'Daniel',
        lastName: 'Okafor',
        emailAddress: 'daniel@harborcoffee.example',
        city: 'Seattle',
        state: 'WA',
        address: '88 Pike Street',
        zip: '98101',
        region: 'Northwest',
    },
    {
        dealerId: uid(DEALER_GROUP, 3),
        businessName: 'Summit Fitness Clubs',
        alias: 'Summit Fitness',
        firstName: 'Marcus',
        lastName: 'Bell',
        emailAddress: 'marcus.bell@summitfitness.example',
        city: 'Denver',
        state: 'CO',
        address: '1700 Larimer Street',
        zip: '80202',
        region: 'Mountain',
    },
    {
        dealerId: uid(DEALER_GROUP, 4),
        businessName: 'Greenfield Family Pharmacy',
        alias: 'Greenfield Rx',
        firstName: 'Hannah',
        lastName: 'Lindqvist',
        emailAddress: 'hannah@greenfieldrx.example',
        city: 'Madison',
        state: 'WI',
        address: '412 State Street',
        zip: '53703',
        region: 'Midwest',
    },
    {
        dealerId: uid(DEALER_GROUP, 5),
        businessName: 'Coastal Auto Care',
        alias: 'Coastal Auto',
        firstName: 'Rafael',
        lastName: 'Mendez',
        emailAddress: 'rafael.mendez@coastalauto.example',
        city: 'Tampa',
        state: 'FL',
        address: '960 Bayshore Drive',
        zip: '33606',
        region: 'Southeast',
    },
    {
        dealerId: uid(DEALER_GROUP, 6),
        businessName: 'Maple Street Bistro',
        alias: 'Maple Bistro',
        firstName: 'Olivia',
        lastName: 'Grant',
        emailAddress: 'olivia@maplestreetbistro.example',
        city: 'Portland',
        state: 'ME',
        address: '35 Maple Street',
        zip: '04101',
        region: 'Northeast',
    },
];

/** Seeded host locations. */
const HOSTS: MockHost[] = [
    'Lakeside Dental - Downtown',
    'Harbor Coffee - Pike Place',
    'Summit Fitness - Larimer',
    'Greenfield Rx - State Street',
    'Coastal Auto - Bayshore',
    'Maple Bistro - Old Port',
    'Lakeside Dental - Westlake',
    'Harbor Coffee - Capitol Hill',
    'Summit Fitness - Cherry Creek',
    'Greenfield Rx - Hilldale',
    'Coastal Auto - Ybor City',
    'Maple Bistro - Congress Street',
].map((hostLocationName: string, index: number): MockHost => ({
    hostLocationId: uid(HOST_GROUP, index + 1),
    hostLocationName,
    dealerIndex: index % 6,
}));

/** Seeded licenses. */
const LICENSES: MockLicense[] = Array.from(
    { length: 24 },
    (_item: unknown, index: number): MockLicense => ({
        licenseId: uid(LICENSE_GROUP, index + 1),
        licenseKey: uid(13, index + 1),
        alias: `Player ${String(index + 1).padStart(2, '0')}`,
        isActivated: index % 5 !== 4,
    }),
);

/** Screen types referenced by the seeded screens. */
const SCREEN_TYPES: { id: string; name: string }[] = [
    { id: uid(14, 1), name: 'Ad' },
    { id: uid(14, 2), name: 'Menu Board' },
    { id: uid(14, 3), name: 'Information' },
];

/** Names used for the seeded screens, cycled by screen index. */
const SCREEN_LABELS: string[] = [
    'Lobby Display',
    'Waiting Room TV',
    'Entrance Wall',
    'Checkout Counter',
    'Menu Board Left',
    'Menu Board Right',
    'Hallway Screen',
    'Window Facing Display',
];

/** Seeded screens: 20 screens, the first four also drive a second license. */
const SCREENS: MockScreen[] = Array.from(
    { length: 20 },
    (_item: unknown, index: number): MockScreen => {
        const type: { id: string; name: string } = SCREEN_TYPES[index % SCREEN_TYPES.length];
        return {
            screenId: uid(SCREEN_GROUP, index + 1),
            screenName: `TV #${index + 1} - ${SCREEN_LABELS[index % SCREEN_LABELS.length]}`,
            hostIndex: index % HOSTS.length,
            templateIndex: index % 5,
            licenseIndexes: index < 4 ? [index, index + 20] : [index],
            screenTypeId: type.id,
            screenTypeName: type.name,
        };
    },
);

/** Zone background tints, by zone order, as CSS color names. */
const ZONE_COLORS: string[] = ['steelblue', 'slategray', 'darkslategray', 'cadetblue'];

/**
 * Builds one template zone record.
 *
 * @param templateId - Owning template id.
 * @param n - Zone number, unique across templates.
 * @param name - Zone name.
 * @param isMainZone - Whether the zone is the main one.
 * @param rect - Position and size within the 1920x1080 canvas.
 * @param order - Stacking order.
 * @returns The zone record.
 */
function zone(
    templateId: string,
    n: number,
    name: string,
    isMainZone: boolean,
    rect: [number, number, number, number],
    order: number,
): ApiTemplateZoneRecord {
    return {
        templateZoneId: uid(15, n),
        templateId,
        name,
        description: isMainZone ? 'Primary playlist area' : null,
        xPos: rect[0],
        yPos: rect[1],
        width: rect[2],
        height: rect[3],
        background: ZONE_COLORS[order % ZONE_COLORS.length],
        order,
        isMainZone,
        createdAt: ago(120),
        createdBy: ADMIN_ID,
        updatedAt: null,
        updatedBy: null,
        deletedAt: null,
        deletedBy: null,
    };
}

/**
 * Builds a template record from its zones.
 *
 * @param n - Template number.
 * @param name - Template name.
 * @param description - Template description.
 * @param layout - Layout descriptor stored in metadata.
 * @param zones - The template zones.
 * @returns The template record.
 */
function template(
    n: number,
    name: string,
    description: string,
    layout: string,
    zones: ApiTemplateZoneRecord[],
): ApiTemplate {
    return {
        templateId: uid(7, n),
        name,
        description,
        metadata: { layout, theme: 'dark', canvasWidth: 1920, canvasHeight: 1080 },
        zones,
        createdAt: ago(120),
        createdBy: ADMIN_ID,
        updatedAt: null,
        updatedBy: null,
        deletedAt: null,
        deletedBy: null,
    };
}

/** Seeded templates with their zones. */
const SEED_TEMPLATES: ApiTemplate[] = [
    template(1, 'NTV Standard Template', 'Single fullscreen zone', '1x1', [
        zone(uid(7, 1), 1, 'Main', true, [0, 0, 1920, 1080], 1),
    ]),
    template(2, 'Main With Ticker', 'Main zone with a bottom ticker bar', '1x2', [
        zone(uid(7, 2), 2, 'Main', true, [0, 0, 1920, 900], 1),
        zone(uid(7, 2), 3, 'Ticker', false, [0, 900, 1920, 180], 2),
        zone(uid(7, 2), 13, 'Background', false, [0, 0, 1920, 1080], 0),
    ]),
    template(3, 'Main With Sidebar', 'Main zone with a right-hand sidebar', '2x1', [
        zone(uid(7, 3), 4, 'Main', true, [0, 0, 1440, 1080], 1),
        zone(uid(7, 3), 5, 'Sidebar', false, [1440, 0, 480, 1080], 2),
    ]),
    template(4, 'Quad Split', 'Four equal zones', '2x2', [
        zone(uid(7, 4), 6, 'Top Left', true, [0, 0, 960, 540], 1),
        zone(uid(7, 4), 7, 'Top Right', false, [960, 0, 960, 540], 2),
        zone(uid(7, 4), 8, 'Bottom Left', false, [0, 540, 960, 540], 3),
        zone(uid(7, 4), 9, 'Bottom Right', false, [960, 540, 960, 540], 4),
    ]),
    template(5, 'Menu Board Wide', 'Header, menu and footer bands', '3x1', [
        zone(uid(7, 5), 10, 'Menu', true, [0, 180, 1920, 720], 1),
        zone(uid(7, 5), 11, 'Header', false, [0, 0, 1920, 180], 2),
        zone(uid(7, 5), 12, 'Footer', false, [0, 900, 1920, 180], 3),
        zone(uid(7, 5), 14, 'Background', false, [0, 0, 1920, 1080], 0),
    ]),
];

/** Title, kind and size of every seeded media content. */
const MEDIA_SEED: { title: string; kind: 'image' | 'video'; seconds: number; sizeKb: number }[] = [
    { title: 'Spring Promo Banner', kind: 'image', seconds: 0, sizeKb: 842 },
    { title: 'Welcome Lobby Loop', kind: 'video', seconds: 28, sizeKb: 18420 },
    { title: 'Breakfast Menu Board', kind: 'image', seconds: 0, sizeKb: 1210 },
    { title: 'Lunch Special Spotlight', kind: 'video', seconds: 15, sizeKb: 9640 },
    { title: 'Hand Washing Reminder', kind: 'image', seconds: 0, sizeKb: 530 },
    { title: 'Seasonal Drinks Teaser', kind: 'video', seconds: 20, sizeKb: 12980 },
    { title: 'Loyalty Rewards Signup', kind: 'image', seconds: 0, sizeKb: 976 },
    { title: 'Community Event Calendar', kind: 'image', seconds: 0, sizeKb: 1104 },
    { title: 'Meet The Team', kind: 'video', seconds: 42, sizeKb: 26870 },
    { title: 'Weekend Flash Sale', kind: 'image', seconds: 0, sizeKb: 688 },
    { title: 'Customer Testimonials', kind: 'video', seconds: 35, sizeKb: 21440 },
    { title: 'Holiday Hours Notice', kind: 'image', seconds: 0, sizeKb: 402 },
    { title: 'New Arrivals Showcase', kind: 'video', seconds: 18, sizeKb: 11260 },
    { title: 'Wellness Tips Slide', kind: 'image', seconds: 0, sizeKb: 774 },
    { title: 'Appointment Reminder', kind: 'image', seconds: 0, sizeKb: 615 },
    { title: 'Brand Story Film', kind: 'video', seconds: 60, sizeKb: 41800 },
    { title: 'Happy Hour Pricing', kind: 'image', seconds: 0, sizeKb: 920 },
    { title: 'Safety First Message', kind: 'image', seconds: 0, sizeKb: 488 },
    { title: 'Product Launch Teaser', kind: 'video', seconds: 25, sizeKb: 15730 },
    { title: 'Thank You For Visiting', kind: 'image', seconds: 0, sizeKb: 356 },
];

/** Short public sample clips the seeded videos play. */
const SAMPLE_VIDEO_URLS: string[] = [
    'https://interactive-examples.mdn.mozilla.net/media/cc0-videos/flower.mp4',
    'https://download.samplelib.com/mp4/sample-5s.mp4',
    'https://samplelib.com/lib/preview/mp4/sample-10s.mp4',
    'https://test-videos.co.uk/vids/bigbuckbunny/mp4/h264/360/Big_Buck_Bunny_360_10s_1MB.mp4',
    'https://test-videos.co.uk/vids/jellyfish/mp4/h264/360/Jellyfish_360_10s_1MB.mp4',
];

/** Seeded media contents. */
const SEED_MEDIA: ApiContent[] = MEDIA_SEED.map((seed, index: number): ApiContent => {
    const dealer: MockDealer = DEALERS[index % DEALERS.length];
    const extension: string = seed.kind === 'video' ? 'mp4' : 'jpg';
    const slug: string = seed.title.toLowerCase().replace(/[^a-z0-9]+/g, '-');
    return {
        contentId: uid(5, index + 1),
        title: seed.title,
        ownerId: dealer.dealerId,
        ownerName: dealer.businessName,
        description: `${seed.title} for ${dealer.alias}`,
        fileName: `${slug}.${extension}`,
        fileType: seed.kind === 'video' ? 'video/mp4' : 'image/jpeg',
        fileSize: seed.sizeKb * 1024,
        duration: seed.seconds,
        url:
            seed.kind === 'video'
                ? SAMPLE_VIDEO_URLS[index % SAMPLE_VIDEO_URLS.length]
                : `https://picsum.photos/seed/${slug}/1920/1080`,
        thumbnail: `https://picsum.photos/seed/${slug}/480/270`,
        isProtected: index % 7 === 0,
        isConverted: true,
        isActive: 1,
        metadata: { width: 1920, height: 1080 },
        assignmentCount: {
            playlist: (index % 4) + 1,
            host: index % 3,
            screen: index % 5,
            license: index % 6,
        },
        createdAt: ago(60 - index),
        updatedAt: ago(30 - index),
        createdBy: ADMIN_ID,
        createdByName: ADMIN_NAME,
    };
});

/** Seeded blocks with the channel and media each one plays, in order; every block holds one channel. */
const BLOCK_SEEDS: MockBlockEntry[] = [
    { blockId: uid(6, 1), channel: 1, channelName: 'Game Day Live', mediaIndexes: [0, 6, 9] },
    { blockId: uid(6, 2), channel: 2, channelName: 'Morning Rush', mediaIndexes: [2, 3] },
    { blockId: uid(6, 3), channel: 3, channelName: 'Taste Tour', mediaIndexes: [4, 17, 13, 14] },
    { blockId: uid(6, 4), channel: 4, channelName: 'Wanderlust', mediaIndexes: [5, 16] },
    { blockId: uid(6, 5), channel: 5, channelName: 'Wellness Hub', mediaIndexes: [7, 11, 19] },
    { blockId: uid(6, 6), channel: 6, channelName: 'Indie Waves', mediaIndexes: [10, 8] },
    { blockId: uid(6, 7), channel: 7, channelName: 'Know It All', mediaIndexes: [12, 18, 1] },
    { blockId: uid(6, 8), channel: 8, channelName: 'City Lights', mediaIndexes: [15, 19] },
];

/** Names of the seeded blocks. */
const BLOCK_NAMES: string[] = [
    'Promotions Block',
    'Menu Highlights',
    'Health And Safety',
    'Drink Specials',
    'Community Corner',
    'Social Proof',
    'New And Trending',
    'Brand Closer',
];

/** Seeded blocks. */
const SEED_BLOCKS: ApiBlock[] = BLOCK_SEEDS.map(
    (entry: MockBlockEntry, index: number): ApiBlock => {
        const dealer: MockDealer = DEALERS[index % DEALERS.length];
        return {
            blockId: entry.blockId,
            blockName: BLOCK_NAMES[index],
            createdByName: ADMIN_NAME,
            dealerId: dealer.dealerId,
            metadata: { description: `${BLOCK_NAMES[index]} for ${dealer.alias}` },
            createdAt: ago(50 - index * 2),
            createdBy: ADMIN_ID,
            updatedAt: ago(20 - index),
            updatedBy: ADMIN_ID,
            deletedAt: null,
            deletedBy: null,
            totalContent: entry.mediaIndexes.length + 1,
            totalDuration: entry.mediaIndexes.length * 10,
        };
    },
);

/** Seeded block entries. */
const SEED_BLOCK_CONTENTS: ApiBlockContent[] = BLOCK_SEEDS.flatMap(
    (entry: MockBlockEntry, blockIndex: number): ApiBlockContent[] => [
        {
            blockContentId: uid(16, blockIndex * 10 + 1),
            blockId: entry.blockId,
            contentType: 'channel',
            contentId: null,
            channelId: uid(3, entry.channel),
            sequence: 1,
            duration: entry.mediaIndexes.length * 10,
        },
        ...entry.mediaIndexes.map((mediaIndex: number, position: number): ApiBlockContent => ({
            blockContentId: uid(16, blockIndex * 10 + position + 2),
            blockId: entry.blockId,
            contentType: 'media',
            contentId: SEED_MEDIA[mediaIndex].contentId,
            channelId: null,
            sequence: position + 2,
            duration: 10,
        })),
    ],
);

/** Names of the seeded playlists, cycled over the owning dealers. */
const PLAYLIST_NAMES: string[] = [
    'Lobby Welcome Loop',
    'Spring Promotions',
    'Menu Board - Breakfast',
    'Menu Board - Lunch',
    'Holiday Specials',
    'Safety Reminders',
    'Local Events',
    'Brand Awareness',
    'Product Spotlight',
    'Waiting Room Wellness',
    'Happy Hour',
    'Corporate Announcements',
    'Loyalty Program',
    'Weekend Sale',
];

/** A seeded playlist: its name, owning dealer and whether it starts with no contents. */
interface MockPlaylistSeed {
    name: string;
    dealerIndex: number;
    isEmpty?: boolean;
}

/** Extra playlists owned by the dealers the Dealer and Dealer Admin mock users sign in as. */
const DEALER_PLAYLIST_SEEDS: MockPlaylistSeed[] = [
    { name: 'New Patient Welcome', dealerIndex: 0 },
    { name: 'Teeth Whitening Offer', dealerIndex: 0 },
    { name: 'Flossing And Brushing Tips', dealerIndex: 0 },
    { name: 'Insurance And Payment Options', dealerIndex: 0 },
    { name: 'Kids Dental Health Month', dealerIndex: 0 },
    { name: 'After Hours Message', dealerIndex: 0, isEmpty: true },
    { name: 'Morning Brew Menu', dealerIndex: 1 },
    { name: 'Pumpkin Spice Season', dealerIndex: 1 },
    { name: 'Barista Picks', dealerIndex: 1 },
    { name: 'Cold Brew Launch', dealerIndex: 1 },
    { name: 'Bean Origin Stories', dealerIndex: 1 },
    { name: 'Holiday Gift Cards', dealerIndex: 1, isEmpty: true },
];

/** Every seeded playlist: the shared names cycled over all dealers, then the dealer extras. */
const PLAYLIST_SEEDS: MockPlaylistSeed[] = [
    ...PLAYLIST_NAMES.map((name: string, index: number): MockPlaylistSeed => ({
        name,
        dealerIndex: index % DEALERS.length,
    })),
    ...DEALER_PLAYLIST_SEEDS,
];

/**
 * Builds the client information nested in a playlist.
 *
 * @param dealer - Owning dealer.
 * @returns The client information record.
 */
function clientInformationOf(dealer: MockDealer): ApiClientInformation {
    return {
        clientInformationId: uid(17, Number(dealer.dealerId.slice(-3))),
        clientTypeId: uid(18, 1),
        businessName: dealer.businessName,
        region: dealer.region,
        state: dealer.state,
        city: dealer.city,
        address: dealer.address,
        zip: dealer.zip,
        alias: dealer.alias,
        dateActivated: ago(300),
        logoUrl: `https://placehold.co/160x160?text=${encodeURIComponent(dealer.alias.charAt(0))}`,
        metadata: null,
        ownerId: dealer.dealerId,
        createdAt: ago(300),
        updatedAt: ago(40),
        createdBy: ADMIN_ID,
        updatedBy: ADMIN_ID,
    };
}

/**
 * Lists the screens of the hosts that belong to a dealer.
 *
 * @param dealerIndex - Index into the dealer list.
 * @returns The screens that play that dealer's playlists.
 */
function screensOfDealer(dealerIndex: number): MockScreen[] {
    return SCREENS.filter(
        (screen: MockScreen) => HOSTS[screen.hostIndex].dealerIndex === dealerIndex,
    );
}

/** Seeded playlists, without live counters. */
const SEED_PLAYLISTS: ApiPlaylist[] = PLAYLIST_SEEDS.map(
    ({ name, dealerIndex }: MockPlaylistSeed, index: number): ApiPlaylist => {
        const dealer: MockDealer = DEALERS[dealerIndex];
        return {
            playlistId: uid(19, index + 1),
            playlistName: name,
            description: `${name} playlist for ${dealer.businessName}`,
            ownerId: dealer.dealerId,
            metadata: {
                tags: index % 2 === 0 ? ['promo'] : ['info'],
                autoplay: true,
                visibility: 'internal',
            },
            createdAt: ago(90 - index * 3),
            createdBy: ADMIN_ID,
            updatedAt: ago(10 - (index % 8)),
            updatedBy: ADMIN_ID,
            deletedAt: null,
            deletedBy: '',
            totalContent: 0,
            clientInformation: clientInformationOf(dealer),
            assignedLicenses: screensOfDealer(dealerIndex).flatMap((screen: MockScreen): string[] =>
                screen.licenseIndexes.map(
                    (licenseIndex: number): string => LICENSES[licenseIndex].licenseId,
                ),
            ),
        };
    },
);

/**
 * Builds a schedule record for a playlist content.
 *
 * @param playlistContentId - Owning row id.
 * @param n - Schedule number.
 * @param input - Schedule settings.
 * @returns The schedule record.
 */
function scheduleOf(
    playlistContentId: string,
    n: number,
    input: Partial<AssignPlaylistContentScheduleDto>,
): ApiPlaylistContentSchedule {
    return {
        playlistContentScheduleId: uid(20, n),
        playlistContentId,
        startDatetime: input.startDatetime ?? ago(5),
        endDatetime: input.endDatetime ?? new Date(Date.now() + 60 * 86400000).toISOString(),
        startTime: input.startTime ?? '00:00:00',
        endTime: input.endTime ?? '23:59:59',
        daysOfWeek: input.daysOfWeek ?? [0, 1, 2, 3, 4, 5, 6],
        isCustomSchedule: input.isCustomSchedule ?? false,
        doNotPlay: input.doNotPlay ?? false,
        metadata:
            input.alternateWeeks || input.repeat || input.contentScheduleId
                ? {
                      alternateWeeks: !!input.alternateWeeks,
                      repeat: input.repeat ?? null,
                      contentScheduleId: input.contentScheduleId ?? null,
                  }
                : null,
        createdAt: ago(5),
        createdBy: ADMIN_ID,
        updatedAt: ago(1),
        updatedBy: ADMIN_ID,
        deletedAt: null,
        deletedBy: '',
    };
}

/** Running counter used to mint ids for runtime-created rows. */
let rowCounter: number = 1000;

/**
 * Builds the base fields of a playlist content row.
 *
 * @param playlistId - Owning playlist.
 * @param playlistContentId - Row id.
 * @param sequence - One-based play order.
 * @param createdAt - Creation timestamp.
 * @returns The row without kind-specific fields.
 */
function baseRow(
    playlistId: string,
    playlistContentId: string,
    sequence: number,
    createdAt: string,
): ApiPlaylistContent {
    return {
        playlistContentId,
        playlistId,
        contentType: 'media',
        contentId: '',
        channelId: '',
        blockId: null,
        sourcePlaylistContentId: '',
        sequence,
        duration: 10,
        isFullscreen: false,
        metadata: null,
        createdAt,
        createdBy: ADMIN_ID,
        updatedAt: createdAt,
        updatedBy: ADMIN_ID,
        deletedAt: null,
        deletedBy: '',
        contents: [],
        block: null,
        schedules: [],
    };
}

/**
 * Builds a media row.
 *
 * @param playlistId - Owning playlist.
 * @param sequence - One-based play order.
 * @param media - Media played by the row.
 * @param id - Row id.
 * @returns The media row.
 */
function mediaRow(
    playlistId: string,
    sequence: number,
    media: ApiContent,
    id: string,
): ApiPlaylistContent {
    return {
        ...baseRow(playlistId, id, sequence, ago(40 - sequence)),
        contentType: 'media',
        contentId: media.contentId,
        duration: media.duration > 0 ? media.duration : 10 + (sequence % 3) * 5,
        isFullscreen: sequence % 4 === 0,
        contents: [media],
    };
}

/**
 * Builds a row for a widget feed. The playlist API has no widget row yet, so the mock stores it
 * as a media row whose content is drawn from the feed (title, thumbnail, kind in metadata).
 *
 * @param playlistId - Owning playlist.
 * @param sequence - One-based play order.
 * @param feedId - Widget feed id.
 * @param id - Row id.
 * @returns The media row standing in for the widget.
 */
function widgetRow(
    playlistId: string,
    sequence: number,
    feedId: string,
    id: string,
): ApiPlaylistContent {
    const feed = findMockWidgetFeed(feedId);
    const now: string = new Date().toISOString();
    const content: ApiContent = {
        ...SEED_MEDIA[0],
        contentId: feedId,
        title: feed?.title ?? 'Widget feed',
        fileName: feed?.title ?? 'Widget feed',
        fileType: 'image/jpeg',
        fileSize: 0,
        duration: 0,
        url: feed?.thumbnailUrl ?? '',
        thumbnail: feed?.thumbnailUrl ?? '',
        ownerId: feed?.dealerId ?? SEED_MEDIA[0].ownerId,
        ownerName: feed?.dealerName ?? SEED_MEDIA[0].ownerName,
        description: feed?.description ?? '',
        metadata: { widgetFeedId: feedId, widgetKind: feed?.kind ?? null },
        createdAt: now,
        updatedAt: now,
    };
    return mediaRow(playlistId, sequence, content, id);
}

/**
 * Whether a row stands in for a widget feed (see {@link widgetRow}).
 *
 * @param row - Playlist row.
 * @returns True when its content carries a widget feed id.
 */
function isWidgetRow(row: ApiPlaylistContent): boolean {
    return (row.contents ?? []).some((content: ApiContent) => !!content.metadata?.['widgetFeedId']);
}

/**
 * Builds a channel row.
 *
 * @param playlistId - Owning playlist.
 * @param sequence - One-based play order.
 * @param channelId - Channel id.
 * @param channelName - Channel display name.
 * @param id - Row id.
 * @returns The channel row.
 */
function channelRow(
    playlistId: string,
    sequence: number,
    channelId: string,
    channelName: string,
    id: string,
): ApiPlaylistContent {
    return {
        ...baseRow(playlistId, id, sequence, ago(40 - sequence)),
        contentType: 'channel',
        channelId,
        duration: 30,
        metadata: { name: channelName },
        contents: [
            {
                channelId,
                channelName,
                title: channelName,
                thumbnailUrl: `https://picsum.photos/seed/${channelId}/480/270`,
                createdByName: ADMIN_NAME,
            } as unknown as ApiContent,
        ],
    };
}

/**
 * Builds the channel record a seeded block plays first.
 *
 * @param entry - The seeded block.
 * @returns The channel, shaped as a row's nested content.
 */
function seedBlockChannel(entry: MockBlockEntry): ApiContent {
    const channelId: string = uid(3, entry.channel);
    return {
        channelId,
        channelName: entry.channelName,
        title: entry.channelName,
        thumbnailUrl: `https://picsum.photos/seed/${channelId}/480/270`,
        createdByName: ADMIN_NAME,
    } as unknown as ApiContent;
}

/**
 * Builds a block row.
 *
 * @param playlistId - Owning playlist.
 * @param sequence - One-based play order.
 * @param blockIndex - Index into the seeded blocks.
 * @param id - Row id.
 * @returns The block row.
 */
function blockRow(
    playlistId: string,
    sequence: number,
    blockIndex: number,
    id: string,
): ApiPlaylistContent {
    const block: ApiBlock = SEED_BLOCKS[blockIndex];
    return {
        ...baseRow(playlistId, id, sequence, ago(40 - sequence)),
        contentType: 'block',
        blockId: block.blockId,
        duration: block.totalDuration,
        metadata: { name: block.blockName },
        contents: [
            seedBlockChannel(BLOCK_SEEDS[blockIndex]),
            ...BLOCK_SEEDS[blockIndex].mediaIndexes.map(
                (mediaIndex: number): ApiContent => SEED_MEDIA[mediaIndex],
            ),
        ],
        block: { blockName: block.blockName, createdByName: block.createdByName ?? null },
    };
}

/** Seeded media that are videos. */
const SEED_VIDEOS: ApiContent[] = SEED_MEDIA.filter((item: ApiContent) =>
    item.fileType.startsWith('video'),
);

/** Seeded playlist content rows, 5 to 10 per playlist; none for a playlist seeded empty. */
const SEED_ROWS: ApiPlaylistContent[] = SEED_PLAYLISTS.flatMap(
    (playlist: ApiPlaylist, playlistIndex: number): ApiPlaylistContent[] => {
        if (PLAYLIST_SEEDS[playlistIndex].isEmpty) return [];
        const rows: ApiPlaylistContent[] = [];
        const mediaCount: number = 4 + (playlistIndex % 4);
        for (let i = 0; i < mediaCount; i++) {
            const media: ApiContent =
                i % 2 === 0
                    ? SEED_VIDEOS[(playlistIndex + i) % SEED_VIDEOS.length]
                    : SEED_MEDIA[(playlistIndex * 3 + i) % SEED_MEDIA.length];
            rows.push(
                mediaRow(
                    playlist.playlistId,
                    rows.length + 1,
                    media,
                    uid(11, playlistIndex * 100 + rows.length + 1),
                ),
            );
        }
        if (playlistIndex % 2 === 0) {
            rows.push(
                blockRow(
                    playlist.playlistId,
                    rows.length + 1,
                    playlistIndex % SEED_BLOCKS.length,
                    uid(11, playlistIndex * 100 + rows.length + 1),
                ),
            );
        }
        if (playlistIndex % 5 === 0) {
            rows.push(
                channelRow(
                    playlist.playlistId,
                    rows.length + 1,
                    uid(21, playlistIndex + 1),
                    'Local News Channel',
                    uid(11, playlistIndex * 100 + rows.length + 1),
                ),
            );
        }
        rows[1].schedules = [
            scheduleOf(rows[1].playlistContentId, playlistIndex * 10 + 1, {
                isCustomSchedule: true,
                startTime: '08:00:00',
                endTime: '17:00:00',
                daysOfWeek: [1, 2, 3, 4, 5],
            }),
        ];
        rows[0].schedules = [scheduleOf(rows[0].playlistContentId, playlistIndex * 10 + 2, {})];
        const dayMs: number = 86400000;
        const variedSchedules: Partial<AssignPlaylistContentScheduleDto>[] = [
            {
                isCustomSchedule: true,
                startDatetime: new Date(Date.now() + 7 * dayMs).toISOString(),
                endDatetime: new Date(Date.now() + 40 * dayMs).toISOString(),
            },
            {
                isCustomSchedule: true,
                startDatetime: new Date(Date.now() - 40 * dayMs).toISOString(),
                endDatetime: new Date(Date.now() - 10 * dayMs).toISOString(),
            },
            { doNotPlay: true },
        ];
        variedSchedules.forEach((input, index) => {
            const row: ApiPlaylistContent | undefined = rows[index + 2];
            if (row) {
                row.schedules = [
                    scheduleOf(row.playlistContentId, playlistIndex * 10 + 3 + index, input),
                ];
            }
        });
        return rows;
    },
);

/** Ids of the seeded playlists that hold contents, for screens to play. */
export const MOCK_POPULATED_PLAYLIST_IDS: string[] = SEED_PLAYLISTS.filter(
    (_playlist: ApiPlaylist, index: number) => !PLAYLIST_SEEDS[index].isEmpty,
).map((playlist: ApiPlaylist) => playlist.playlistId);

/** Ids of the seeded playlists that hold no contents, for screens that show an empty zone. */
export const MOCK_EMPTY_PLAYLIST_IDS: string[] = SEED_PLAYLISTS.filter(
    (_playlist: ApiPlaylist, index: number) => !!PLAYLIST_SEEDS[index].isEmpty,
).map((playlist: ApiPlaylist) => playlist.playlistId);

/** The seeded templates the Templates page lists, with their zones. */
export const MOCK_SEED_TEMPLATES: ApiTemplate[] = SEED_TEMPLATES;

/** In-memory media contents. */
const mediaStore: MockStore<ApiContent> = createStore<ApiContent>(SEED_MEDIA, 'contentId');

/** In-memory playlists. */
const playlistStore: MockStore<ApiPlaylist> = createStore<ApiPlaylist>(
    SEED_PLAYLISTS,
    'playlistId',
);

/** In-memory playlist content rows. */
const rowStore: MockStore<ApiPlaylistContent> = createStore<ApiPlaylistContent>(
    SEED_ROWS,
    'playlistContentId',
);

/** In-memory blocks. */
const blockStore: MockStore<ApiBlock> = createStore<ApiBlock>(SEED_BLOCKS, 'blockId');

/** In-memory block entries. */
const blockContentStore: MockStore<ApiBlockContent> = createStore<ApiBlockContent>(
    SEED_BLOCK_CONTENTS,
    'blockContentId',
);

/** In-memory templates. */
const templateStore: MockStore<ApiTemplate> = createStore<ApiTemplate>(
    SEED_TEMPLATES,
    'templateId',
);

/** Seeded Play Where rules: every row whitelists every license of its playlist. */
const SEED_RULES: ApiPlaylistContentLicense[] = SEED_ROWS.flatMap(
    (row: ApiPlaylistContent): ApiPlaylistContentLicense[] => {
        const playlist: ApiPlaylist | undefined = SEED_PLAYLISTS.find(
            (item: ApiPlaylist) => item.playlistId === row.playlistId,
        );
        return (playlist?.assignedLicenses ?? []).map(
            (licenseId: string, index: number): ApiPlaylistContentLicense => ({
                playlistContentLicenseId: uid(
                    12,
                    Number(row.playlistContentId.slice(-5)) * 100 + index,
                ),
                playlistContentId: row.playlistContentId,
                licenseId,
                isWhitelisted: true,
                metadata: null,
                createdAt: ago(20),
                createdBy: ADMIN_ID,
                updatedAt: ago(5),
                updatedBy: ADMIN_ID,
                deletedAt: null,
                deletedBy: null,
            }),
        );
    },
);

/** In-memory Play Where rules. */
const ruleStore: MockStore<ApiPlaylistContentLicense> = createStore<ApiPlaylistContentLicense>(
    SEED_RULES,
    'playlistContentLicenseId',
);

/**
 * Lists the active rows of a playlist in play order.
 *
 * @param playlistId - Playlist id.
 * @returns The active rows sorted by sequence.
 */
function rowsOf(playlistId: string): ApiPlaylistContent[] {
    return rowStore
        .all()
        .filter((row: ApiPlaylistContent) => row.playlistId === playlistId && !row.deletedAt)
        .sort((a: ApiPlaylistContent, b: ApiPlaylistContent) => a.sequence - b.sequence);
}

/** What a license's Content tab shows: its screen's template and what each zone plays. */
export interface MockLicenseContentPlan {
    /** Name of the template the license's screen is laid out with. */
    templateName: string;
    /** The playlist each zone plays; empty for a license that has no content yet. */
    zones: { zone: string; playlistId: string; playlistName: string }[];
    /** Items across the zone playlists. */
    assetCount: number;
    /** Play time in seconds across the zone playlists. */
    durationSeconds: number;
}

/** Names, template and sample picture seed of every demo screen. */
const DEMO_SCREEN_SEEDS: {
    name: string;
    templateIndex: number;
    background?: 'wood' | 'stone';
}[] = [
    { name: 'Restaurant Menu', templateIndex: 4, background: 'wood' },
    { name: 'Tech Store', templateIndex: 2 },
    { name: 'Car Dealership', templateIndex: 1, background: 'stone' },
    { name: 'Gym and Fitness', templateIndex: 3 },
    { name: 'Coffee Shop', templateIndex: 2, background: 'wood' },
    { name: 'Retail Sale', templateIndex: 1 },
    { name: 'Salon and Spa', templateIndex: 0, background: 'stone' },
    { name: 'Clinic Waiting Room', templateIndex: 4 },
];

/** Share of the screen width and height kept as a frame around the zones of a screen with a background. */
const DEMO_FRAME = { x: 0.012, y: 0.021 };

/**
 * Builds a seamless wood or stone texture as an image data address.
 *
 * @param kind - Texture to draw.
 * @returns The texture as a data address.
 */
function demoTexture(kind: 'wood' | 'stone'): string {
    const wood: boolean = kind === 'wood';
    const svg: string = `<svg xmlns="http://www.w3.org/2000/svg" width="640" height="360"><filter id="f" x="0" y="0" width="100%" height="100%"><feTurbulence type="fractalNoise" baseFrequency="${
        wood ? '0.004 0.18' : '0.025'
    }" numOctaves="${wood ? 3 : 5}" seed="${wood ? 4 : 11}"/><feColorMatrix type="matrix" values="${
        wood
            ? '0 0 0 0 0.55  0 0 0 0 0.36  0 0 0 0 0.18  0.9 0.9 0.9 0 -0.55'
            : '0 0 0 0 0.52  0 0 0 0 0.52  0 0 0 0 0.54  0.8 0.8 0.8 0 -0.3'
    }"/></filter><rect width="640" height="360" fill="${
        wood ? '#b8803f' : '#9a9a9e'
    }"/><rect width="640" height="360" filter="url(#f)"/></svg>`;
    return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}

/** Kinds the sample content of a demo screen cycles through. */
const DEMO_CONTENT_TYPES: DemoScreenContentType[] = ['image', 'video', 'widget', 'image', 'video'];

/** A demo screen together with the playlist each of its zones plays. */
export interface MockDemoScreen extends ApiDemoScreen {
    /** The playlist each zone plays once a license uses the demo screen. */
    plan: MockLicenseContentPlan['zones'];
}

/**
 * Builds the sample content shown in a demo screen zone.
 *
 * @param demoIndex - Position of the demo screen.
 * @param zoneIndex - Position of the zone in its template.
 * @returns Eight sample contents.
 */
function demoContents(demoIndex: number, zoneIndex: number): ApiDemoScreenContent[] {
    return Array.from({ length: 8 }, (_, i: number): ApiDemoScreenContent => {
        const media = MEDIA_SEED[(demoIndex * 3 + zoneIndex * 5 + i) % MEDIA_SEED.length];
        return {
            name: media.kind === 'video' ? `${media.title}.mp4` : `${media.title}.jpg`,
            type: DEMO_CONTENT_TYPES[i % DEMO_CONTENT_TYPES.length],
            thumbnailUrl: `https://picsum.photos/seed/demo-${demoIndex}-${zoneIndex}-${i}/320/180`,
        };
    });
}

/** Demo screens a license can use until a real screen and playlist are assigned. */
export const MOCK_DEMO_SCREENS: MockDemoScreen[] = DEMO_SCREEN_SEEDS.map(
    (seed, index: number): MockDemoScreen => {
        const template: ApiTemplate = SEED_TEMPLATES[seed.templateIndex];
        const isBackground = (zone: ApiTemplateZoneRecord): boolean =>
            zone.name.trim().toLowerCase() === 'background';
        const content: ApiTemplateZoneRecord[] = (template.zones as ApiTemplateZoneRecord[])
            .filter((zone: ApiTemplateZoneRecord) => !isBackground(zone))
            .map((zone: ApiTemplateZoneRecord) =>
                seed.background
                    ? {
                          ...zone,
                          xPos: zone.xPos * (1 - 2 * DEMO_FRAME.x) + 1920 * DEMO_FRAME.x,
                          yPos: zone.yPos * (1 - 2 * DEMO_FRAME.y) + 1080 * DEMO_FRAME.y,
                          width: zone.width * (1 - 2 * DEMO_FRAME.x),
                          height: zone.height * (1 - 2 * DEMO_FRAME.y),
                      }
                    : zone,
            );
        const backgroundZone: ApiTemplateZoneRecord = {
            name: 'Background',
            xPos: 0,
            yPos: 0,
            width: 1920,
            height: 1080,
            order: 0,
            background: '#b8803f',
        } as ApiTemplateZoneRecord;
        const ordered: ApiTemplateZoneRecord[] = [
            ...(seed.background ? [backgroundZone] : []),
            ...content,
        ].sort((a, b) => a.order - b.order);
        const playlists: ApiPlaylist[] = SEED_PLAYLISTS.filter(
            (_playlist: ApiPlaylist, i: number) => !PLAYLIST_SEEDS[i].isEmpty,
        );
        const zones: ApiDemoScreenZone[] = ordered.map(
            (zone: ApiTemplateZoneRecord, zoneIndex: number): ApiDemoScreenZone => ({
                name: zone.name,
                xPos: zone.xPos,
                yPos: zone.yPos,
                width: zone.width,
                height: zone.height,
                order: zone.order,
                background: zone.background ?? '#4a6fa5',
                contents:
                    seed.background && isBackground(zone)
                        ? [
                              {
                                  name: `${seed.background}-texture.jpg`,
                                  type: 'image',
                                  thumbnailUrl: demoTexture(seed.background),
                              },
                          ]
                        : demoContents(index, zoneIndex),
            }),
        );
        return {
            demoScreenId: uid(17, index + 1),
            name: seed.name,
            description: `This screen will be used for the ${seed.name}.`,
            thumbnailUrl: `https://picsum.photos/seed/demo-screen-${index}/640/360`,
            templateName: template.name,
            zones,
            plan: ordered.map((zone: ApiTemplateZoneRecord, zoneIndex: number) => {
                const playlist: ApiPlaylist = playlists[(index + zoneIndex) % playlists.length];
                return {
                    zone: zone.name,
                    playlistId: playlist.playlistId,
                    playlistName: playlist.playlistName,
                };
            }),
        };
    },
);

/** Demo screen each license uses, keyed by license id. */
const DEMO_ASSIGNMENTS: Map<string, string> = new Map();

/**
 * Gives a license a demo screen.
 *
 * @param licenseId - License id.
 * @param demoScreenId - Demo screen id.
 * @returns The demo screen, or null when the id is unknown.
 */
export function assignDemoScreen(licenseId: string, demoScreenId: string): MockDemoScreen | null {
    const demo: MockDemoScreen | undefined = MOCK_DEMO_SCREENS.find(
        (item: MockDemoScreen) => item.demoScreenId === demoScreenId,
    );
    if (!demo) return null;
    DEMO_ASSIGNMENTS.set(licenseId, demoScreenId);
    return demo;
}

/**
 * Finds the demo screen a license uses.
 *
 * @param licenseId - License id.
 * @returns The demo screen, or null when the license has none.
 */
export function demoScreenOf(licenseId: string): MockDemoScreen | null {
    const id: string | undefined = DEMO_ASSIGNMENTS.get(licenseId);
    return MOCK_DEMO_SCREENS.find((item: MockDemoScreen) => item.demoScreenId === id) ?? null;
}

/**
 * Works out the content a license plays, from its screen and the playlists of the screen's dealer.
 *
 * @remarks Every fourth license is new: its screen has a template but no playlist yet, so the
 * Content tab shows its empty state. The rest play a playlist in every zone of the template.
 *
 * @param licenseId - Id of a license from the devices mock; the trailing number picks the seeded screen.
 * @returns The plan, or null when the license has no seeded screen.
 */
export function licenseContentPlan(licenseId: string): MockLicenseContentPlan | null {
    const demo: MockDemoScreen | null = demoScreenOf(licenseId);
    if (demo) {
        const demoRows: ApiPlaylistContent[] = demo.plan.flatMap((item) => rowsOf(item.playlistId));
        return {
            templateName: demo.templateName,
            zones: demo.plan,
            assetCount: demoRows.length,
            durationSeconds: demoRows.reduce(
                (sum: number, row: ApiPlaylistContent) => sum + row.duration,
                0,
            ),
        };
    }

    const n: number = Number(licenseId.slice(-12));
    if (!Number.isInteger(n) || n < 1) return null;

    const licenseIndex: number = (n - 1) % LICENSES.length;
    const screen: MockScreen | undefined = SCREENS.find((item: MockScreen) =>
        item.licenseIndexes.includes(licenseIndex),
    );
    if (!screen) return null;

    const template: ApiTemplate = SEED_TEMPLATES[screen.templateIndex];
    const isNew: boolean = n % 4 === 0;
    const dealerIndex: number = HOSTS[screen.hostIndex].dealerIndex;
    const dealerPlaylists: ApiPlaylist[] = SEED_PLAYLISTS.filter(
        (_playlist: ApiPlaylist, index: number) =>
            PLAYLIST_SEEDS[index].dealerIndex === dealerIndex && !PLAYLIST_SEEDS[index].isEmpty,
    );
    const zones: MockLicenseContentPlan['zones'] = isNew
        ? []
        : [...template.zones]
              .sort((a, b) => a.order - b.order)
              .map((zone, index: number) => {
                  const playlist: ApiPlaylist =
                      dealerPlaylists[(n + index) % dealerPlaylists.length];
                  return {
                      zone: zone.name,
                      playlistId: playlist.playlistId,
                      playlistName: playlist.playlistName,
                  };
              });
    const rows: ApiPlaylistContent[] = zones.flatMap((item) => rowsOf(item.playlistId));

    return {
        templateName: template.name,
        zones,
        assetCount: rows.length,
        durationSeconds: rows.reduce(
            (sum: number, row: ApiPlaylistContent) => sum + row.duration,
            0,
        ),
    };
}

/**
 * Renumbers a playlist's active rows so their sequences are contiguous.
 *
 * @param playlistId - Playlist id.
 */
function resequence(playlistId: string): void {
    rowsOf(playlistId).forEach((row: ApiPlaylistContent, index: number) => {
        if (row.sequence !== index + 1)
            rowStore.update(row.playlistContentId, { sequence: index + 1 });
    });
}

/**
 * Returns a playlist with its live content counter.
 *
 * @param playlist - Stored playlist.
 * @returns The playlist with `totalContent` filled.
 */
function withTotals(playlist: ApiPlaylist): ApiPlaylist {
    return { ...playlist, totalContent: rowsOf(playlist.playlistId).length };
}

/**
 * Reads the signed-in user's id when that user is a dealer.
 *
 * @returns The dealer's user id, or null for any other role or no session.
 */
function signedInDealerId(): string | null {
    try {
        const raw: string | null = sessionStorage.getItem('ntv_user_traits');
        const data = raw
            ? (JSON.parse(raw) as { data?: { roleName?: string; userId?: string } }).data
            : null;
        const isDealer: boolean = data?.roleName === 'Dealer' || data?.roleName === 'Dealer Admin';
        return isDealer ? (data?.userId ?? null) : null;
    } catch {
        return null;
    }
}

/**
 * Returns every non-deleted playlist with live counters, scoped to the signed-in dealer.
 *
 * @returns The playlists.
 */
function activePlaylists(): ApiPlaylist[] {
    const dealerId: string | null = signedInDealerId();
    return playlistStore
        .all()
        .filter(
            (playlist: ApiPlaylist) =>
                !playlist.deletedAt && (!dealerId || playlist.ownerId === dealerId),
        )
        .map(withTotals);
}

/**
 * Returns a playlist with all its active rows.
 *
 * @param playlistId - Playlist id.
 * @returns The detailed playlist, or undefined when missing.
 */
function playlistDetail(playlistId: string): ApiSinglePlaylist | undefined {
    const playlist: ApiPlaylist | undefined = playlistStore.get(playlistId);
    if (!playlist || playlist.deletedAt) return undefined;
    return { ...withTotals(playlist), playlistContents: rowsOf(playlistId) };
}

/**
 * Resolves the screens assigned to a playlist: every screen of a host owned by the playlist's dealer.
 *
 * @param playlistId - Playlist id.
 * @returns The assigned screens as API screens.
 */
function screensOfPlaylist(playlistId: string): ApiPlaylistScreen[] {
    const playlist: ApiPlaylist | undefined = playlistStore.get(playlistId);
    if (!playlist) return [];
    const dealerIndex: number = DEALERS.findIndex(
        (dealer: MockDealer) => dealer.dealerId === playlist.ownerId,
    );
    return screensOfDealer(dealerIndex).map((screen: MockScreen): ApiPlaylistScreen => {
        const host: MockHost = HOSTS[screen.hostIndex];
        const dealer: MockDealer = DEALERS[host.dealerIndex];
        return {
            screenId: screen.screenId,
            screenName: screen.screenName,
            hostLocationId: host.hostLocationId,
            hostLocationName: host.hostLocationName,
            templateId: SEED_TEMPLATES[screen.templateIndex].templateId,
            templateName: SEED_TEMPLATES[screen.templateIndex].name,
            ownerId: dealer.dealerId,
            ownerName: dealer.businessName,
            screenTypeId: screen.screenTypeId,
            screenTypeName: screen.screenTypeName,
            createdByName: ADMIN_NAME,
            licenses: screen.licenseIndexes.map((licenseIndex: number) => ({
                licenseId: LICENSES[licenseIndex].licenseId,
                licenseKey: LICENSES[licenseIndex].licenseKey,
                alias: LICENSES[licenseIndex].alias,
                isActivated: LICENSES[licenseIndex].isActivated,
            })),
        };
    });
}

/**
 * Groups screens by host location.
 *
 * @param screens - Screens to group.
 * @returns The hosts with their screens.
 */
function groupByHost(screens: ApiPlaylistScreen[]): ApiPlaylistHost[] {
    const hosts: Map<string, ApiPlaylistHost> = new Map<string, ApiPlaylistHost>();
    screens.forEach((screen: ApiPlaylistScreen) => {
        const host: ApiPlaylistHost = hosts.get(screen.hostLocationId) ?? {
            hostLocationId: screen.hostLocationId,
            hostLocationName: screen.hostLocationName ?? '—',
            licenseCount: 0,
            screens: [],
        };
        host.screens.push(screen);
        host.licenseCount = new Set(
            host.screens.flatMap((item: ApiPlaylistScreen) =>
                item.licenses.map((license) => license.licenseId),
            ),
        ).size;
        hosts.set(screen.hostLocationId, host);
    });
    return [...hosts.values()];
}

/**
 * Tests whether a screen matches a search keyword.
 *
 * @param screen - Screen to test.
 * @param term - Lower-cased keyword.
 * @returns True when the screen or one of its licenses matches.
 */
function screenMatches(screen: ApiPlaylistScreen, term: string): boolean {
    return [
        screen.screenName,
        screen.hostLocationName ?? '',
        ...screen.licenses.flatMap((license) => [license.licenseKey, license.alias ?? '']),
    ].some((text: string) => text.toLowerCase().includes(term));
}

/**
 * Converts an assign-style schedule body into stored schedule records.
 *
 * @param playlistContentId - Owning row id.
 * @param schedule - The schedule entries from the request.
 * @returns The schedule records.
 */
function schedulesFromDto(
    playlistContentId: string,
    schedule: AssignPlaylistContentScheduleDto[] | undefined,
): ApiPlaylistContentSchedule[] {
    return (schedule ?? []).map((entry: AssignPlaylistContentScheduleDto) =>
        scheduleOf(playlistContentId, ++rowCounter, entry),
    );
}

/**
 * Replaces the Play Where rules of a row.
 *
 * @param playlistContentId - Row id.
 * @param licenseIds - Licenses the row is whitelisted on.
 */
function setRules(playlistContentId: string, licenseIds: string[]): void {
    ruleStore
        .all()
        .filter((rule: ApiPlaylistContentLicense) => rule.playlistContentId === playlistContentId)
        .forEach((rule: ApiPlaylistContentLicense) =>
            ruleStore.remove(rule.playlistContentLicenseId),
        );
    licenseIds.forEach((licenseId: string) => {
        ruleStore.create({
            playlistContentLicenseId: makeId(),
            playlistContentId,
            licenseId,
            isWhitelisted: true,
            metadata: null,
            createdAt: new Date().toISOString(),
            createdBy: ADMIN_ID,
            updatedAt: new Date().toISOString(),
            updatedBy: ADMIN_ID,
            deletedAt: null,
            deletedBy: null,
        });
    });
}

/**
 * Creates a new block with its entries.
 *
 * @param name - Block name.
 * @param dealerId - Owning dealer.
 * @param entries - Entries in play order.
 * @param metadata - Freeform metadata.
 * @returns The created block.
 */
function createBlock(
    name: string,
    dealerId: string,
    entries: AssignPlaylistContentItemDto[],
    metadata: Record<string, unknown> | null,
): ApiBlock {
    const block: ApiBlock = blockStore.create({
        blockName: name,
        createdByName: ADMIN_NAME,
        dealerId,
        metadata,
        createdAt: new Date().toISOString(),
        createdBy: ADMIN_ID,
        updatedAt: new Date().toISOString(),
        updatedBy: ADMIN_ID,
        deletedAt: null,
        deletedBy: null,
        totalContent: 0,
        totalDuration: 0,
    });
    replaceBlockEntries(block.blockId, entries);
    return blockStore.get(block.blockId) as ApiBlock;
}

/**
 * Replaces a block's saved entries and refreshes its totals.
 *
 * @param blockId - Block id.
 * @param entries - Entries in play order.
 */
function replaceBlockEntries(blockId: string, entries: AssignPlaylistContentItemDto[]): void {
    blockContentStore
        .all()
        .filter((entry: ApiBlockContent) => entry.blockId === blockId)
        .forEach((entry: ApiBlockContent) => blockContentStore.remove(entry.blockContentId));
    entries.forEach((entry: AssignPlaylistContentItemDto, index: number) => {
        blockContentStore.create({
            blockContentId: makeId(),
            blockId,
            contentType: entry.contentType,
            contentId: entry.contentType === 'media' ? entry.id : null,
            channelId: entry.contentType === 'channel' ? entry.id : null,
            sequence: index + 1,
            duration: entry.duration ?? 10,
        });
    });
    blockStore.update(blockId, {
        totalContent: entries.length,
        totalDuration: entries.reduce((sum: number, entry) => sum + (entry.duration ?? 10), 0),
        updatedAt: new Date().toISOString(),
    });
}

/**
 * Resolves the media or channel records of block entries for a playlist row.
 *
 * @param entries - Entries in play order.
 * @returns The records the row nests under `contents`.
 */
function entriesToContents(entries: AssignPlaylistContentItemDto[]): ApiContent[] {
    return entries.map((entry: AssignPlaylistContentItemDto): ApiContent => {
        if (entry.contentType === 'media') {
            return mediaStore.get(entry.id) ?? { ...SEED_MEDIA[0], contentId: entry.id };
        }
        return {
            channelId: entry.id,
            channelName: 'Local News Channel',
            title: 'Local News Channel',
            thumbnailUrl: `https://picsum.photos/seed/${entry.id}/480/270`,
        } as unknown as ApiContent;
    });
}

/**
 * Builds the block shape returned by the blocks endpoints, with the playlists it is assigned to.
 *
 * @param block - Stored block.
 * @param detailed - Whether to nest each playlist's entries and licenses, as `GET /api/blocks/:id` does.
 * @returns The block with dealer and playlists nested.
 */
function blockView(block: ApiBlock, detailed: boolean): ApiBlock {
    const dealer: MockDealer | undefined = DEALERS.find(
        (item: MockDealer) => item.dealerId === block.dealerId,
    );
    const rows: ApiPlaylistContent[] = rowStore
        .all()
        .filter((row: ApiPlaylistContent) => row.blockId === block.blockId && !row.deletedAt);
    const playlists: ApiBlockPlaylist[] = rows
        .map((row: ApiPlaylistContent): ApiBlockPlaylist | null => {
            const playlist: ApiPlaylist | undefined = playlistStore.get(row.playlistId);
            if (!playlist || playlist.deletedAt) return null;
            return {
                playlistId: playlist.playlistId,
                playlistName: playlist.playlistName,
                description: playlist.description,
                totalContent: rowsOf(playlist.playlistId).length,
                ...(detailed
                    ? { playlistContents: [row], assignedLicenses: playlist.assignedLicenses }
                    : {}),
            };
        })
        .filter((item: ApiBlockPlaylist | null): item is ApiBlockPlaylist => item !== null);
    return {
        ...block,
        dealer: dealer
            ? {
                  userId: dealer.dealerId,
                  username: dealer.alias.toLowerCase().replace(/\s+/g, '.'),
                  firstName: dealer.firstName,
                  lastName: dealer.lastName,
                  emailAddress: dealer.emailAddress,
                  clientInformation: {
                      clientInformationId: uid(17, Number(dealer.dealerId.slice(-3))),
                      businessName: dealer.businessName,
                      alias: dealer.alias,
                  },
              }
            : null,
        playlists,
    };
}

/**
 * Builds the one-row-per-host Play Where choices of a playlist item.
 *
 * @param playlistId - Playlist id.
 * @param selected - License ids the item is whitelisted on.
 * @returns The host groups.
 */
function settingsHosts(playlistId: string, selected: string[]): ApiPlaylistContentSettingsHost[] {
    return groupByHost(screensOfPlaylist(playlistId)).map(
        (host: ApiPlaylistHost): ApiPlaylistContentSettingsHost => {
            const licenses = host.screens.flatMap((screen: ApiPlaylistScreen) =>
                screen.licenses.map((license) => ({
                    licenseId: license.licenseId,
                    alias: license.alias ?? null,
                    selected: selected.includes(license.licenseId),
                    active: !!license.isActivated,
                })),
            );
            return {
                hostLocationId: host.hostLocationId,
                hostName: host.hostLocationName,
                selected: licenses.some((license) => license.selected),
                activeCount: licenses.filter((license) => license.active).length,
                inactiveCount: licenses.filter((license) => !license.active).length,
                licenses: licenses.map((license) => ({
                    licenseId: license.licenseId,
                    alias: license.alias,
                    selected: license.selected,
                })),
            };
        },
    );
}

/**
 * Applies the shared settings fields of an update body to a row.
 *
 * @param row - Row to update.
 * @param body - Fields to change.
 * @returns The updated row.
 */
function applySettings(
    row: ApiPlaylistContent,
    body:
        | UpdatePlaylistContentSettingsDto
        | EditPlaylistContentDto
        | BulkUpdatePlaylistContentSettingsDto,
): ApiPlaylistContent {
    const patch: Partial<ApiPlaylistContent> = {
        updatedAt: new Date().toISOString(),
        updatedBy: ADMIN_ID,
    };
    if (body.duration !== undefined) patch.duration = body.duration;
    if (body.isFullscreen !== undefined) patch.isFullscreen = body.isFullscreen;
    if (body.schedule) patch.schedules = schedulesFromDto(row.playlistContentId, [body.schedule]);
    const licenseIds: string[] | undefined = body.licenseIds;
    if (licenseIds) setRules(row.playlistContentId, licenseIds);
    return rowStore.update(row.playlistContentId, patch) ?? row;
}

/**
 * Appends contents to a playlist from an assign request.
 *
 * @param playlistId - Playlist id.
 * @param body - Assign request.
 */
function assignContents(playlistId: string, body: AssignContentsToPlaylistDto): void {
    const playlist: ApiPlaylist | undefined = playlistStore.get(playlistId);
    const licenseIds: string[] = body.licenses ?? playlist?.assignedLicenses ?? [];
    (body.contentIds ?? []).forEach(
        (item: AssignPlaylistContentItemDto | AssignPlaylistBlockDto) => {
            const id: string = uid(11, ++rowCounter);
            const sequence: number = rowsOf(playlistId).length + 1;
            const now: string = new Date().toISOString();
            let row: ApiPlaylistContent;
            if (item.contentType === 'block') {
                const blockItem: AssignPlaylistBlockDto = item;
                const block: ApiBlock = blockItem.id
                    ? (blockStore.get(blockItem.id) ?? SEED_BLOCKS[0])
                    : createBlock(
                          blockItem.blockName ?? 'Untitled Block',
                          playlist?.ownerId ?? DEALERS[0].dealerId,
                          blockItem.contents ?? [],
                          blockItem.metadata ?? null,
                      );
                const entries: ApiBlockContent[] = blockContentStore
                    .all()
                    .filter((entry: ApiBlockContent) => entry.blockId === block.blockId)
                    .sort((a: ApiBlockContent, b: ApiBlockContent) => a.sequence - b.sequence);
                row = {
                    ...baseRow(playlistId, id, sequence, now),
                    contentType: 'block',
                    blockId: block.blockId,
                    duration: block.totalDuration,
                    metadata: { name: block.blockName },
                    contents: entriesToContents(
                        entries.map((entry: ApiBlockContent): AssignPlaylistContentItemDto => ({
                            id: (entry.contentId ?? entry.channelId) as string,
                            contentType: entry.contentType === 'channel' ? 'channel' : 'media',
                            duration: entry.duration ?? undefined,
                        })),
                    ),
                    block: { blockName: block.blockName, createdByName: ADMIN_NAME },
                };
            } else if (item.contentType === 'channel') {
                row = channelRow(playlistId, sequence, item.id, 'Local News Channel', id);
            } else if (item.contentType === 'widget') {
                row = widgetRow(playlistId, sequence, item.id, id);
                if (item.duration) row.duration = item.duration;
            } else {
                const media: ApiContent = mediaStore.get(item.id) ?? SEED_MEDIA[0];
                row = mediaRow(playlistId, sequence, media, id);
                if (item.duration) row.duration = item.duration;
            }
            row.isFullscreen = body.isFullscreen ?? false;
            row.schedules = schedulesFromDto(id, body.schedule);
            rowStore.create(row);
            setRules(id, licenseIds);
        },
    );
}

/**
 * Parses a JSON string into an object, falling back to an empty object.
 *
 * @param raw - JSON text.
 * @returns The parsed metadata.
 */
function parseMetadata(raw: unknown): Record<string, unknown> {
    if (typeof raw !== 'string') return (raw as Record<string, unknown> | null) ?? {};
    try {
        return JSON.parse(raw) as Record<string, unknown>;
    } catch {
        return {};
    }
}

/**
 * Builds a placeholder workbook blob for export endpoints.
 *
 * @returns An XLSX-typed blob.
 */
function exportBlob(): Blob {
    return new Blob(['mock export'], {
        type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    });
}

/**
 * Builds the contents response of a playlist, applying the contents query.
 *
 * @param req - The request.
 * @returns The playlist with a page of contents, or null when the playlist is missing.
 */
function playlistContentsResponse(req: MockRequest): unknown {
    const detail: ApiSinglePlaylist | undefined = playlistDetail(req.params['id']);
    if (!detail) return { statusCode: 404, message: 'Playlist not found' };
    const filters: Record<string, unknown> = { ...(req.filters ?? {}) };
    const fileTypeFilter = filters['playlistContents.contents.fileType'] as
        { _in?: string[] } | undefined;
    delete filters['playlistContents.contents.fileType'];
    const statusFilter = filters['scheduleStatus'] as { _eq?: string } | undefined;
    delete filters['scheduleStatus'];
    let rows: ApiPlaylistContent[] = detail.playlistContents;
    if (statusFilter?._eq) {
        const now: Date = new Date();
        rows = rows.filter(
            (row: ApiPlaylistContent) =>
                getScheduleTone(row.schedules[0], now) === statusFilter._eq,
        );
    }
    const contentTypeFilter = filters['contentType'] as { _eq?: string } | undefined;
    if (contentTypeFilter?._eq === 'widget') {
        delete filters['contentType'];
        rows = rows.filter(isWidgetRow);
    } else if (contentTypeFilter?._eq === 'media') {
        rows = rows.filter((row: ApiPlaylistContent) => !isWidgetRow(row));
    }
    if (fileTypeFilter?._in) {
        const allowed: string[] = fileTypeFilter._in;
        rows = rows.filter((row: ApiPlaylistContent) =>
            row.contents.some((content: ApiContent) => allowed.includes(content.fileType)),
        );
    }
    const page = query<ApiPlaylistContent>(rows, { ...req, filters: filters as QueryFilter }, [
        'contents.0.title',
        'block.blockName',
        'metadata.name',
    ]);
    return { data: { ...detail, playlistContents: page.data }, meta: page.meta };
}

/**
 * Builds the preview zones of one screen for a playlist.
 *
 * @param playlistId - Playlist id.
 * @param screenId - Screen id.
 * @returns The preview zones.
 */
function previewZones(playlistId: string, screenId: string): ApiPlaylistScreenPreviewZone[] {
    const screen: MockScreen =
        SCREENS.find((item: MockScreen) => item.screenId === screenId) ?? SCREENS[0];
    const playlist: ApiPlaylist | undefined = playlistStore.get(playlistId);
    const templateRecord: ApiTemplate =
        templateStore.get(SEED_TEMPLATES[screen.templateIndex].templateId) ?? SEED_TEMPLATES[0];
    return templateRecord.zones.map((item): ApiPlaylistScreenPreviewZone => {
        const plays: boolean = item.isMainZone;
        return {
            templateZoneId: item.templateZoneId,
            name: item.name,
            xPos: item.xPos,
            yPos: item.yPos,
            width: item.width,
            height: item.height,
            background: item.background,
            order: item.order,
            playlistId: plays ? playlistId : null,
            playlistName: plays ? (playlist?.playlistName ?? null) : null,
            contents: plays ? rowsOf(playlistId) : [],
        };
    });
}

/** What the mock remembers of a license's latest push. */
interface MockPushRecord {
    startedAt: number;
    isRetry: boolean;
}

/** Latest push per license; a license plays the same push in every playlist it belongs to. */
const PUSH_RECORDS: Map<string, MockPushRecord> = new Map<string, MockPushRecord>();

/** Milliseconds a pushed license waits before its device starts updating. */
const PUSH_PENDING_MS: number = 1500;

/** Milliseconds a device spends updating before it reports its outcome. */
const PUSH_UPDATING_MS: number = 4500;

[0, 1].forEach((dealerIndex: number): void => {
    screensOfDealer(dealerIndex).forEach((screen: MockScreen): void => {
        screen.licenseIndexes.forEach((licenseIndex: number): void => {
            PUSH_RECORDS.set(LICENSES[licenseIndex].licenseId, {
                startedAt: Date.now() - 20 * 60000,
                isRetry: false,
            });
        });
    });
});

/**
 * Remembers a push to licenses, as `POST /api/device-control` does for `updateContent`.
 *
 * @param licenseIds - Licenses the push was dispatched to.
 */
export function recordPushRun(licenseIds: string[]): void {
    const startedAt: number = Date.now();
    licenseIds.forEach((licenseId: string): void => {
        PUSH_RECORDS.set(licenseId, { startedAt, isRetry: false });
    });
}

/**
 * Builds the Push Status row of one license from its latest push and how long ago it started.
 *
 * @param screen - Screen the license drives.
 * @param license - The license.
 * @param position - Position of the license among the playlist's licenses, which decides which
 * ones are offline or fail.
 * @returns The license row.
 */
function pushLicenseOf(
    screen: ApiPlaylistScreen,
    license: ApiPlaylistScreenLicense,
    position: number,
): ApiPlaylistPushLicense {
    const record: MockPushRecord | undefined = PUSH_RECORDS.get(license.licenseId);
    const row: ApiPlaylistPushLicense = {
        licenseId: license.licenseId,
        licenseKey: license.licenseKey,
        licenseAlias: license.alias ?? null,
        screenId: screen.screenId,
        screenName: screen.screenName,
        status: 'pending',
        progress: null,
        message: null,
        updatedAt: null,
    };
    const startedIso: string | null = record ? new Date(record.startedAt).toISOString() : null;
    if (!license.isActivated || position % 7 === 4) {
        return {
            ...row,
            status: 'offline',
            message: 'Updates on reconnect',
            updatedAt: startedIso,
        };
    }
    if (!record) return row;

    const elapsed: number = Date.now() - record.startedAt;
    if (elapsed < PUSH_PENDING_MS) {
        return {
            ...row,
            message: 'Waiting for device',
            updatedAt: startedIso,
        };
    }
    if (elapsed < PUSH_PENDING_MS + PUSH_UPDATING_MS) {
        return {
            ...row,
            status: 'updating',
            progress: Math.round(((elapsed - PUSH_PENDING_MS) / PUSH_UPDATING_MS) * 95),
            message: 'Downloading update',
            updatedAt: new Date().toISOString(),
        };
    }
    const finishedIso: string = new Date(
        record.startedAt + PUSH_PENDING_MS + PUSH_UPDATING_MS,
    ).toISOString();
    if (!record.isRetry && position % 7 === 2) {
        return {
            ...row,
            status: 'failed',
            message: 'Timed out after 10 min',
            updatedAt: finishedIso,
        };
    }
    return {
        ...row,
        status: 'done',
        message: 'Up to date',
        updatedAt: finishedIso,
    };
}

/**
 * Builds Push Status for a playlist: every license of its screens, grouped by host.
 *
 * @param playlistId - Playlist id.
 * @returns The latest push with its hosts and licenses.
 */
function pushStatusOf(playlistId: string): ApiPlaylistPushStatus {
    let position: number = 0;
    const hosts: ApiPlaylistPushHost[] = groupByHost(screensOfPlaylist(playlistId)).map(
        (host: ApiPlaylistHost): ApiPlaylistPushHost => {
            const hostRecord: MockHost | undefined = HOSTS.find(
                (item: MockHost) => item.hostLocationId === host.hostLocationId,
            );
            const dealer: MockDealer | undefined = hostRecord
                ? DEALERS[hostRecord.dealerIndex]
                : undefined;
            return {
                hostLocationId: host.hostLocationId,
                hostLocationName: host.hostLocationName,
                address: dealer ? `${dealer.address}, ${dealer.city}, ${dealer.state}` : null,
                licenses: host.screens.flatMap((screen: ApiPlaylistScreen) =>
                    screen.licenses.map(
                        (license: ApiPlaylistScreenLicense): ApiPlaylistPushLicense =>
                            pushLicenseOf(screen, license, position++),
                    ),
                ),
            };
        },
    );
    const startedAts: number[] = hosts
        .flatMap((host: ApiPlaylistPushHost) => host.licenses)
        .map((license: ApiPlaylistPushLicense) => PUSH_RECORDS.get(license.licenseId)?.startedAt)
        .filter((startedAt: number | undefined): startedAt is number => startedAt !== undefined);
    return {
        playlistId,
        lastPushedAt: startedAts.length ? new Date(Math.max(...startedAts)).toISOString() : null,
        hosts,
    };
}

/** Mock routes for playlists, playlist contents, blocks, templates, template zones and contents. */
export const PLAYLISTS_MOCK_ROUTES: MockRoute[] = [
    {
        method: 'GET',
        path: '/api/playlists/stats',
        handler: (): unknown => {
            const all: ApiPlaylist[] = activePlaylists();
            const active: number = all.filter(
                (playlist: ApiPlaylist) => playlist.totalContent > 0,
            ).length;
            const stats: ApiPlaylistStats = {
                totalPlaylists: {
                    overall: all.length,
                    thisWeek: 3,
                    lastWeek: 2,
                    twoWeeksAgo: 1,
                    active,
                    inactive: all.length - active,
                },
            };
            return single(stats);
        },
    },
    { method: 'GET', path: '/api/playlists/export', handler: (): unknown => exportBlob() },
    {
        method: 'GET',
        path: '/api/playlists',
        handler: (req: MockRequest): unknown =>
            query<ApiPlaylist>(activePlaylists(), req, [
                'playlistName',
                'description',
                'clientInformation.businessName',
            ]),
    },
    {
        method: 'GET',
        path: '/api/dealers/:id/playlists',
        handler: (req: MockRequest): unknown =>
            query<ApiPlaylist>(activePlaylists(), req, ['playlistName', 'description']),
    },
    {
        method: 'POST',
        path: '/api/playlists',
        handler: (req: MockRequest): unknown => {
            const body: PlaylistDto = req.body as PlaylistDto;
            const dealer: MockDealer =
                DEALERS.find((item: MockDealer) => item.dealerId === body.ownerId) ?? DEALERS[0];
            const now: string = new Date().toISOString();
            const created: ApiPlaylist = playlistStore.create({
                playlistName: body.playlistName,
                description: body.description,
                ownerId: dealer.dealerId,
                metadata: parseMetadata(body.metadata) as unknown as ApiPlaylist['metadata'],
                createdAt: now,
                createdBy: body.createdBy ?? ADMIN_ID,
                updatedAt: now,
                updatedBy: body.createdBy ?? ADMIN_ID,
                deletedAt: null,
                deletedBy: '',
                totalContent: 0,
                clientInformation: clientInformationOf(dealer),
                assignedLicenses: [],
            });
            (body.contents ?? []).forEach((item, index: number) => {
                const media: ApiContent | undefined = mediaStore.get(item.contentId);
                const id: string = uid(11, ++rowCounter);
                const row: ApiPlaylistContent =
                    item.contentType === 'channel' || !media
                        ? channelRow(
                              created.playlistId,
                              index + 1,
                              item.contentId,
                              'Local News Channel',
                              id,
                          )
                        : mediaRow(created.playlistId, index + 1, media, id);
                row.duration = item.duration || row.duration;
                row.isFullscreen = body.isFullscreen ?? false;
                rowStore.create(row);
            });
            return single(withTotals(created));
        },
    },
    {
        method: 'GET',
        path: '/api/playlists/:id/contents',
        handler: (req: MockRequest): unknown => playlistContentsResponse(req),
    },
    {
        method: 'POST',
        path: '/api/playlists/:id/contents',
        handler: (req: MockRequest): unknown => {
            assignContents(req.params['id'], req.body as AssignContentsToPlaylistDto);
            return single(playlistDetail(req.params['id']));
        },
    },
    {
        method: 'PATCH',
        path: '/api/playlists/:id/contents/reorder',
        handler: (req: MockRequest): unknown => {
            const body: ReorderPlaylistContentsDto = req.body as ReorderPlaylistContentsDto;
            body.orderedPlaylistContentIds.forEach((rowId: string, index: number) =>
                rowStore.update(rowId, { sequence: index + 1 }),
            );
            return single({ message: 'Playlist contents reordered successfully' });
        },
    },
    {
        method: 'PATCH',
        path: '/api/playlists/:id/contents/bulk-settings',
        handler: (req: MockRequest): unknown => {
            const body: BulkUpdatePlaylistContentSettingsDto =
                req.body as BulkUpdatePlaylistContentSettingsDto;
            let updatedCount: number = 0;
            body.playlistContentIds.forEach((rowId: string) => {
                const row: ApiPlaylistContent | undefined = rowStore.get(rowId);
                if (!row) return;
                applySettings(row, body);
                updatedCount++;
            });
            return single({ message: 'Playlist contents updated successfully', updatedCount });
        },
    },
    {
        method: 'POST',
        path: '/api/playlists/:id/contents/bulk-delete',
        handler: (req: MockRequest): unknown => {
            const body: BulkDeletePlaylistContentsDto = req.body as BulkDeletePlaylistContentsDto;
            const now: string = new Date().toISOString();
            (body.playlistContentIds ?? []).forEach((rowId: string) =>
                rowStore.update(rowId, { deletedAt: now, deletedBy: ADMIN_ID }),
            );
            resequence(req.params['id']);
            return { message: 'Playlist contents removed successfully' };
        },
    },
    {
        method: 'GET',
        path: '/api/playlists/:id/contents/:contentId/settings',
        handler: (req: MockRequest): unknown => {
            const row: ApiPlaylistContent | undefined = rowStore.get(req.params['contentId']);
            if (!row) return { statusCode: 404, message: 'Playlist content not found' };
            const rows: ApiPlaylistContent[] = rowsOf(req.params['id']);
            const selected: string[] = ruleStore
                .all()
                .filter(
                    (rule: ApiPlaylistContentLicense) =>
                        rule.playlistContentId === row.playlistContentId &&
                        rule.isWhitelisted &&
                        !rule.deletedAt,
                )
                .map((rule: ApiPlaylistContentLicense) => rule.licenseId);
            const entry: ApiContent | undefined =
                row.contentType === 'channel' ? undefined : row.contents[0];
            const schedule: ApiPlaylistContentSchedule | undefined = row.schedules[0];
            const settings: ApiPlaylistContentSettings = {
                item: {
                    playlistContentId: row.playlistContentId,
                    playlistId: row.playlistId,
                    contentType:
                        row.contentType === 'media'
                            ? entry?.fileType.startsWith('video')
                                ? 'video'
                                : 'image'
                            : row.contentType,
                    sequence: row.sequence,
                    duration: entry?.fileType.startsWith('video') ? null : row.duration,
                    isFullscreen: row.isFullscreen,
                },
                content: entry ?? null,
                uploadedBy: entry?.createdByName ?? ADMIN_NAME,
                position:
                    rows.findIndex(
                        (item: ApiPlaylistContent) =>
                            item.playlistContentId === row.playlistContentId,
                    ) + 1,
                positionLimit: rows.length,
                selectedLicenseIds: selected,
                masterSelected: selected.length > 0,
                hosts: settingsHosts(req.params['id'], selected),
                schedule: schedule?.isCustomSchedule
                    ? {
                          isCustomSchedule: true,
                          doNotPlay: !!schedule.doNotPlay,
                          startDatetime: schedule.startDatetime,
                          endDatetime: schedule.endDatetime,
                          startTime: schedule.startTime,
                          endTime: schedule.endTime,
                          daysOfWeek: schedule.daysOfWeek,
                          alternateWeeks: !!schedule.metadata?.['alternateWeeks'],
                          repeat:
                              (schedule.metadata?.['repeat'] as
                                  ContentScheduleRepeat | undefined) ?? undefined,
                          contentScheduleId:
                              (schedule.metadata?.['contentScheduleId'] as string | undefined) ??
                              null,
                      }
                    : { isCustomSchedule: false, doNotPlay: !!schedule?.doNotPlay },
            };
            return single(settings);
        },
    },
    {
        method: 'PATCH',
        path: '/api/playlists/:id/contents/:contentId/settings',
        handler: (req: MockRequest): unknown => {
            const row: ApiPlaylistContent | undefined = rowStore.get(req.params['contentId']);
            if (!row) return { statusCode: 404, message: 'Playlist content not found' };
            return single(applySettings(row, req.body as UpdatePlaylistContentSettingsDto));
        },
    },
    {
        method: 'PATCH',
        path: '/api/playlists/:id/contents/:contentId/swap',
        handler: (req: MockRequest): unknown => {
            const row: ApiPlaylistContent | undefined = rowStore.get(req.params['contentId']);
            if (!row) return { statusCode: 404, message: 'Playlist content not found' };
            const body: SwapPlaylistContentDto = req.body as SwapPlaylistContentDto;
            const replacement: ApiContent | undefined =
                mediaStore.get(body.contentId) ?? rowStore.get(body.contentId)?.contents[0];
            if (!replacement) return single(row);
            return single(
                rowStore.update(row.playlistContentId, {
                    contentType: 'media',
                    contentId: replacement.contentId,
                    channelId: '',
                    contents: [replacement],
                    updatedAt: new Date().toISOString(),
                }),
            );
        },
    },
    {
        method: 'PATCH',
        path: '/api/playlists/:id/contents/:contentId',
        handler: (req: MockRequest): unknown => {
            const row: ApiPlaylistContent | undefined = rowStore.get(req.params['contentId']);
            if (!row) return { statusCode: 404, message: 'Playlist content not found' };
            const body: EditPlaylistContentDto = req.body as EditPlaylistContentDto;
            let updated: ApiPlaylistContent = applySettings(row, body);
            if (row.blockId) {
                const blockPatch: Partial<ApiBlock> = {};
                if (body.blockName) blockPatch.blockName = body.blockName;
                if (body.description !== undefined) {
                    blockPatch.metadata = {
                        ...(blockStore.get(row.blockId)?.metadata ?? {}),
                        description: body.description,
                    };
                }
                blockStore.update(row.blockId, blockPatch);
                if (body.contents) replaceBlockEntries(row.blockId, body.contents);
                const block: ApiBlock | undefined = blockStore.get(row.blockId);
                updated =
                    rowStore.update(row.playlistContentId, {
                        contents: body.contents
                            ? entriesToContents(body.contents)
                            : updated.contents,
                        metadata: { name: block?.blockName },
                        block: {
                            blockName: block?.blockName,
                            createdByName: block?.createdByName ?? null,
                        },
                    }) ?? updated;
            }
            return single(updated);
        },
    },
    {
        method: 'POST',
        path: '/api/playlists/:id/license',
        handler: (req: MockRequest): unknown => {
            const body: LicenseAssignmentDto = req.body as LicenseAssignmentDto;
            const licenseIds: string[] =
                (body as unknown as { licenseIds?: string[] }).licenseIds ?? [];
            rowsOf(req.params['id']).forEach((row: ApiPlaylistContent) =>
                setRules(row.playlistContentId, licenseIds),
            );
            playlistStore.update(req.params['id'], { assignedLicenses: licenseIds });
            return { message: 'Licenses assigned successfully' };
        },
    },
    {
        method: 'POST',
        path: '/api/playlists/:id/clone',
        handler: (req: MockRequest): unknown => {
            const source: ApiPlaylist | undefined = playlistStore.get(req.params['id']);
            if (!source) return { statusCode: 404, message: 'Playlist not found' };
            const body: ClonePlaylistDto = req.body as ClonePlaylistDto;
            const now: string = new Date().toISOString();
            const copy: ApiPlaylist = playlistStore.create({
                ...source,
                playlistId: undefined,
                playlistName: body.playlistName,
                createdAt: now,
                updatedAt: now,
            } as unknown as Partial<ApiPlaylist>);
            rowsOf(source.playlistId).forEach((row: ApiPlaylistContent) => {
                const id: string = uid(11, ++rowCounter);
                rowStore.create({
                    ...row,
                    playlistContentId: id,
                    playlistId: copy.playlistId,
                    sourcePlaylistContentId: row.playlistContentId,
                    schedules: row.schedules.map((item: ApiPlaylistContentSchedule) => ({
                        ...item,
                        playlistContentScheduleId: makeId(),
                        playlistContentId: id,
                    })),
                    createdAt: now,
                });
                setRules(
                    id,
                    ruleStore
                        .all()
                        .filter(
                            (rule: ApiPlaylistContentLicense) =>
                                rule.playlistContentId === row.playlistContentId,
                        )
                        .map((rule: ApiPlaylistContentLicense) => rule.licenseId),
                );
            });
            return single(playlistDetail(copy.playlistId));
        },
    },
    {
        method: 'GET',
        path: '/api/playlists/:id/push-status',
        handler: (req: MockRequest): unknown =>
            playlistStore.get(req.params['id'])
                ? single(pushStatusOf(req.params['id']))
                : { statusCode: 404, message: 'Playlist not found' },
    },
    {
        method: 'POST',
        path: '/api/playlists/:id/push-status/retry',
        handler: (req: MockRequest): unknown => {
            const playlistId: string = req.params['id'];
            if (!playlistStore.get(playlistId))
                return { statusCode: 404, message: 'Playlist not found' };
            const body: RetryPlaylistPushDto = (req.body ?? {}) as RetryPlaylistPushDto;
            const failed: string[] = pushStatusOf(playlistId)
                .hosts.flatMap((host: ApiPlaylistPushHost) => host.licenses)
                .filter((license: ApiPlaylistPushLicense) => license.status === 'failed')
                .map((license: ApiPlaylistPushLicense) => license.licenseId);
            const targets: string[] = body.licenseIds
                ? failed.filter((licenseId: string) => body.licenseIds?.includes(licenseId))
                : failed;
            targets.forEach((licenseId: string): void => {
                PUSH_RECORDS.set(licenseId, { startedAt: Date.now(), isRetry: true });
            });
            return single(pushStatusOf(playlistId));
        },
    },
    {
        method: 'GET',
        path: '/api/playlists/:id/hosts',
        handler: (req: MockRequest): unknown => {
            const term: string = (req.query.get('search') ?? '').trim().toLowerCase();
            const allScreens: ApiPlaylistScreen[] = screensOfPlaylist(req.params['id']);
            const totalLicenseCount: number = new Set(
                allScreens.flatMap((screen: ApiPlaylistScreen) =>
                    screen.licenses.map((license) => license.licenseId),
                ),
            ).size;
            const matching: ApiPlaylistScreen[] = term
                ? allScreens.filter((screen: ApiPlaylistScreen) => screenMatches(screen, term))
                : allScreens;
            const hosts: ApiPlaylistHost[] = groupByHost(matching);
            const page: number = Math.max(1, Number(req.query.get('page')) || 1);
            const limit: number = Math.max(1, Number(req.query.get('limit')) || hosts.length || 1);
            const meta = buildMeta(page, limit, hosts.length);
            return {
                data: hosts.slice((page - 1) * limit, page * limit),
                meta: { ...meta, pagination: { ...meta.pagination, totalLicenseCount } },
            };
        },
    },
    {
        method: 'GET',
        path: '/api/playlists/:id/screens/:screenId/preview',
        handler: (req: MockRequest): unknown =>
            single(previewZones(req.params['id'], req.params['screenId'])),
    },
    {
        method: 'GET',
        path: '/api/playlists/:id/screens',
        handler: (req: MockRequest): unknown => {
            const term: string = (req.query.get('search') ?? '').trim().toLowerCase();
            const sortable: SortableScreen[] = screensOfPlaylist(req.params['id'])
                .filter((screen: ApiPlaylistScreen) => !term || screenMatches(screen, term))
                .map((screen: ApiPlaylistScreen): SortableScreen => ({
                    ...screen,
                    dealer: screen.ownerName ?? '',
                    host: screen.hostLocationName ?? '',
                    licenseKey: screen.licenses[0]?.licenseKey ?? '',
                    type: screen.screenTypeName ?? '',
                    template: screen.templateName ?? '',
                }));
            return query<SortableScreen>(sortable, { ...req, filters: null }, ['screenName']);
        },
    },
    {
        method: 'GET',
        path: '/api/playlists/:id',
        handler: (req: MockRequest): unknown => {
            const detail: ApiSinglePlaylist | undefined = playlistDetail(req.params['id']);
            return detail ? single(detail) : { statusCode: 404, message: 'Playlist not found' };
        },
    },
    {
        method: 'PATCH',
        path: '/api/playlists/:id',
        handler: (req: MockRequest): unknown => {
            const body: EditPlaylistInfoDto = req.body as EditPlaylistInfoDto;
            const updated: ApiPlaylist | undefined = playlistStore.update(req.params['id'], {
                playlistName: body.playlistName,
                description: body.description,
                updatedAt: new Date().toISOString(),
            });
            return single(updated ? withTotals(updated) : updated);
        },
    },
    {
        method: 'DELETE',
        path: '/api/playlists/:id',
        handler: (req: MockRequest): unknown => {
            playlistStore.update(req.params['id'], {
                deletedAt: new Date().toISOString(),
                deletedBy: ADMIN_ID,
            });
            return { message: 'Playlist deleted successfully' };
        },
    },
    {
        method: 'DELETE',
        path: '/api/playlist-contents/:id',
        handler: (req: MockRequest): unknown => {
            const row: ApiPlaylistContent | undefined = rowStore.get(req.params['id']);
            if (row) {
                rowStore.update(row.playlistContentId, {
                    deletedAt: new Date().toISOString(),
                    deletedBy: ADMIN_ID,
                });
                resequence(row.playlistId);
            }
            return { message: 'Playlist content removed successfully' };
        },
    },
    {
        method: 'GET',
        path: '/api/playlist-content-licenses',
        handler: (req: MockRequest): unknown =>
            query<ApiPlaylistContentLicense>(
                ruleStore.all().filter((rule: ApiPlaylistContentLicense) => !rule.deletedAt),
                req,
            ),
    },
    { method: 'GET', path: '/api/blocks/export', handler: (): unknown => exportBlob() },
    {
        method: 'GET',
        path: '/api/blocks',
        handler: (req: MockRequest): unknown =>
            query<ApiBlock>(
                blockStore
                    .all()
                    .filter((block: ApiBlock) => !block.deletedAt)
                    .map((block: ApiBlock) => blockView(block, false)),
                req,
                ['blockName', 'createdByName', 'dealer.clientInformation.businessName'],
            ),
    },
    {
        method: 'GET',
        path: '/api/blocks/:id/contents',
        handler: (req: MockRequest): unknown =>
            blockContentStore
                .all()
                .filter((entry: ApiBlockContent) => entry.blockId === req.params['id'])
                .sort((a: ApiBlockContent, b: ApiBlockContent) => a.sequence - b.sequence),
    },
    {
        method: 'GET',
        path: '/api/blocks/:id',
        handler: (req: MockRequest): unknown => {
            const block: ApiBlock | undefined = blockStore.get(req.params['id']);
            return block && !block.deletedAt
                ? single(blockView(block, true))
                : { statusCode: 404, message: 'Block not found' };
        },
    },
    {
        method: 'PATCH',
        path: '/api/blocks/:id',
        handler: (req: MockRequest): unknown => {
            const body: UpdateBlockDto = req.body as UpdateBlockDto;
            const updated: ApiBlock | undefined = blockStore.update(req.params['id'], {
                ...body,
                updatedAt: new Date().toISOString(),
            });
            return single(updated ? blockView(updated, false) : updated);
        },
    },
    {
        method: 'DELETE',
        path: '/api/blocks/:id',
        handler: (req: MockRequest): unknown => {
            const now: string = new Date().toISOString();
            blockStore.update(req.params['id'], { deletedAt: now, deletedBy: ADMIN_ID });
            rowStore
                .all()
                .filter((row: ApiPlaylistContent) => row.blockId === req.params['id'])
                .forEach((row: ApiPlaylistContent) => {
                    rowStore.update(row.playlistContentId, { deletedAt: now, deletedBy: ADMIN_ID });
                    resequence(row.playlistId);
                });
            return { message: 'Block deleted successfully' };
        },
    },
    {
        method: 'GET',
        path: '/api/templates',
        handler: (req: MockRequest): unknown =>
            query<ApiTemplate>(
                templateStore
                    .all()
                    .filter((item: ApiTemplate) => !item.deletedAt)
                    .map((item: ApiTemplate): ApiTemplate => ({
                        ...item,
                        screenCount: SCREENS.filter(
                            (screen: MockScreen) =>
                                SEED_TEMPLATES[screen.templateIndex].templateId === item.templateId,
                        ).length,
                    })),
                req,
                ['name', 'description'],
            ),
    },
    {
        method: 'GET',
        path: '/api/templates/:id',
        handler: (req: MockRequest): unknown => {
            const item: ApiTemplate | undefined = templateStore.get(req.params['id']);
            return item ? single(item) : { statusCode: 404, message: 'Template not found' };
        },
    },
    {
        method: 'POST',
        path: '/api/templates',
        handler: (req: MockRequest): unknown => {
            const body: CreateTemplateDto = req.body as CreateTemplateDto;
            const templateId: string = makeId();
            const now: string = new Date().toISOString();
            const created: ApiTemplate = templateStore.create({
                templateId,
                name: body.name,
                description: body.description,
                metadata: parseMetadata(body.metadata),
                zones: (body.zones ?? []).map((item, index: number): ApiTemplateZoneRecord => ({
                    templateZoneId: makeId(),
                    templateId,
                    name: item.name,
                    description: null,
                    isMainZone: item.isMainZone,
                    xPos: item.xPos,
                    yPos: item.yPos,
                    width: item.width,
                    height: item.height,
                    background: item.background,
                    order: index + 1,
                    createdAt: now,
                    createdBy: ADMIN_ID,
                    updatedAt: null,
                    updatedBy: null,
                    deletedAt: null,
                    deletedBy: null,
                })),
                createdAt: now,
                createdBy: ADMIN_ID,
                updatedAt: null,
                updatedBy: null,
                deletedAt: null,
                deletedBy: null,
            });
            return single(created);
        },
    },
    {
        method: 'DELETE',
        path: '/api/templates/:id',
        handler: (req: MockRequest): unknown => {
            templateStore.remove(req.params['id']);
            return { message: 'Template deleted successfully' };
        },
    },
    {
        method: 'GET',
        path: '/api/template-zones',
        handler: (req: MockRequest): unknown =>
            query<ApiTemplateZoneRecord>(
                templateStore
                    .all()
                    .flatMap((item: ApiTemplate) => item.zones as ApiTemplateZoneRecord[]),
                req,
                ['name'],
            ),
    },
    {
        method: 'GET',
        path: '/api/template-zones/:id',
        handler: (req: MockRequest): unknown =>
            (
                templateStore
                    .all()
                    .flatMap(
                        (item: ApiTemplate) => item.zones as ApiTemplateZoneRecord[],
                    ) as ApiTemplateZoneRecord[]
            ).find((item: ApiTemplateZoneRecord) => item.templateZoneId === req.params['id']) ?? {
                statusCode: 404,
                message: 'Template zone not found',
            },
    },
    {
        method: 'POST',
        path: '/api/contents',
        handler: (req: MockRequest): unknown => {
            const body: Record<string, unknown> = (req.body as Record<string, unknown>) ?? {};
            const created: ApiContent = mediaStore.create({
                ...(body as unknown as Partial<ApiContent>),
                contentId: makeId(),
                metadata: parseMetadata(body['metadata']),
                createdAt: new Date().toISOString(),
            });
            return single(created);
        },
    },
    {
        method: 'PATCH',
        path: '/api/contents/:id',
        handler: (req: MockRequest): unknown => {
            const body: Record<string, unknown> = (req.body as Record<string, unknown>) ?? {};
            const patch: Partial<ApiContent> = {
                ...(body as unknown as Partial<ApiContent>),
                metadata: parseMetadata(body['metadata']),
                updatedAt: new Date().toISOString(),
            };
            const updated: ApiContent | undefined = mediaStore.update(req.params['id'], patch);
            return single(updated ?? { contentId: req.params['id'], ...patch });
        },
    },
];
