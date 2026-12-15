/** Angular Imports */
import { HttpParams } from '@angular/common/http';

/** Core Imports */
import {
    ApiChannelContentReport,
    ApiContentChannel,
    ApiContentsStats,
    ChannelApiContent,
    ContentRecordPatch,
    CreateContentDto,
    WeekStat,
} from '@core/services/channels/channel-library.interfaces';
import {
    ApiChannelContentItem,
    ApiChannelContentRow,
    ApiChannelDetail,
    ApiChannelPlayingWhereDealer,
    ApiChannelSummary,
    ChannelContentRequest,
    CreateChannelRequest,
} from '@core/services/channels/channel.interfaces';
import {
    CollectionChannelOrder,
    CollectionChannelRequest,
    CollectionChannelWrapper,
    CollectionDetails,
    CollectionResponse,
    CreateCollectionRequest,
    UpdateCollectionRequest,
} from '@core/services/channels/collection.interfaces';
import {
    ApiFolderContent,
    CreateFolderContentDto,
} from '@core/services/folder-contents/folder-contents.interfaces';
import {
    ApiFolder,
    CreateFolderDto,
    UpdateFolderDto,
} from '@core/services/folders/folders.interfaces';
import {
    ApiContent,
    ApiContentFolder,
    ApiContentPlayingWhere,
    ApiContentPlaylist,
    ApiContentReport,
    ApiContentStats,
    Stat,
} from '@core/services/media-library/media-library.interface';

/** Feature Imports */
import { GenreObject } from '@features/channels/components/channel/channels-list/channels-list.interfaces';
import { Channel } from '@features/channels/interfaces';

/** Local Imports */
import { recordAdvertiserUpload } from './advertiser-uploads.mock';
import { MOCK_AUTH_USERS } from './auth.mock';
import { MockRequest, MockRoute } from './mock-backend.types';
import { MockStore, createStore, list, makeId, query, single } from './mock-backend.util';
import { resolveMockUploadUrl } from './mock-filestack';
import { MOCK_SUPER_ADMIN_ID } from './people.mock';

/** Milliseconds in one day. */
const DAY_MS: number = 86_400_000;

/** Simulated time a restore from Archives takes, so its processing state can be seen. */
const RESTORE_LATENCY_MS: number = 1500;

/** 1x1 transparent PNG, base64 encoded. */
const PIXEL_PNG_BASE64: string =
    'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=';

/** Sample video URL used by mock video contents. */
const SAMPLE_VIDEO_URL: string =
    'https://interactive-examples.mdn.mozilla.net/media/cc0-videos/flower.mp4';

/** Builds a deterministic uuid-shaped id. */
function uid(group: number, n: number): string {
    return `${String(group).padStart(8, '0')}-0000-4000-8000-${String(n).padStart(12, '0')}`;
}

/** Returns an ISO timestamp the given number of days in the past. */
function daysAgo(days: number): string {
    return new Date(Date.now() - days * DAY_MS).toISOString();
}

/** Builds a URL-safe slug from a title. */
function slugify(title: string): string {
    return title
        .toLowerCase()
        .replace(/[^a-z0-9]+/g, '-')
        .replace(/^-|-$/g, '');
}

/** Returns the file extension for a MIME type. */
function extensionOf(fileType: string): string {
    const map: Record<string, string> = {
        'video/mp4': 'mp4',
        'image/jpeg': 'jpg',
        'image/png': 'png',
        'image/gif': 'gif',
    };
    return map[fileType] ?? 'bin';
}

/** Parses a metadata value that may be an object or a JSON string. */
function parseMetadata(value: unknown): Record<string, unknown> {
    if (!value) return {};
    if (typeof value === 'object') return { ...(value as Record<string, unknown>) };
    try {
        const parsed: unknown = JSON.parse(String(value));
        return typeof parsed === 'object' && parsed !== null
            ? { ...(parsed as Record<string, unknown>) }
            : {};
    } catch {
        return {};
    }
}

/** Reads a string id from a filter value that is a scalar or `{ _eq }`. */
function filterId(value: unknown): string | null {
    if (typeof value === 'string') return value;
    if (value && typeof value === 'object' && '_eq' in value) {
        return String((value as { _eq: unknown })._eq);
    }
    return null;
}

/** Builds a week-over-week stat from creation dates. */
function weekStat(dates: string[]): WeekStat {
    const now: number = Date.now();
    const within = (from: number, to: number): number =>
        dates.filter((d) => {
            const age: number = now - new Date(d).getTime();
            return age >= from * DAY_MS && age < to * DAY_MS;
        }).length;
    return {
        overall: dates.length,
        thisWeek: within(0, 7),
        lastWeek: within(7, 14),
        twoWeeksAgo: within(14, 21),
    };
}

/** Returns a copy of the request with the named filter keys removed. */
function withoutFilters(req: MockRequest, keys: string[]): MockRequest {
    if (!req.filters) return req;
    const rest: Record<string, unknown> = { ...(req.filters as Record<string, unknown>) };
    keys.forEach((key) => delete rest[key]);
    return { ...req, filters: rest as MockRequest['filters'] };
}

/**
 * Dealer id group shared with the other mock domains (`DEALER_GROUP` in `playlists.mock.ts`), so
 * media is owned by the same dealers that own the mock playlists — the playlist page's
 * Assigned to Dealer list and Add Content modal filter content by the playlist's dealer.
 */
const SHARED_DEALER_GROUP: number = 1;

/** Mock dealer ids shared by owned records: the six seeded dealers of `playlists.mock.ts`. */
export const MOCK_MEDIA_DEALER_IDS: string[] = [1, 2, 3, 4, 5, 6].map((n) =>
    uid(SHARED_DEALER_GROUP, n),
);

/** Business names of {@link MOCK_MEDIA_DEALER_IDS}, in the same order. */
const MOCK_MEDIA_DEALER_NAMES: string[] = [
    'Lakeside Dental Group',
    'Harbor Coffee Roasters',
    'Summit Fitness Clubs',
    'Greenfield Family Pharmacy',
    'Coastal Auto Care',
    'Maple Street Bistro',
];

/** Mock user id used as the creator of seeded records. */
export const MOCK_MEDIA_USER_ID: string = MOCK_SUPER_ADMIN_ID;

/** Display name of the mock creator of seeded channel content. */
const MOCK_MEDIA_USER_NAME: string = 'Alex Morgan';

/**
 * Maps the signed-in Super Admin's id to the seeded user of the same name, so creator lookups
 * on records made in the app resolve to a name.
 *
 * @param id - The creator id sent with the request.
 * @returns The seeded user id for the signed-in Super Admin or a missing id; otherwise the id unchanged.
 */
function toMockCreatorId(id: string | undefined): string {
    return !id || id === MOCK_AUTH_USERS.superAdmin.data.userId ? MOCK_MEDIA_USER_ID : id;
}

/** Mock host ids referenced by folders. */
export const MOCK_MEDIA_HOST_IDS: string[] = [uid(10, 1), uid(10, 2), uid(10, 3)];

/** Mock advertiser ids referenced by folders. */
export const MOCK_MEDIA_ADVERTISER_IDS: string[] = [uid(11, 1), uid(11, 2)];

/** Genre catalogue served by `/api/genres`. */
export const MOCK_GENRES: GenreObject[] = [
    { genreId: uid(1, 1), genreName: 'Entertainment', bgColor: '#FDE7F3', textColor: '#B4236B' },
    { genreId: uid(1, 2), genreName: 'Sports', bgColor: '#E3F2FD', textColor: '#1565C0' },
    { genreId: uid(1, 3), genreName: 'News', bgColor: '#FFF3E0', textColor: '#E65100' },
    { genreId: uid(1, 4), genreName: 'Food', bgColor: '#FFEBEE', textColor: '#C62828' },
    { genreId: uid(1, 5), genreName: 'Travel', bgColor: '#E0F7FA', textColor: '#00838F' },
    { genreId: uid(1, 6), genreName: 'Lifestyle', bgColor: '#F3E5F5', textColor: '#6A1B9A' },
    { genreId: uid(1, 7), genreName: 'Music', bgColor: '#E8F5E9', textColor: '#2E7D32' },
    { genreId: uid(1, 8), genreName: 'Education', bgColor: '#FFFDE7', textColor: '#9E7B00' },
];

/** Seed definition for a channel library content. */
interface ContentSeed {
    /** Display title. */
    title: string;
    /** Whether the content is a video or an image. */
    kind: 'video' | 'image';
    /** Play time in seconds; `0` for images. */
    duration: number;
}

/** Seeds for the channel library contents. */
const CHANNEL_CONTENT_SEEDS: ContentSeed[] = [
    { title: 'Courtside Highlights', kind: 'video', duration: 94 },
    { title: 'Morning Brew Promo', kind: 'video', duration: 32 },
    { title: 'City Skyline Sunrise', kind: 'image', duration: 0 },
    { title: 'Weekend Getaway Guide', kind: 'video', duration: 121 },
    { title: 'Chef Special Plating', kind: 'video', duration: 58 },
    { title: 'Local Weather Update', kind: 'video', duration: 45 },
    { title: 'Mountain Trail Stills', kind: 'image', duration: 0 },
    { title: 'Indie Playlist Spotlight', kind: 'video', duration: 187 },
    { title: 'Fitness Tip of the Day', kind: 'video', duration: 40 },
    { title: 'Street Food Tour', kind: 'video', duration: 143 },
    { title: 'Sunset Beach Panorama', kind: 'image', duration: 0 },
    { title: 'Breaking Headlines Reel', kind: 'video', duration: 76 },
    { title: 'Quick Pasta Recipe', kind: 'video', duration: 105 },
    { title: 'Art Gallery Walkthrough', kind: 'video', duration: 168 },
    { title: 'Vintage Car Show', kind: 'image', duration: 0 },
    { title: 'Language in 60 Seconds', kind: 'video', duration: 60 },
    { title: 'Concert Live Clip', kind: 'video', duration: 212 },
    { title: 'Coffee Shop Ambience', kind: 'image', duration: 0 },
    { title: 'Marathon Finish Line', kind: 'video', duration: 87 },
    { title: 'Science Fact Friday', kind: 'video', duration: 52 },
    { title: 'Autumn Forest Drive', kind: 'video', duration: 134 },
    { title: 'Neon Nights Downtown', kind: 'image', duration: 0 },
    { title: 'Healthy Smoothie Bar', kind: 'video', duration: 49 },
    { title: 'Historic Landmarks', kind: 'video', duration: 156 },
];

/** Builds a channel library content from a seed. */
function buildChannelContent(seed: ContentSeed, index: number): ChannelApiContent {
    const isVideo: boolean = seed.kind === 'video';
    const fileType: string = isVideo ? 'video/mp4' : 'image/jpeg';
    const slug: string = slugify(seed.title);
    const thumbnail: string = `https://picsum.photos/seed/${slug}/640/360`;
    return {
        contentId: uid(2, index + 1),
        title: seed.title,
        ownerId: MOCK_MEDIA_DEALER_IDS[index % MOCK_MEDIA_DEALER_IDS.length],
        ownerName: MOCK_MEDIA_DEALER_NAMES[index % MOCK_MEDIA_DEALER_NAMES.length],
        fileName: `${slug}.${extensionOf(fileType)}`,
        fileType,
        fileSize: isVideo ? (8 + ((index * 7) % 50)) * 1_048_576 : (1 + (index % 3)) * 524_288,
        url: isVideo ? SAMPLE_VIDEO_URL : thumbnail,
        thumbnail,
        duration: seed.duration,
        isConverted: true,
        isConvertingFailed: false,
        metadata: { uuid: makeId(), upload: { provider: 'filestack', handleId: `h${index}` } },
        description: `${seed.title} — curated channel content.`,
        isProtected: index % 9 === 0,
        isChannel: true,
        createdBy: MOCK_MEDIA_USER_ID,
        createdByName: MOCK_MEDIA_USER_NAME,
        updatedBy: MOCK_MEDIA_USER_ID,
        createdAt: daysAgo(index * 2 + 1),
    };
}

/** Channel library content records. */
const channelContentStore: MockStore<ChannelApiContent> = createStore<ChannelApiContent>(
    CHANNEL_CONTENT_SEEDS.map(buildChannelContent),
    'contentId',
);

/** Content ids shown in the hero row, in play order. */
let heroContentIds: string[] = [0, 3, 7, 12, 16].map((i) => uid(2, i + 1));

/** Seed definition for a channel. */
interface ChannelSeed {
    /** Display name. */
    name: string;
    /** Description text. */
    description: string;
    /** Indexes into the genre catalogue. */
    genres: number[];
}

/** Seeds for the channels. */
const CHANNEL_SEEDS: ChannelSeed[] = [
    { name: 'Game Day Live', description: 'Highlights and scores for sports fans.', genres: [1] },
    { name: 'Morning Rush', description: 'News, weather and coffee-break fun.', genres: [2] },
    { name: 'Taste Tour', description: 'Street food and chef specials.', genres: [3] },
    { name: 'Wanderlust', description: 'Scenic destinations and travel tips.', genres: [4, 5] },
    { name: 'Wellness Hub', description: 'Fitness and healthy living.', genres: [5] },
    { name: 'Indie Waves', description: 'Fresh music and live clips.', genres: [6, 0] },
    { name: 'Know It All', description: 'Bite-sized learning for every screen.', genres: [7] },
    { name: 'City Lights', description: 'Urban visuals after dark.', genres: [4, 5] },
    { name: 'Weekend Vibes', description: 'Relaxed lifestyle content.', genres: [5, 0] },
    { name: 'Kitchen Stories', description: 'Quick recipes and plating.', genres: [3, 5] },
    { name: 'Daily Headlines', description: 'Top stories all day.', genres: [2, 7] },
    { name: 'Arts & Culture', description: 'Galleries, landmarks and history.', genres: [7, 4] },
    { name: 'Road Trip', description: 'Scenic drives and classic cars.', genres: [4] },
    { name: 'Stadium Sounds', description: 'Live concerts and sports energy.', genres: [1, 6] },
];

/** Internal channel record. */
interface MockChannel {
    /** Channel id. */
    channelId: string;
    /** Display name. */
    channelName: string;
    /** Description text. */
    description: string;
    /** Genre ids. */
    genreIds: string[];
    /** Thumbnail URL. */
    thumbnailUrl: string;
    /** Whether the channel is a hero channel. */
    isHero: boolean;
    /** Creator user id. */
    createdBy: string;
    /** Creation timestamp. */
    createdAt: string;
    /** Last update timestamp. */
    updatedAt: string;
    /** Ordered content mappings. */
    contents: ChannelContentRequest[];
}

/** Builds a channel from a seed. */
function buildChannel(seed: ChannelSeed, index: number): MockChannel {
    const count: number = 4 + (index % 4);
    const contents: ChannelContentRequest[] = Array.from({ length: count }, (_, k) => {
        const content: ChannelApiContent = channelContentStore.all()[(index * 3 + k) % 24];
        return {
            contentId: content.contentId,
            sequenceOrder: k + 1,
            duration: content.duration || 10 + (k % 3) * 5,
            fileType: content.fileType,
        };
    });
    return {
        channelId: uid(3, index + 1),
        channelName: seed.name,
        description: seed.description,
        genreIds: seed.genres.map((g) => MOCK_GENRES[g].genreId),
        thumbnailUrl: `https://picsum.photos/seed/channel-${index}/640/360`,
        isHero: index === 0,
        createdBy: MOCK_MEDIA_USER_ID,
        createdAt: daysAgo(40 - index * 2),
        updatedAt: daysAgo(index),
        contents,
    };
}

/** Channel records. */
const channelStore: MockStore<MockChannel> = createStore<MockChannel>(
    CHANNEL_SEEDS.map(buildChannel),
    'channelId',
);

/** Maps a library content to the channel content item shape. */
function toContentItem(content: ChannelApiContent): ApiChannelContentItem {
    return {
        contentId: content.contentId,
        title: content.title,
        ownerId: content.ownerId ?? '',
        description: content.description ?? '',
        fileName: content.fileName,
        fileType: content.fileType,
        fileSize: String(content.fileSize),
        url: content.url,
        thumbnail: content.thumbnail ?? '',
        duration: content.duration ?? 0,
        isProtected: content.isProtected ?? false,
        isConverted: content.isConverted,
        isChannel: true,
        createdAt: content.createdAt,
        createdBy: content.createdBy ?? '',
        updatedAt: content.createdAt,
        updatedBy: content.updatedBy ?? '',
    };
}

/** Builds the content rows of a channel, skipping contents that no longer exist. */
function toContentRows(channel: MockChannel): ApiChannelContentRow[] {
    return [...channel.contents]
        .sort((a, b) => a.sequenceOrder - b.sequenceOrder)
        .flatMap((mapping) => {
            const content: ChannelApiContent | undefined = channelContentStore.get(
                mapping.contentId,
            );
            if (!content) return [];
            return [
                {
                    channelId: channel.channelId,
                    channelName: channel.channelName,
                    contentId: mapping.contentId,
                    sequenceOrder: mapping.sequenceOrder,
                    duration: mapping.duration,
                    channelMeta: {
                        sequenceOrder: mapping.sequenceOrder,
                        duration: mapping.duration,
                    },
                    content: toContentItem(content),
                },
            ];
        });
}

/** Builds the channel detail shape. */
function toChannelDetail(channel: MockChannel): ApiChannelDetail {
    const rows: ApiChannelContentRow[] = toContentRows(channel);
    const durations: number[] = rows.map((row) => row.duration ?? 0);
    const total: number = durations.reduce((sum, d) => sum + d, 0);
    return {
        channelId: channel.channelId,
        channelName: channel.channelName,
        description: channel.description,
        genreId: channel.genreIds[0],
        genreIds: channel.genreIds,
        thumbnailUrl: channel.thumbnailUrl,
        metadata: { isHero: channel.isHero },
        contents: rows,
        duration: total,
        channelDuration: total,
        totalContents: rows.length,
        totalSize: rows.reduce((sum, row) => sum + Number(row.content?.fileSize ?? 0), 0),
        shortestContent: durations.length ? Math.min(...durations) : 0,
        longestContent: durations.length ? Math.max(...durations) : 0,
        suggestedMinimumPlayTime: durations.slice(0, 3).reduce((sum, d) => sum + d, 0),
        createdAt: channel.createdAt,
        createdBy: channel.createdBy,
        createdByName: MOCK_MEDIA_USER_NAME,
        updatedAt: channel.updatedAt,
        updatedBy: channel.createdBy,
        deletedAt: null,
        deletedBy: '',
    };
}

/** Builds the channel list row shape; `genreIds` is comma joined. */
function toChannelListRow(channel: MockChannel): Channel {
    const detail: ApiChannelDetail = toChannelDetail(channel);
    return {
        channelId: channel.channelId,
        channelName: channel.channelName,
        description: channel.description,
        genreIds: channel.genreIds.join(','),
        thumbnailUrl: channel.thumbnailUrl,
        metadata: { isHero: channel.isHero },
        duration: String(detail.duration),
        createdAt: channel.createdAt,
        createdBy: channel.createdBy,
        createdByName: MOCK_MEDIA_USER_NAME,
        updatedAt: channel.updatedAt,
        updatedBy: channel.createdBy,
        deletedAt: null,
        deletedBy: '',
        totalContents: detail.totalContents,
    };
}

/** Builds the channel gallery summary shape. */
function toChannelSummary(channel: MockChannel): ApiChannelSummary {
    const detail: ApiChannelDetail = toChannelDetail(channel);
    return {
        channelId: channel.channelId,
        channelName: channel.channelName,
        description: channel.description,
        thumbnailUrl: channel.thumbnailUrl,
        genreIds: channel.genreIds,
        duration: detail.duration,
        totalContents: detail.totalContents,
        createdAt: channel.createdAt,
        createdBy: channel.createdBy,
        createdByName: MOCK_MEDIA_USER_NAME,
        updatedAt: channel.updatedAt,
        deletedAt: null,
    };
}

/** Returns the channels that hold a content. */
function channelsHoldingContent(contentId: string): MockChannel[] {
    return channelStore
        .all()
        .filter((channel) => channel.contents.some((mapping) => mapping.contentId === contentId));
}

/** Rewrites content sequence orders to be a contiguous 1-based run. */
function renumber(contents: ChannelContentRequest[]): ChannelContentRequest[] {
    return [...contents]
        .sort((a, b) => a.sequenceOrder - b.sequenceOrder)
        .map((mapping, index) => ({ ...mapping, sequenceOrder: index + 1 }));
}

/** Lists channels, honouring a `genreIds` filter against the comma-joined list field. */
function listChannels(req: MockRequest): unknown {
    const genreFilter: unknown = (req.filters as Record<string, unknown> | null)?.['genreIds'];
    const wanted: string[] =
        genreFilter && typeof genreFilter === 'object' && '_in' in genreFilter
            ? ((genreFilter as { _in: unknown[] })._in as unknown[]).map(String)
            : [];
    const source: MockChannel[] = wanted.length
        ? channelStore.all().filter((c) => c.genreIds.some((id) => wanted.includes(id)))
        : channelStore.all();
    return query(source.map(toChannelListRow), withoutFilters(req, ['genreIds']), [
        'channelName',
        'description',
    ]);
}

/** Applies a create or edit payload to a channel record. */
function channelPatch(body: CreateChannelRequest): Partial<MockChannel> {
    const patch: Partial<MockChannel> = {};
    if (body.channelName !== undefined) patch.channelName = body.channelName;
    if (body.description !== undefined) patch.description = body.description;
    if (body.thumbnailUrl !== undefined)
        patch.thumbnailUrl = resolveMockUploadUrl(body.thumbnailUrl);
    if (body.isHero !== undefined) patch.isHero = body.isHero;
    if (body.genreIds !== undefined) {
        patch.genreIds = Array.isArray(body.genreIds)
            ? body.genreIds
            : body.genreIds.split(',').filter(Boolean);
    }
    if (body.contents) patch.contents = renumber(body.contents);
    patch.updatedAt = new Date().toISOString();
    return patch;
}

/** Internal collection record. */
interface MockCollection {
    /** Collection id. */
    collectionId: string;
    /** Display name. */
    collectionName: string;
    /** 1-based position. */
    position: number;
    /** Whether the collection is visible. */
    isVisible: boolean;
    /** Whether the collection is featured. */
    isFeatured: boolean;
    /** Whether the collection is a hero collection. */
    isHero: boolean;
    /** Creator user id. */
    createdBy: string;
    /** Creation timestamp. */
    createdAt: string;
    /** Last update timestamp. */
    updatedAt: string;
    /** Ordered channel references. */
    channels: { channelId: string; sequenceOrder: number }[];
}

/** Seeds for the collections: name and channel index runs. */
const COLLECTION_SEEDS: { name: string; channels: number[] }[] = [
    { name: 'Staff Picks', channels: [0, 3, 5, 9, 1, 2, 4, 6, 7, 8, 10, 11, 12, 13] },
    { name: 'Morning Programming', channels: [1, 10, 4] },
    { name: 'Food and Travel', channels: [2, 3, 9, 12, 4, 11, 0, 5] },
    { name: 'After Hours', channels: [7, 13, 5, 8, 0, 1, 2, 3, 6, 9, 11, 12] },
    { name: 'Learning Zone', channels: [6, 11, 10] },
    { name: 'Weekend Lineup', channels: [8, 12, 0, 5, 13, 2, 7, 3, 9, 1, 4] },
    { name: 'Lobby Favorites', channels: [4, 9, 1, 6] },
    { name: 'Game Night', channels: [0, 13, 7, 10, 5] },
    { name: 'Fresh Picks', channels: [11, 2, 8] },
    { name: 'Wellness Corner', channels: [4, 6, 12, 1, 9, 3] },
    { name: 'Late Night Mix', channels: [13, 7, 5, 8, 0, 11, 2] },
    { name: 'Family Time', channels: [3, 10, 6, 2] },
    { name: 'Road Trip Radio', channels: [12, 5, 1, 9, 0, 13, 4, 8, 6, 10, 7, 3, 11] },
    { name: 'Quick Bites', channels: [2, 9] },
];

/** Collection records. */
const collectionStore: MockStore<MockCollection> = createStore<MockCollection>(
    COLLECTION_SEEDS.map((seed, index) => ({
        collectionId: uid(4, index + 1),
        collectionName: seed.name,
        position: index + 1,
        isVisible: index !== 4,
        isFeatured: index === 0,
        isHero: false,
        createdBy: MOCK_MEDIA_USER_ID,
        createdAt: daysAgo(30 - index * 3),
        updatedAt: daysAgo(index),
        channels: seed.channels.map((c, k) => ({ channelId: uid(3, c + 1), sequenceOrder: k + 1 })),
    })),
    'collectionId',
);

/** Returns a collection's channel wrappers in sequence order, skipping deleted channels. */
function collectionWrappers(collection: MockCollection): CollectionChannelWrapper[] {
    return [...collection.channels]
        .sort((a, b) => a.sequenceOrder - b.sequenceOrder)
        .flatMap((ref) => {
            const channel: MockChannel | undefined = channelStore.get(ref.channelId);
            return channel
                ? [
                      {
                          channel: toChannelDetail(channel),
                          collectionMeta: { sequenceOrder: ref.sequenceOrder },
                      },
                  ]
                : [];
        });
}

/** Builds the collection list row shape. */
function toCollectionRow(collection: MockCollection): CollectionResponse {
    const channels: CollectionChannelRequest[] = collection.channels.map((ref) => ({
        channelId: ref.channelId,
        sequenceOrder: ref.sequenceOrder,
        duration: toChannelDetail(channelStore.get(ref.channelId) ?? channelStore.all()[0])
            .duration,
    }));
    return {
        collectionId: collection.collectionId,
        collectionName: collection.collectionName,
        position: collection.position,
        isVisible: collection.isVisible,
        createdBy: collection.createdBy,
        createdAt: collection.createdAt,
        updatedAt: collection.updatedAt,
        channels,
    };
}

/** Builds the collection detail shape with expanded channels. */
function toCollectionDetails(collection: MockCollection): CollectionDetails {
    const wrappers: CollectionChannelWrapper[] = collectionWrappers(collection);
    return {
        collectionId: collection.collectionId,
        collectionName: collection.collectionName,
        position: collection.position,
        isVisible: collection.isVisible,
        channels: wrappers,
        totalChannels: wrappers.length,
        totalContents: wrappers.reduce((sum, w) => sum + (w.channel.totalContents ?? 0), 0),
        createdAt: collection.createdAt,
        createdBy: collection.createdBy,
        createdByName: 'Alex Morgan',
        updatedAt: collection.updatedAt,
        updatedBy: collection.createdBy,
        deletedAt: null,
        deletedBy: '',
    };
}

/** Rewrites collection channel sequence orders to be contiguous. */
function renumberCollectionChannels(
    channels: MockCollection['channels'],
): MockCollection['channels'] {
    return [...channels]
        .sort((a, b) => a.sequenceOrder - b.sequenceOrder)
        .map((ref, index) => ({ ...ref, sequenceOrder: index + 1 }));
}

/** Seed definition for a media library content. */
interface MediaSeed {
    /** Display title. */
    title: string;
    /** Whether the content is a video or an image. */
    kind: 'video' | 'image';
    /** Play time in seconds; `0` for images. */
    duration: number;
    /** Whether the content starts in Archives. */
    archived?: boolean;
}

/** Seeds for the media library contents. */
const MEDIA_SEEDS: MediaSeed[] = [
    { title: 'Summer Sale Banner', kind: 'image', duration: 0 },
    { title: 'Grand Opening Spot', kind: 'video', duration: 30 },
    { title: 'Daily Lunch Special', kind: 'image', duration: 0 },
    { title: 'Loyalty Program Promo', kind: 'video', duration: 20 },
    { title: 'Store Hours Notice', kind: 'image', duration: 0 },
    { title: 'New Arrivals Showcase', kind: 'video', duration: 45 },
    { title: 'Happy Hour Menu', kind: 'image', duration: 0 },
    { title: 'Holiday Greeting', kind: 'video', duration: 15 },
    { title: 'Wi-Fi Instructions', kind: 'image', duration: 0 },
    { title: 'Brand Story Film', kind: 'video', duration: 90 },
    { title: 'Weekend Discount', kind: 'image', duration: 0 },
    { title: 'Product Demo Reel', kind: 'video', duration: 60 },
    { title: 'Customer Reviews', kind: 'image', duration: 0 },
    { title: 'Community Event Teaser', kind: 'video', duration: 25 },
    { title: 'Seasonal Menu Board', kind: 'image', duration: 0 },
    { title: 'Staff Spotlight', kind: 'video', duration: 40 },
    { title: 'Gift Card Offer', kind: 'image', duration: 0 },
    { title: 'Safety Reminder', kind: 'video', duration: 18 },
    { title: 'Parking Directions', kind: 'image', duration: 0 },
    { title: 'Anniversary Countdown', kind: 'video', duration: 35 },
    // Seeds 20+ are in no folder (see FOLDER_SEEDS), so the Floating Contents list has items.
    { title: 'Welcome Slide', kind: 'image', duration: 0 },
    { title: 'Flash Sale Countdown', kind: 'video', duration: 12 },
    { title: 'Referral Bonus Flyer', kind: 'image', duration: 0 },
    { title: 'Behind the Scenes Clip', kind: 'video', duration: 28 },
    { title: 'Closing Time Reminder', kind: 'image', duration: 0 },
    { title: 'Seasonal Hours Update', kind: 'video', duration: 16 },
    { title: 'Spring Clearance Banner', kind: 'image', duration: 0, archived: true },
    { title: 'Old Menu Promo', kind: 'video', duration: 22, archived: true },
    { title: 'Expired Coupon Offer', kind: 'image', duration: 0, archived: true },
    { title: 'Retired Brand Intro', kind: 'video', duration: 34, archived: true },
];

/** Builds a media library content from a seed. */
function buildMediaContent(seed: MediaSeed, index: number): ApiContent {
    const isVideo: boolean = seed.kind === 'video';
    const fileType: string = isVideo ? 'video/mp4' : 'image/jpeg';
    const slug: string = slugify(seed.title);
    const thumbnail: string = `https://picsum.photos/seed/media-${slug}/640/360`;
    return {
        contentId: uid(5, index + 1),
        title: seed.title,
        ownerId: MOCK_MEDIA_DEALER_IDS[index % MOCK_MEDIA_DEALER_IDS.length],
        ownerName: MOCK_MEDIA_DEALER_NAMES[index % MOCK_MEDIA_DEALER_NAMES.length],
        description: `${seed.title} for in-store screens.`,
        fileName: `${slug}.${extensionOf(fileType)}`,
        fileType,
        fileSize: isVideo ? (5 + ((index * 5) % 40)) * 1_048_576 : (1 + (index % 4)) * 262_144,
        duration: seed.duration,
        url: isVideo ? SAMPLE_VIDEO_URL : thumbnail,
        thumbnail,
        isProtected: index % 7 === 0,
        isConverted: true,
        isActive: 1,
        isArchived: seed.archived === true,
        ...(seed.archived ? { archivedAt: daysAgo(2), archivedBy: MOCK_MEDIA_USER_ID } : {}),
        metadata: {},
        assignmentCount: {
            playlist: index % 4,
            host: index % 3,
            screen: (index * 2) % 5,
            license: index % 5,
        },
        createdAt: daysAgo(index * 3 + 1),
        updatedAt: daysAgo(index * 3),
        createdBy: MOCK_MEDIA_USER_ID,
        createdByName: 'Alex Morgan',
        createdByClientType: 'dealer',
    };
}

/** Media library content records. */
const mediaStore: MockStore<ApiContent> = createStore<ApiContent>(
    MEDIA_SEEDS.map(buildMediaContent),
    'contentId',
);

/** Seeds for the folders: name, owner index, host index, advertiser index, content indexes. */
const FOLDER_SEEDS: {
    name: string;
    owner: number;
    host: number | null;
    advertiser: number | null;
    contents: number[];
}[] = [
    { name: 'Promotions', owner: 0, host: 0, advertiser: null, contents: [0, 3, 6, 9, 12] },
    { name: 'Menus', owner: 1, host: 1, advertiser: null, contents: [1, 4, 7, 10] },
    { name: 'Brand Assets', owner: 2, host: null, advertiser: 0, contents: [2, 5, 8] },
    { name: 'Seasonal', owner: 0, host: 2, advertiser: null, contents: [13, 16, 19] },
    { name: 'Announcements', owner: 1, host: null, advertiser: 1, contents: [11, 14, 17] },
    { name: 'Archive', owner: 2, host: null, advertiser: null, contents: [15, 18] },
    ...[
        'Earth Assets',
        'Nature Assets',
        'Cute Assets',
        'Pet Assets',
        'Food Assets',
        'Travel Assets',
        'Space Assets',
        'AI Assets',
        'Game Assets',
        'Aqua Assets',
        'Coffee Assets',
        'Fitness Assets',
        'Auto Assets',
        'Summer Sale',
        'Holiday Specials',
        'Grand Opening',
        'Happy Hour',
        'Weekend Deals',
        'Staff Picks',
        'Loyalty Rewards',
        'Local Events',
        'Product Demos',
        'Community',
        'Training Videos',
        'Store Hours',
    ].map((name, index) => ({
        name,
        owner: index % 3,
        host: null,
        advertiser: null,
        contents: [index % 20],
    })),
];

/** Folder records. */
const folderStore: MockStore<ApiFolder> = createStore<ApiFolder>(
    FOLDER_SEEDS.map((seed, index) => ({
        folderId: uid(6, index + 1),
        folderName: seed.name,
        ownerId: MOCK_MEDIA_DEALER_IDS[seed.owner],
        hostLocationId: seed.host === null ? null : MOCK_MEDIA_HOST_IDS[seed.host],
        advertiserId: seed.advertiser === null ? null : MOCK_MEDIA_ADVERTISER_IDS[seed.advertiser],
        createdBy: MOCK_MEDIA_USER_ID,
        createdAt: daysAgo(25 - index * 3),
        updatedBy: null,
        updatedAt: null,
        hostLocation:
            seed.host === null
                ? null
                : {
                      hostLocationId: MOCK_MEDIA_HOST_IDS[seed.host],
                      hostLocationName: ['Riverside Plaza', 'Oak Street Cafe', 'Pine Mall'][
                          seed.host
                      ],
                  },
        advertiser:
            seed.advertiser === null
                ? null
                : {
                      advertiserLocationId: MOCK_MEDIA_ADVERTISER_IDS[seed.advertiser],
                      advertiserLocationName: ['Bright Brands', 'Metro Ads'][seed.advertiser],
                  },
    })),
    'folderId',
);

/** Folder-to-content association rows. */
const folderContentStore: MockStore<ApiFolderContent> = createStore<ApiFolderContent>(
    FOLDER_SEEDS.flatMap((seed, folderIndex) =>
        seed.contents.map((contentIndex) => ({
            folderContentId: uid(7, folderIndex * 100 + contentIndex + 1),
            folderId: uid(6, folderIndex + 1),
            contentId: uid(5, contentIndex + 1),
            createdBy: MOCK_MEDIA_USER_ID,
            createdAt: daysAgo(10),
        })),
    ),
    'folderContentId',
);

/** Returns the media contents inside a folder. */
function folderContents(folderId: string): ApiContent[] {
    return folderContentStore
        .all()
        .filter((row) => row.folderId === folderId)
        .flatMap((row) => {
            const content: ApiContent | undefined = mediaStore.get(row.contentId);
            return content && !content.isArchived ? [content] : [];
        });
}

/** Adds a folder-content association unless it already exists. */
function associate(folderId: string, contentId: string, createdBy: string): ApiFolderContent {
    const existing: ApiFolderContent | undefined = folderContentStore
        .all()
        .find((row) => row.folderId === folderId && row.contentId === contentId);
    return (
        existing ??
        folderContentStore.create({
            folderId,
            contentId,
            createdBy,
            createdAt: new Date().toISOString(),
        })
    );
}

/** Removes a folder-content association. */
function dissociate(folderId: string, contentId: string): void {
    folderContentStore
        .all()
        .filter((row) => row.folderId === folderId && row.contentId === contentId)
        .forEach((row) => folderContentStore.remove(row.folderContentId));
}

/** Returns a folder with its content count. */
function withCounts(folder: ApiFolder): ApiFolder {
    const count: number = folderContents(folder.folderId).length;
    return { ...folder, contentCount: count, itemCount: count };
}

/** Lists media contents, honouring dealer, floating and folder-exclusion params. */
function listMedia(req: MockRequest): unknown {
    const dealerFromFilter: string | null = filterId(
        (req.filters as Record<string, unknown> | null)?.['contentAssignments.dealerId'],
    );
    const dealerId: string | null = req.query.get('dealerId') ?? dealerFromFilter;
    const foldered: Set<string> = new Set(folderContentStore.all().map((row) => row.contentId));
    const wantsArchived: boolean =
        filterId((req.filters as Record<string, unknown> | null)?.['isArchived']) === 'true';
    let source: ApiContent[] = mediaStore.all().filter((c) => !!c.isArchived === wantsArchived);
    if (dealerId) source = source.filter((c) => c.ownerId === dealerId);
    if (req.query.get('floating') === 'true')
        source = source.filter((c) => !foldered.has(c.contentId));
    if (req.query.get('excludeFoldered') === 'true') {
        source = source.filter((c) => !foldered.has(c.contentId));
    }
    return query(source, withoutFilters(req, ['contentAssignments.dealerId', 'isArchived']), [
        'title',
        'fileName',
    ]);
}

/** Builds media content stats. */
function mediaStats(): ApiContentStats {
    const all: ApiContent[] = mediaStore.all().filter((c) => !c.isArchived);
    const dates = (items: ApiContent[]): string[] => items.map((c) => c.createdAt ?? daysAgo(0));
    const toStat = (items: ApiContent[]): Stat => weekStat(dates(items));
    return {
        totalContents: toStat(all),
        totalVideos: toStat(all.filter((c) => c.fileType.startsWith('video'))),
        totalImages: toStat(all.filter((c) => c.fileType.startsWith('image'))),
    };
}

/** Builds channel library stats. */
function channelLibraryStats(): ApiContentsStats {
    const all: ChannelApiContent[] = channelContentStore.all();
    const toStat = (items: ChannelApiContent[]): WeekStat =>
        weekStat(items.map((c) => c.createdAt));
    return {
        totalContents: toStat(all),
        totalVideos: toStat(all.filter((c) => c.fileType.startsWith('video'))),
        totalImages: toStat(all.filter((c) => c.fileType.startsWith('image'))),
    };
}

/** Returns a title that does not collide with an existing one. */
function uniqueTitle(title: string, existing: string[]): string {
    let candidate: string = title;
    let n: number = 1;
    while (existing.includes(candidate)) {
        candidate = `${title} (${n})`;
        n += 1;
    }
    return candidate;
}

/** Builds a suggested title and file name for an upload. */
function suggestFor(
    title: string,
    fileType: string,
    existing: string[],
): { suggestedTitle: string; suggestedFileName: string } {
    const suggestedTitle: string = uniqueTitle(title, existing);
    return {
        suggestedTitle,
        suggestedFileName: `${slugify(suggestedTitle)}.${extensionOf(fileType)}`,
    };
}

/** Builds report rows for a channel library content. */
function channelContentReports(
    contentId: string,
    startDate: string,
    endDate: string,
): ApiChannelContentReport[] {
    return channelsHoldingContent(contentId).flatMap((channel, index) =>
        ['Lobby Loop', 'Checkout Screens'].map((playlistName, k) => ({
            channelName: channel.channelName,
            playlistName,
            blockName: `Block ${k + 1}`,
            totalPlay: 40 + (((index + 1) * 37 + k * 11) % 400),
            startDate,
            endDate,
        })),
    );
}

/**
 * Builds the report rows a Channel Reports request asks for: its window, narrowed by its search term.
 *
 * @param req - Mock request carrying the content id, `startDate`, `endDate` and `search`.
 * @returns The rows whose channel, playlist or block name holds the search term.
 */
function searchChannelContentReports(req: MockRequest): ApiChannelContentReport[] {
    const rows: ApiChannelContentReport[] = channelContentReports(
        req.params['contentId'],
        req.query.get('startDate') ?? daysAgo(30).slice(0, 10),
        req.query.get('endDate') ?? daysAgo(0).slice(0, 10),
    );
    const search: string = req.query.get('search')?.trim().toLowerCase() ?? '';
    if (!search) return rows;

    return rows.filter((row) =>
        [row.channelName, row.playlistName, row.blockName].some((value) =>
            value.toLowerCase().includes(search),
        ),
    );
}

/** Playlist names used by the mock Playing Where tree. */
const PLAYING_WHERE_PLAYLIST_NAMES: string[] = [
    'Lobby Loop',
    'Morning Rotation',
    'Weekend Promos',
    'Waiting Room Mix',
];

/** Block names used by the mock Playing Where tree. */
const PLAYING_WHERE_BLOCK_NAMES: string[] = ['Main Block', 'Promo Block', 'Evening Block'];

/** Host names used by the mock Playing Where tree. */
const PLAYING_WHERE_HOST_NAMES: string[] = [
    'Riverside Plaza',
    'Oak Street Cafe',
    'Pine Mall',
    'Willow Park Clinic',
    'Cedar Point Gym',
    'Birch Lane Market',
    'Elm Court Offices',
    'Aspen Ridge Diner',
];

/**
 * Builds the dealer → playlist → block → host → license tree a channel plays in.
 *
 * @param channelId - The channel id.
 * @returns The dealer roots, or an empty list for every third channel.
 */
function playingWhere(channelId: string): ApiChannelPlayingWhereDealer[] {
    const index: number = channelStore.all().findIndex((c) => c.channelId === channelId);
    if (index < 0 || index % 3 === 2) return [];
    const dealerCount: number = 3 + (index % 4);
    return MOCK_MEDIA_DEALER_IDS.slice(0, dealerCount).map((dealerId, d) => ({
        dealerId,
        dealerName: MOCK_MEDIA_DEALER_NAMES[d],
        playlists: Array.from({ length: 1 + ((d + index) % 2) }, (_p, p) => ({
            playlistId: uid(12, d * 10 + p + 1),
            playlistName:
                PLAYING_WHERE_PLAYLIST_NAMES[(d + p) % PLAYING_WHERE_PLAYLIST_NAMES.length],
            blocks: Array.from({ length: 1 + ((d + p) % 2) }, (_b, b) => ({
                blockId: uid(13, d * 100 + p * 10 + b + 1),
                blockName: PLAYING_WHERE_BLOCK_NAMES[(p + b) % PLAYING_WHERE_BLOCK_NAMES.length],
                hosts: Array.from({ length: 1 + ((d + b) % 2) }, (_h, h) => {
                    const hostNumber: number = d * 100 + p * 10 + b * 2 + h + 1;
                    const hostName: string =
                        PLAYING_WHERE_HOST_NAMES[
                            (d * 2 + p + b + h) % PLAYING_WHERE_HOST_NAMES.length
                        ];
                    return {
                        hostId: uid(10, hostNumber + 10),
                        hostName,
                        licenses: Array.from({ length: 2 + (h % 2) }, (_l, l) => ({
                            licenseId: uid(14, hostNumber * 10 + l + 1),
                            licenseAlias: `Screen ${d + 1}${String.fromCharCode(65 + h * 3 + l)}`,
                        })),
                    };
                }),
            })),
        })),
    }));
}

/** Builds a Blob response of a CSV export. */
function csvBlob(header: string, rows: string[]): Blob {
    return new Blob([[header, ...rows].join('\n')], { type: 'text/csv' });
}

/** Builds the 1x1 PNG blob. */
function pixelBlob(): Blob {
    const binary: string = atob(PIXEL_PNG_BASE64);
    const bytes: Uint8Array<ArrayBuffer> = new Uint8Array(binary.length);
    for (let i = 0; i < binary.length; i += 1) bytes[i] = binary.charCodeAt(i);
    return new Blob([bytes], { type: 'image/png' });
}

/** Acknowledgement body for mutations that return nothing meaningful. */
function ack(): unknown {
    return single({ message: 'OK' });
}

/** Reads the request body as a typed object. */
function bodyOf<T>(req: MockRequest): T {
    return (req.body ?? {}) as T;
}

/** Mock routes for channels, collections, channel library, media library, folders and AI. */
export const MEDIA_MOCK_ROUTES: MockRoute[] = [
    { method: 'GET', path: '/api/genres', handler: () => list(MOCK_GENRES) },

    { method: 'GET', path: '/api/channels', handler: (req) => listChannels(req) },
    {
        method: 'POST',
        path: '/api/channels/channel-gallery',
        handler: (req) => {
            const body = bodyOf<{
                search?: string;
                page?: number;
                limit?: number;
                sortBy?: string;
                sortOrder?: string;
            }>(req);
            const fromObject: Record<string, string> = {};
            Object.entries(body).forEach(([key, value]) => {
                if (value !== undefined && value !== null && typeof value !== 'object') {
                    fromObject[key] = String(value);
                }
            });
            return query(
                channelStore.all().map(toChannelSummary),
                {
                    ...req,
                    query: new HttpParams({ fromObject }),
                    filters: null,
                },
                ['channelName', 'description'],
            );
        },
    },
    {
        method: 'POST',
        path: '/api/channels',
        handler: (req) => {
            const body = bodyOf<CreateChannelRequest>(req);
            const created: MockChannel = channelStore.create({
                channelName: 'Untitled Channel',
                description: '',
                genreIds: [],
                thumbnailUrl: 'https://picsum.photos/seed/new-channel/640/360',
                isHero: false,
                createdBy: toMockCreatorId(body.createdBy),
                createdAt: new Date().toISOString(),
                contents: [],
                ...channelPatch(body),
            });
            return { data: toChannelDetail(created) };
        },
    },
    {
        method: 'GET',
        path: '/api/channels/:id/contents',
        handler: (req) => {
            const channel: MockChannel | undefined = channelStore.get(req.params['id']);
            if (!channel) return list([]);
            const rows: ApiChannelContentRow[] = toContentRows(channel);
            const paged = query(rows, req, ['content.title', 'content.fileName']);
            return {
                data: { ...toChannelDetail(channel), contents: paged.data },
                meta: paged.meta,
            };
        },
    },
    {
        method: 'GET',
        path: '/api/channels/:id/playing-where',
        handler: (req) => playingWhere(req.params['id']),
    },
    {
        method: 'POST',
        path: '/api/channels/:id/contents/bulk-delete',
        handler: (req) => {
            const channel: MockChannel | undefined = channelStore.get(req.params['id']);
            const ids: string[] = bodyOf<{ contentIds?: string[] }>(req).contentIds ?? [];
            if (channel) {
                channelStore.update(channel.channelId, {
                    contents: renumber(channel.contents.filter((m) => !ids.includes(m.contentId))),
                });
            }
            return ack();
        },
    },
    {
        method: 'POST',
        path: '/api/channels/:id/contents',
        handler: (req) => {
            const channel: MockChannel | undefined = channelStore.get(req.params['id']);
            const added: { contentId: string; duration: number }[] =
                bodyOf<{ contents?: { contentId: string; duration: number }[] }>(req).contents ??
                [];
            if (channel) {
                const base: number = channel.contents.length;
                channelStore.update(channel.channelId, {
                    contents: [
                        ...channel.contents,
                        ...added.map((item, k) => ({ ...item, sequenceOrder: base + k + 1 })),
                    ],
                });
            }
            return ack();
        },
    },
    {
        method: 'DELETE',
        path: '/api/channels/:id/users/:userId',
        handler: (req) => {
            channelStore.remove(req.params['id']);
            return ack();
        },
    },
    {
        method: 'GET',
        path: '/api/channels/:id',
        handler: (req) => {
            const channel: MockChannel | undefined = channelStore.get(req.params['id']);
            return { data: toChannelDetail(channel ?? channelStore.all()[0]) };
        },
    },
    {
        method: 'PATCH',
        path: '/api/channels/:id',
        handler: (req) => {
            const updated: MockChannel | undefined = channelStore.update(
                req.params['id'],
                channelPatch(bodyOf<CreateChannelRequest>(req)),
            );
            return { data: toChannelDetail(updated ?? channelStore.all()[0]) };
        },
    },
    {
        method: 'DELETE',
        path: '/api/channels/:id',
        handler: (req) => {
            channelStore.remove(req.params['id']);
            return ack();
        },
    },

    {
        method: 'POST',
        path: '/api/channel/channel-contents',
        handler: (req) => {
            const bodyFilters: Record<string, unknown> | undefined = bodyOf<{
                filters?: Record<string, unknown>;
            }>(req).filters;
            const id: string | null = filterId(bodyFilters?.['contentId']);
            const rows = id
                ? channelsHoldingContent(id).map((c) => ({
                      channelId: c.channelId,
                      channelName: c.channelName,
                      contentId: id,
                  }))
                : [];
            return list(rows);
        },
    },
    {
        method: 'PATCH',
        path: '/api/channel-contents/:channelId/reorder',
        handler: (req) => {
            const channel: MockChannel | undefined = channelStore.get(req.params['channelId']);
            const order: string[] =
                bodyOf<{ orderedContentIds?: string[] }>(req).orderedContentIds ?? [];
            if (channel) {
                channelStore.update(channel.channelId, {
                    contents: channel.contents.map((m) => ({
                        ...m,
                        sequenceOrder: order.indexOf(m.contentId) + 1 || m.sequenceOrder + 1000,
                    })),
                });
                const next: MockChannel | undefined = channelStore.get(channel.channelId);
                if (next)
                    channelStore.update(channel.channelId, { contents: renumber(next.contents) });
            }
            return ack();
        },
    },
    {
        method: 'PATCH',
        path: '/api/channel-contents/:channelId/:contentId',
        handler: (req) => {
            const channel: MockChannel | undefined = channelStore.get(req.params['channelId']);
            const duration: number | undefined = bodyOf<{ duration?: number }>(req).duration;
            if (channel && duration !== undefined) {
                channelStore.update(channel.channelId, {
                    contents: channel.contents.map((m) =>
                        m.contentId === req.params['contentId'] ? { ...m, duration } : m,
                    ),
                });
            }
            return ack();
        },
    },
    {
        method: 'DELETE',
        path: '/api/channel-contents/:channelId/:contentId',
        handler: (req) => {
            const channel: MockChannel | undefined = channelStore.get(req.params['channelId']);
            if (channel) {
                channelStore.update(channel.channelId, {
                    contents: renumber(
                        channel.contents.filter((m) => m.contentId !== req.params['contentId']),
                    ),
                });
            }
            return ack();
        },
    },

    {
        method: 'GET',
        path: '/api/collections',
        handler: (req) =>
            query(collectionStore.all().map(toCollectionRow), req, ['collectionName']),
    },
    {
        method: 'GET',
        path: '/api/collections/channels',
        handler: (req) =>
            query(collectionStore.all().map(toCollectionDetails), req, ['collectionName']),
    },
    {
        method: 'PATCH',
        path: '/api/collections/reorder',
        handler: (req) => {
            const ids: string[] =
                bodyOf<{ orderedCollectionIds?: string[] }>(req).orderedCollectionIds ?? [];
            ids.forEach((id, index) => collectionStore.update(id, { position: index + 1 }));
            return ack();
        },
    },
    {
        method: 'POST',
        path: '/api/collections',
        handler: (req) => {
            const body = bodyOf<CreateCollectionRequest>(req);
            const created: MockCollection = collectionStore.create({
                collectionName: body.collectionName,
                position: body.position,
                isVisible: body.isVisible,
                isFeatured: false,
                isHero: false,
                createdBy: toMockCreatorId(body.createdBy),
                createdAt: new Date().toISOString(),
                updatedAt: new Date().toISOString(),
                channels: (body.channels ?? []).map((c) => ({
                    channelId: c.channelId,
                    sequenceOrder: c.sequenceOrder,
                })),
            });
            return single(toCollectionRow(created));
        },
    },
    {
        method: 'GET',
        path: '/api/collections/:id/channels',
        handler: (req) => {
            const collection: MockCollection | undefined = collectionStore.get(req.params['id']);
            return query(collection ? collectionWrappers(collection) : [], req, [
                'channel.channelName',
            ]);
        },
    },
    {
        method: 'POST',
        path: '/api/collections/:id/channels',
        handler: (req) => {
            const collection: MockCollection | undefined = collectionStore.get(req.params['id']);
            const added: { channelId: string; sequenceOrder: number }[] =
                bodyOf<{ channels?: { channelId: string; sequenceOrder: number }[] }>(req)
                    .channels ?? [];
            if (collection) {
                const known: Set<string> = new Set(collection.channels.map((c) => c.channelId));
                collectionStore.update(collection.collectionId, {
                    channels: renumberCollectionChannels([
                        ...collection.channels,
                        ...added.filter((c) => !known.has(c.channelId)),
                    ]),
                });
            }
            return ack();
        },
    },
    {
        method: 'PATCH',
        path: '/api/collections/:id/channels/reorder',
        handler: (req) => {
            const collection: MockCollection | undefined = collectionStore.get(req.params['id']);
            const moves: CollectionChannelOrder[] =
                bodyOf<{ channels?: CollectionChannelOrder[] }>(req).channels ?? [];
            if (collection) {
                collectionStore.update(collection.collectionId, {
                    channels: renumberCollectionChannels(
                        collection.channels.map((ref) => {
                            const move: CollectionChannelOrder | undefined = moves.find(
                                (m) => m.channelId === ref.channelId,
                            );
                            return move
                                ? {
                                      ...ref,
                                      sequenceOrder:
                                          move.order +
                                          (ref.sequenceOrder < move.order ? 0.5 : -0.5),
                                  }
                                : ref;
                        }),
                    ),
                });
            }
            return ack();
        },
    },
    {
        method: 'GET',
        path: '/api/collections/:id',
        handler: (req) => {
            const collection: MockCollection | undefined = collectionStore.get(req.params['id']);
            return single(toCollectionDetails(collection ?? collectionStore.all()[0]));
        },
    },
    {
        method: 'PATCH',
        path: '/api/collections/:id',
        handler: (req) => {
            const body = bodyOf<UpdateCollectionRequest>(req);
            const updated: MockCollection | undefined = collectionStore.update(req.params['id'], {
                ...body,
                updatedAt: new Date().toISOString(),
            });
            return single(updated ? toCollectionRow(updated) : {});
        },
    },
    {
        method: 'DELETE',
        path: '/api/collections/:id',
        handler: (req) => {
            collectionStore.remove(req.params['id']);
            return ack();
        },
    },
    {
        method: 'DELETE',
        path: '/api/channel-collections/:collectionId/:channelId',
        handler: (req) => {
            const collection: MockCollection | undefined = collectionStore.get(
                req.params['collectionId'],
            );
            if (collection) {
                collectionStore.update(collection.collectionId, {
                    channels: renumberCollectionChannels(
                        collection.channels.filter((c) => c.channelId !== req.params['channelId']),
                    ),
                });
            }
            return ack();
        },
    },

    {
        method: 'GET',
        path: '/api/channel-library/stats',
        handler: () => single(channelLibraryStats()),
    },
    {
        method: 'GET',
        path: '/api/channel-library/hero',
        handler: () =>
            list(
                heroContentIds.flatMap((id) => {
                    const content: ChannelApiContent | undefined = channelContentStore.get(id);
                    return content
                        ? [
                              {
                                  ...content,
                                  isVisible: parseMetadata(content.metadata)['isVisible'] !== false,
                              },
                          ]
                        : [];
                }),
            ),
    },
    {
        method: 'POST',
        path: '/api/channel-library/hero',
        handler: (req) => {
            heroContentIds = (bodyOf<{ contentIds?: string[] }>(req).contentIds ?? []).slice(0, 5);
            return ack();
        },
    },
    {
        method: 'PATCH',
        path: '/api/channel-library/hero/reorder',
        handler: (req) => {
            heroContentIds = bodyOf<{ contentIds?: string[] }>(req).contentIds ?? heroContentIds;
            return ack();
        },
    },
    {
        method: 'POST',
        path: '/api/channel-library/suggest-name',
        handler: (req) => {
            const body = bodyOf<{ title?: string; fileType?: string }>(req);
            return single(
                suggestFor(
                    body.title ?? 'Untitled',
                    body.fileType ?? 'video/mp4',
                    channelContentStore.all().map((c) => c.title),
                ),
            );
        },
    },
    {
        method: 'POST',
        path: '/api/channel-library/bulk-delete',
        handler: (req) => {
            const ids: string[] = bodyOf<{ contentIds?: string[] }>(req).contentIds ?? [];
            ids.forEach((id) => channelContentStore.remove(id));
            return single({ message: 'Contents deleted' });
        },
    },
    {
        method: 'GET',
        path: '/api/channel-library',
        handler: (req) => {
            const exclude: string | null = req.query.get('excludeChannelId');
            const channel: MockChannel | undefined = exclude
                ? channelStore.get(exclude)
                : undefined;
            const taken: Set<string> = new Set(channel?.contents.map((m) => m.contentId) ?? []);
            return query(
                channelContentStore.all().filter((c) => !taken.has(c.contentId)),
                req,
                ['title', 'fileName'],
            );
        },
    },
    {
        method: 'POST',
        path: '/api/channel-library',
        handler: (req) => {
            const body = bodyOf<CreateContentDto>(req);
            const created: ChannelApiContent = channelContentStore.create({
                title: body.title,
                description: body.description ?? '',
                fileName: body.fileName,
                fileType: body.fileType,
                fileSize: body.fileSize,
                url: body.url ?? '',
                thumbnail: body.thumbnail ?? body.url ?? '',
                duration: body.duration ?? 0,
                isProtected: body.isProtected ?? false,
                isConverted: body.isConverted ?? true,
                isChannel: true,
                metadata: parseMetadata(body.metadata),
                ownerId: body.ownerId ?? MOCK_MEDIA_DEALER_IDS[0],
                ownerName: 'Northwind Displays',
                createdBy: toMockCreatorId(body.createdBy),
                createdAt: new Date().toISOString(),
            });
            return single(created);
        },
    },
    {
        method: 'GET',
        path: '/api/channel-library/:contentId/channels',
        handler: (req) => {
            const rows: ApiContentChannel[] = channelsHoldingContent(req.params['contentId']).map(
                (channel) => {
                    const detail: ApiChannelDetail = toChannelDetail(channel);
                    const genreNames: string = channel.genreIds
                        .map((id) => MOCK_GENRES.find((g) => g.genreId === id)?.genreName ?? '')
                        .filter(Boolean)
                        .join(', ');
                    return {
                        channelId: channel.channelId,
                        channelName: channel.channelName,
                        description: channel.description,
                        genreIds: channel.genreIds,
                        genreNames,
                        duration: detail.duration,
                        totalContents: detail.totalContents,
                        shortestContent: detail.shortestContent,
                        longestContent: detail.longestContent,
                        suggestedMinimumPlayTime: detail.suggestedMinimumPlayTime,
                        thumbnailUrl: channel.thumbnailUrl,
                        isHero: channel.isHero,
                        metadata: {},
                        createdAt: channel.createdAt,
                        createdBy: channel.createdBy,
                        createdByName: 'Alex Morgan',
                        updatedAt: channel.updatedAt,
                        updatedBy: channel.createdBy,
                        deletedAt: null,
                        deletedBy: null,
                    };
                },
            );
            return rows;
        },
    },
    {
        method: 'GET',
        path: '/api/channel-library/:contentId/reports/export',
        handler: (req) =>
            csvBlob(
                'channelName,playlistName,blockName,totalPlay,startDate,endDate',
                searchChannelContentReports(req).map((row) =>
                    [
                        row.channelName,
                        row.playlistName,
                        row.blockName,
                        row.totalPlay,
                        row.startDate,
                        row.endDate,
                    ].join(','),
                ),
            ),
    },
    {
        method: 'GET',
        path: '/api/channel-library/:contentId/reports',
        handler: (req) => searchChannelContentReports(req),
    },
    {
        method: 'GET',
        path: '/api/channel-library/:contentId',
        handler: (req) =>
            single(
                channelContentStore.get(req.params['contentId']) ?? channelContentStore.all()[0],
            ),
    },
    {
        method: 'PATCH',
        path: '/api/channel-library/:contentId',
        handler: (req) => {
            const updated: ChannelApiContent | undefined = channelContentStore.update(
                req.params['contentId'],
                bodyOf<Partial<ChannelApiContent>>(req),
            );
            return single(updated ?? {});
        },
    },
    {
        method: 'DELETE',
        path: '/api/channel-library/:contentId',
        handler: (req) => {
            channelContentStore.remove(req.params['contentId']);
            return single({ message: 'Content deleted' });
        },
    },
    {
        method: 'PATCH',
        path: '/api/contents/:contentId',
        handler: (req) => {
            const body = bodyOf<ContentRecordPatch>(req);
            const updated: ChannelApiContent | undefined = channelContentStore.update(
                req.params['contentId'],
                { ...body, metadata: parseMetadata(body.metadata) },
            );
            return single(updated ?? {});
        },
    },

    {
        method: 'GET',
        path: '/api/media-library/stats',
        handler: () => {
            const stats: ApiContentStats = mediaStats();
            return { ...single(stats), totalContents: stats.totalContents };
        },
    },
    {
        method: 'GET',
        path: '/api/media-library/suggest-name',
        handler: (req) =>
            single(
                suggestFor(
                    req.query.get('title') ?? 'Untitled',
                    req.query.get('fileType') ?? 'video/mp4',
                    mediaStore.all().map((c) => c.title),
                ),
            ),
    },
    {
        method: 'POST',
        path: '/api/media-library/bulk-delete',
        handler: (req) => {
            const ids: string[] = bodyOf<{ contentIds?: string[] }>(req).contentIds ?? [];
            ids.forEach((id) => mediaStore.remove(id));
            return single({ message: 'Contents deleted' });
        },
    },
    { method: 'GET', path: '/api/media-library', handler: (req) => listMedia(req) },
    {
        method: 'POST',
        path: '/api/media-library/:contentId/archive',
        handler: (req) => {
            const updated: ApiContent | undefined = mediaStore.update(req.params['contentId'], {
                isArchived: true,
                archivedAt: new Date().toISOString(),
                archivedBy: MOCK_MEDIA_USER_ID,
            });
            return single(updated ?? {});
        },
    },
    {
        method: 'POST',
        path: '/api/media-library/:contentId/restore',
        latencyMs: RESTORE_LATENCY_MS,
        handler: (req) => {
            const updated: ApiContent | undefined = mediaStore.update(req.params['contentId'], {
                isArchived: false,
                archivedAt: undefined,
                archivedBy: undefined,
            });
            return single(updated ?? {});
        },
    },
    {
        method: 'POST',
        path: '/api/media-library',
        handler: (req) => {
            const body = bodyOf<
                Partial<ApiContent> & {
                    contentAssignments?: { dealerId?: string; advertiserId?: string | null };
                }
            >(req);
            const { contentAssignments, ...fields } = body;
            const created: ApiContent = mediaStore.create({
                ...fields,
                ownerId: contentAssignments?.dealerId ?? fields.ownerId ?? MOCK_MEDIA_DEALER_IDS[0],
                ownerName: 'Northwind Displays',
                metadata: parseMetadata(fields.metadata),
                assignmentCount: { playlist: 0, host: 0, screen: 0, license: 0 },
                createdAt: new Date().toISOString(),
                createdByName: 'Alex Morgan',
            });
            if (contentAssignments?.advertiserId) {
                recordAdvertiserUpload(contentAssignments.advertiserId, {
                    contentId: created.contentId,
                    fileName: created.fileName ?? created.title ?? 'Upload',
                    fileType: created.fileType ?? 'image/png',
                    thumbnail: created.thumbnail ?? undefined,
                    duration: created.duration,
                    fileSize: created.fileSize ?? 0,
                });
            }
            return single(created);
        },
    },
    {
        method: 'GET',
        path: '/api/media-library/:contentId/folders',
        handler: (req) => {
            const folderIds: Set<string> = new Set(
                folderContentStore
                    .all()
                    .filter((row) => row.contentId === req.params['contentId'])
                    .map((row) => row.folderId),
            );
            const rows: ApiContentFolder[] = folderStore
                .all()
                .filter((f) => folderIds.has(f.folderId))
                .map((f) => ({
                    folderId: f.folderId,
                    folderName: f.folderName,
                    ownerId: f.ownerId,
                    hostLocationId: f.hostLocationId ?? '',
                    advertiserId: f.advertiserId ?? '',
                    createdAt: f.createdAt,
                    createdBy: f.createdBy,
                }));
            return query(rows, req, ['folderName']);
        },
    },
    {
        method: 'GET',
        path: '/api/media-library/:contentId/playlists',
        handler: (req) => {
            const rows: ApiContentPlaylist[] = [
                { playlistName: 'Lobby Loop', businessName: 'Riverside Plaza' },
                { playlistName: 'Checkout Screens', businessName: 'Oak Street Cafe' },
                { playlistName: 'Window Display', businessName: 'Pine Mall' },
            ];
            return query(rows, req, ['playlistName', 'businessName']);
        },
    },
    {
        method: 'GET',
        path: '/api/media-library/:contentId/reports',
        handler: (req) => {
            const rows: ApiContentReport[] = [
                ['Riverside Plaza', 'Lobby Loop', 312, 9360],
                ['Oak Street Cafe', 'Checkout Screens', 188, 5640],
                ['Pine Mall', 'Window Display', 254, 7620],
            ].map(([hostName, playlist, totalPlay, totalDuration]) => ({
                hostName: String(hostName),
                playlist: String(playlist),
                totalPlay: Number(totalPlay),
                totalDuration: Number(totalDuration),
                startDate: req.query.get('startDate'),
                endDate: req.query.get('endDate'),
            }));
            return query(rows, req, ['hostName', 'playlist']);
        },
    },
    {
        method: 'GET',
        path: '/api/media-library/:contentId/playing-where',
        handler: (req) => {
            const rows: ApiContentPlayingWhere[] = [
                { licenseAlias: 'Screen 1A', hostName: 'Riverside Plaza', screenName: 'Entrance' },
                { licenseAlias: 'Screen 1B', hostName: 'Riverside Plaza', screenName: 'Lobby' },
                { licenseAlias: 'Screen 2A', hostName: 'Oak Street Cafe', screenName: 'Counter' },
                { licenseAlias: 'Screen 3A', hostName: 'Pine Mall', screenName: 'Atrium' },
            ];
            return query(rows, req, ['licenseAlias', 'hostName', 'screenName']);
        },
    },
    {
        method: 'GET',
        path: '/api/media-library/:contentId/:segment/export',
        handler: (req) =>
            csvBlob('hostName,playlist,totalPlay', [
                'Riverside Plaza,Lobby Loop,312',
                'Oak Street Cafe,Checkout Screens,188',
                `Segment,${req.params['segment']},0`,
            ]),
    },
    {
        method: 'GET',
        path: '/api/media-library/:contentId',
        handler: (req) => single(mediaStore.get(req.params['contentId']) ?? mediaStore.all()[0]),
    },
    {
        method: 'PATCH',
        path: '/api/media-library/:contentId',
        handler: (req) => {
            const updated: ApiContent | undefined = mediaStore.update(
                req.params['contentId'],
                bodyOf<Partial<ApiContent>>(req),
            );
            return single(updated ?? {});
        },
    },
    {
        method: 'DELETE',
        path: '/api/media-library/:contentId',
        handler: (req) => {
            mediaStore.remove(req.params['contentId']);
            return null;
        },
    },

    {
        method: 'GET',
        path: '/api/folders',
        handler: (req) => {
            const dealerId: string | null = req.query.get('dealerId');
            const source: ApiFolder[] = folderStore
                .all()
                .filter((f) => !dealerId || f.ownerId === dealerId)
                .map(withCounts);
            return query(source, req, ['folderName']);
        },
    },
    {
        method: 'POST',
        path: '/api/folders',
        handler: (req) => {
            const body = bodyOf<CreateFolderDto>(req);
            const created: ApiFolder = folderStore.create({
                folderName: body.folderName,
                ownerId: body.ownerId,
                hostLocationId: body.hostLocationId ?? null,
                advertiserId: body.advertiserId ?? null,
                createdBy: body.createdBy,
                createdAt: new Date().toISOString(),
            });
            return single(withCounts(created));
        },
    },
    {
        method: 'POST',
        path: '/api/folders/:folderId/clone',
        handler: (req) => {
            const source: ApiFolder | undefined = folderStore.get(req.params['folderId']);
            if (!source) return single({});
            const { folderId: _sourceId, ...fields } = source;
            const baseName = source.folderName.replace(/ (d+)$/, '');
            const takenNames = new Set(folderStore.all().map((f) => f.folderName));
            let copyNumber = 1;
            while (takenNames.has(`${baseName} (${copyNumber})`)) copyNumber++;
            const stored: ApiFolder = folderStore.create({
                ...fields,
                folderName: `${baseName} (${copyNumber})`,
                createdAt: new Date().toISOString(),
            });
            folderContents(source.folderId).forEach((c) =>
                associate(stored.folderId, c.contentId, source.createdBy),
            );
            return single(withCounts(stored));
        },
    },
    {
        method: 'GET',
        path: '/api/folders/:folderId/contents',
        handler: (req) => query(folderContents(req.params['folderId']), req, ['title', 'fileName']),
    },
    {
        method: 'POST',
        path: '/api/folders/:folderId/contents/bulk-assign',
        handler: (req) => {
            const ids: string[] = bodyOf<{ contentIds?: string[] }>(req).contentIds ?? [];
            ids.forEach((id) => associate(req.params['folderId'], id, MOCK_MEDIA_USER_ID));
            return ack();
        },
    },
    {
        method: 'POST',
        path: '/api/folders/:folderId/contents/bulk-delete',
        handler: (req) => {
            const ids: string[] = bodyOf<{ contentIds?: string[] }>(req).contentIds ?? [];
            ids.forEach((id) => dissociate(req.params['folderId'], id));
            return ack();
        },
    },
    {
        method: 'GET',
        path: '/api/folders/:folderId',
        handler: (req) =>
            single(withCounts(folderStore.get(req.params['folderId']) ?? folderStore.all()[0])),
    },
    {
        method: 'PATCH',
        path: '/api/folders/:folderId',
        handler: (req) => {
            const body = bodyOf<UpdateFolderDto>(req);
            const updated: ApiFolder | undefined = folderStore.update(req.params['folderId'], {
                folderName: body.folderName,
                ownerId: body.ownerId,
                hostLocationId: body.hostLocationId ?? null,
                advertiserId: body.advertiserId ?? null,
                updatedBy: body.updatedBy,
                updatedAt: new Date().toISOString(),
            });
            return single(updated ? withCounts(updated) : {});
        },
    },
    {
        method: 'DELETE',
        path: '/api/folders/:folderId',
        handler: (req) => {
            folderStore.remove(req.params['folderId']);
            folderContentStore
                .all()
                .filter((row) => row.folderId === req.params['folderId'])
                .forEach((row) => folderContentStore.remove(row.folderContentId));
            return null;
        },
    },
    {
        method: 'POST',
        path: '/api/folder-contents',
        handler: (req) => {
            const body = bodyOf<CreateFolderContentDto>(req);
            return single(associate(body.folderId, body.contentId, body.createdBy));
        },
    },
    {
        method: 'DELETE',
        path: '/api/folder-contents/:folderId/:contentId',
        handler: (req) => {
            dissociate(req.params['folderId'], req.params['contentId']);
            return null;
        },
    },

    { method: 'GET', path: '/api/media/thumbnail', handler: () => pixelBlob() },
    {
        method: 'POST',
        path: '/api/ai/moderate',
        handler: () => ({ results: [{ flagged: false }] }),
    },
];
