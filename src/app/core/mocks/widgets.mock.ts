/** Core Imports */
import {
    ApiWidget,
    ApiWidgetFeed,
    ApiWidgetTemplate,
    CreateWidgetFeedDto,
    NewsProvider,
    UpdateWidgetFeedDto,
    WidgetFeedType,
    WidgetTemplateTheme,
} from '@core/services/widgets/widgets.interfaces';

/** Local Imports */
import { MockRequest, MockRoute } from './mock-backend.types';
import { createStore, list, matchesFilters, single } from './mock-backend.util';

/** Folder of the template thumbnails. */
const TEMPLATE_IMAGES: string = 'assets/images/widget-templates';

/** Thumbnail of a Feed widget, which has no template. */
const FEED_THUMBNAIL: string = `${TEMPLATE_IMAGES}/feed.svg`;

/** Logo of the seeded weather feeds that brand with a logo. */
const SAMPLE_LOGO: string = `${TEMPLATE_IMAGES}/sample-logo.svg`;

/** Code of the seeded widget-code feed. */
const SAMPLE_WIDGET_CODE: string = [
    '<div class="sign">Showroom Open</div>',
    '<style>',
    '  body { margin: 0; display: grid; place-items: center; height: 100vh; background: #091635; }',
    '  .sign { font: 800 64px sans-serif; color: #fff; }',
    '</style>',
].join('\n');

/**
 * Builds the id the shared mock dealers use.
 *
 * @param index - One-based dealer number.
 * @returns The dealer id.
 */
function dealerId(index: number): string {
    return `00000001-0000-4000-8000-${index.toString(16).padStart(12, '0')}`;
}

/** Dealers that own the seeded feeds, matching the shared mock dealers. */
const DEALERS: Array<{ dealerId: string; dealerName: string }> = [
    'Lone Star Signage LLC',
    'Sunbelt Digital Media',
    'Great Lakes Display Co',
    'Pacific Coast Screens',
    'Empire State Visuals Inc',
    'Peach State Media Group',
    'Rocky Mountain Signals',
].map((dealerName, index) => ({ dealerId: dealerId(index + 1), dealerName }));

/** Seeded templates as `[kind, id, name, theme]`. */
const TEMPLATE_SEED: Array<['weather' | 'news', string, string, WidgetTemplateTheme]> = [
    ['weather', 'current-clay-garden', 'Current Clay Garden', 'light'],
    ['weather', 'current-clean-cards', 'Current Clean Cards', 'light'],
    ['weather', 'current-clean-centered-dark', 'Current Clean Centered Dark', 'dark'],
    ['weather', 'current-clean-panel-dark', 'Current Clean Panel Dark', 'dark'],
    ['weather', 'current-clean-split-dark', 'Current Clean Split Dark', 'dark'],
    ['weather', 'current-editorial-dark', 'Current Editorial Dark', 'dark'],
    ['weather', 'current-glass', 'Current Glass', 'light'],
    ['weather', 'current-glass-dark', 'Current Glass Dark', 'dark'],
    ['weather', 'current-glass-split', 'Current Glass Split', 'light'],
    ['weather', 'current-observatory-dark', 'Current Observatory Dark', 'dark'],
    ['weather', 'current-paper-dark', 'Current Paper Dark', 'dark'],
    ['weather', 'current-pastel', 'Current Pastel', 'light'],
    ['weather', 'current-sky-dark', 'Current Sky Dark', 'dark'],
    ['weather', 'forecast-columns-dark', 'Forecast Columns Dark', 'dark'],
    ['weather', 'forecast-departures-dark', 'Forecast Departures Dark', 'dark'],
    ['weather', 'forecast-editorial-dark', 'Forecast Editorial Dark', 'dark'],
    ['weather', 'forecast-list', 'Forecast List', 'light'],
    ['weather', 'forecast-outlook', 'Forecast Outlook', 'light'],
    ['weather', 'forecast-outlook-dark', 'Forecast Outlook Dark', 'dark'],
    ['weather', 'forecast-pastel', 'Forecast Pastel', 'light'],
    ['weather', 'forecast-pixel-dark', 'Forecast Pixel Dark', 'dark'],
    ['weather', 'forecast-riso-dark', 'Forecast Riso Dark', 'dark'],
    ['news', 'digital-paper', 'Digital Paper', 'dark'],
    ['news', 'split-editorial', 'Split Editorial', 'light'],
    ['news', 'ticker-band', 'Ticker Band', 'dark'],
];

/** Every template. */
const TEMPLATES: ApiWidgetTemplate[] = TEMPLATE_SEED.map(([kind, id, name, theme]) => ({
    templateId: id,
    kind,
    name,
    theme,
    layout: kind === 'news' ? 'news' : id.startsWith('forecast') ? 'forecast' : 'current',
    imageUrl: `${TEMPLATE_IMAGES}/${kind}/${id}.jpg`,
    previewUrl: `${TEMPLATE_IMAGES}/${kind}/${id}.jpg`,
}));

/** The widget catalog, without the per-user counts. */
const CATALOG: Array<Omit<ApiWidget, 'dealerCount' | 'feedCount'>> = [
    {
        widgetId: 'widget-weather',
        kind: 'weather',
        name: 'Weather',
        category: 'Utility',
        description:
            'Live local weather with an hourly and 7-day forecast and animated condition icons.',
        summary:
            'Live local weather with current conditions or a multi-day forecast, shown in the template you pick.',
        version: '2.4.0',
        updatedAt: '2026-08-11T09:00:00.000Z',
        playlistCount: 4,
        screenCount: 612,
        isEnabled: true,
    },
    {
        widgetId: 'widget-news',
        kind: 'news',
        name: 'News',
        category: 'News',
        description:
            'Show the latest local and national headlines with images from trusted news sources.',
        summary:
            'Full-screen news for player screens: one story at a time from a publication’s feed, shown in the template you pick.',
        version: '1.3.0',
        updatedAt: '2026-08-11T09:00:00.000Z',
        playlistCount: 2,
        screenCount: 388,
        isEnabled: true,
    },
    {
        widgetId: 'widget-feed',
        kind: 'feed',
        name: 'Feed',
        category: 'Media',
        description:
            'Frame a filler, image, video or live stream from a URL, or run pasted widget code.',
        summary:
            'Frames a screen from a URL (filler, image, video or live stream), or runs widget code you paste in. No template needed.',
        version: '1.0.0',
        updatedAt: '2026-08-11T09:00:00.000Z',
        playlistCount: 1,
        screenCount: 204,
        isEnabled: true,
    },
];

/**
 * Builds a seeded feed with the empty fields filled in.
 *
 * @param data - The fields that differ.
 * @returns The feed.
 */
function seedFeed(
    data: Partial<ApiWidgetFeed> &
        Pick<ApiWidgetFeed, 'feedId' | 'kind' | 'title' | 'createdAt'> & { dealer: number },
): ApiWidgetFeed {
    const { dealer, ...rest } = data;
    const owner = DEALERS[dealer - 1];
    return {
        thumbnailUrl: thumbnailOf(data.templateId ?? null),
        description: '',
        source: null,
        url: null,
        templateId: null,
        weather: null,
        brand: null,
        news: null,
        feedType: null,
        code: null,
        updatedAt: data.createdAt,
        ...owner,
        ...rest,
    };
}

/**
 * Builds a seeded weather feed.
 *
 * @param feedId - Feed id.
 * @param title - Feed title.
 * @param dealer - One-based dealer number.
 * @param templateId - Template id.
 * @param createdAt - ISO creation time.
 * @param zipCode - Zip code, or an existing address when it starts with `https://`.
 * @param days - Days of forecast.
 * @param description - Optional description.
 * @returns The feed.
 */
function weatherFeed(
    feedId: string,
    title: string,
    dealer: number,
    templateId: string,
    createdAt: string,
    zipCode: string,
    days: number = 4,
    description: string = '',
): ApiWidgetFeed {
    const existing = zipCode.startsWith('https://');
    const canadian = zipCode === 'M5V 2T6';
    return seedFeed({
        feedId,
        kind: 'weather',
        title,
        description,
        dealer,
        createdAt,
        templateId,
        source: existing ? 'existing' : 'generated',
        url: existing ? zipCode : null,
        weather: existing
            ? null
            : {
                  region: canadian ? 'CA' : 'US',
                  unit: canadian ? 'C' : 'F',
                  zipCode,
                  days,
                  location: canadian ? 'Toronto, ON' : null,
                  latitude: canadian ? '43.6532' : null,
                  longitude: canadian ? '-79.3832' : null,
              },
        brand:
            dealer % 2 === 0
                ? { type: 'text', logoUrl: null, text: DEALERS[dealer - 1].dealerName }
                : { type: 'logo', logoUrl: SAMPLE_LOGO, text: null },
    });
}

/**
 * Builds a seeded news feed.
 *
 * @param feedId - Feed id.
 * @param title - Feed title.
 * @param dealer - One-based dealer number.
 * @param templateId - Template id.
 * @param createdAt - ISO creation time.
 * @param address - Generated feed key (its section picks the news source), or an existing address
 * when it has no `rss` or `feed` in it.
 * @param description - Optional description.
 * @returns The feed.
 */
function newsFeed(
    feedId: string,
    title: string,
    dealer: number,
    templateId: string,
    createdAt: string,
    address: string,
    description: string = '',
): ApiWidgetFeed {
    const existing = !/rss|feed/.test(address);
    return seedFeed({
        feedId,
        kind: 'news',
        title,
        description,
        dealer,
        createdAt,
        templateId: existing ? null : templateId,
        source: existing ? 'existing' : 'generated',
        url: existing ? address : null,
        news: existing
            ? null
            : {
                  provider: newsProviderOf(address),
                  results: 3 + (dealer % 3),
                  transitionSeconds: 8,
                  loopCycle: 9,
              },
    });
}

/**
 * Picks a seeded news feed's source from the section in its key.
 *
 * @param address - Generated feed key.
 * @returns The news source.
 */
function newsProviderOf(address: string): NewsProvider {
    const sections: Array<[string, NewsProvider]> = [
        ['local', 'abc'],
        ['business', 'cbs'],
        ['morning', 'google'],
        ['desk', 'cnn'],
        ['sports', 'espn'],
    ];
    return sections.find(([section]) => address.includes(section))?.[1] ?? 'bbc';
}

/**
 * Builds a seeded Feed widget feed.
 *
 * @param feedId - Feed id.
 * @param title - Feed title.
 * @param dealer - One-based dealer number.
 * @param feedType - What it frames.
 * @param createdAt - ISO creation time.
 * @param url - Framed address; ignored for widget code.
 * @param description - Optional description.
 * @returns The feed.
 */
function frameFeed(
    feedId: string,
    title: string,
    dealer: number,
    feedType: WidgetFeedType,
    createdAt: string,
    url: string,
    description: string = '',
): ApiWidgetFeed {
    return seedFeed({
        feedId,
        kind: 'feed',
        title,
        description,
        dealer,
        createdAt,
        feedType,
        url: feedType === 'widget' ? null : url,
        code: feedType === 'widget' ? SAMPLE_WIDGET_CODE : null,
        thumbnailUrl: FEED_THUMBNAIL,
    });
}

/** Seeded feeds. */
const FEED_SEED: ApiWidgetFeed[] = [
    weatherFeed(
        'wx-1001',
        'Showroom General Weather',
        1,
        'current-clean-cards',
        '2026-11-24T09:12:00.000Z',
        '79761',
        4,
        'Weather for the main showroom',
    ),
    weatherFeed(
        'wx-1002',
        'Lobby Forecast',
        2,
        'forecast-outlook',
        '2026-11-21T14:45:00.000Z',
        '33101',
        5,
        '5-day outlook for the lobby screens',
    ),
    weatherFeed(
        'wx-1003',
        'Storefront Weather',
        3,
        'current-glass-dark',
        '2026-11-18T11:30:00.000Z',
        'https://weather.example.com/feeds/storefront',
    ),
    weatherFeed(
        'wx-1004',
        'Patio Weather',
        4,
        'forecast-columns-dark',
        '2026-11-15T16:18:00.000Z',
        '78701',
        3,
        'Outdoor patio display',
    ),
    weatherFeed(
        'wx-1005',
        'Toronto Showroom',
        5,
        'current-observatory-dark',
        '2026-11-12T10:05:00.000Z',
        'M5V 2T6',
        4,
        'Current conditions, Celsius',
    ),
    weatherFeed(
        'wx-1006',
        'Drive-Thru Weather',
        6,
        'forecast-list',
        '2026-11-09T13:22:00.000Z',
        'https://weather.example.com/feeds/drive-thru',
    ),
    weatherFeed(
        'wx-1007',
        'Front Desk Weather',
        7,
        'current-pastel',
        '2026-11-05T08:50:00.000Z',
        '90210',
        4,
        'Calm look for the front desk',
    ),
    weatherFeed(
        'wx-1008',
        'Warehouse Forecast',
        1,
        'forecast-riso-dark',
        '2026-10-26T12:15:00.000Z',
        '79762',
        5,
        'Loading dock screen',
    ),
    weatherFeed(
        'wx-1009',
        'Weekend Forecast',
        1,
        'forecast-pastel',
        '2026-10-22T09:40:00.000Z',
        '79701',
        3,
    ),
    weatherFeed(
        'wx-1010',
        'Pool Deck Weather',
        2,
        'current-glass',
        '2026-10-21T09:40:00.000Z',
        '33139',
    ),
    newsFeed(
        'nw-2001',
        'Local Headlines',
        1,
        'digital-paper',
        '2026-11-25T10:20:00.000Z',
        'https://news.example.com/local/rss',
        'Local stories for the showroom lobby',
    ),
    newsFeed(
        'nw-2002',
        'Business Wire',
        2,
        'split-editorial',
        '2026-11-22T15:05:00.000Z',
        'https://news.example.com/business/rss',
    ),
    newsFeed(
        'nw-2003',
        'Community News',
        3,
        'ticker-band',
        '2026-11-19T09:45:00.000Z',
        'https://screens.example.com/community',
        'Partner news screen',
    ),
    newsFeed(
        'nw-2004',
        'Morning Brief',
        4,
        'ticker-band',
        '2026-11-16T07:30:00.000Z',
        'https://news.example.com/morning/feed.xml',
    ),
    newsFeed(
        'nw-2005',
        'Local Desk',
        5,
        'split-editorial',
        '2026-11-11T13:10:00.000Z',
        'https://news.example.com/desk/rss',
        'Front desk headline rotation',
    ),
    newsFeed(
        'nw-2006',
        'Promo Desk',
        6,
        'digital-paper',
        '2026-11-06T11:55:00.000Z',
        'https://screens.example.com/promos',
    ),
    newsFeed(
        'nw-2007',
        'Industry Updates',
        1,
        'ticker-band',
        '2026-10-24T10:05:00.000Z',
        'https://screens.example.com/industry',
        'Trade news for the warehouse',
    ),
    newsFeed(
        'nw-2008',
        'Sports Headlines',
        1,
        'split-editorial',
        '2026-10-20T10:05:00.000Z',
        'https://news.example.com/sports/rss',
    ),
    frameFeed(
        'fd-3001',
        'Lobby Filler Loop',
        1,
        'filler',
        '2026-11-26T09:15:00.000Z',
        'https://files.example.com/folders/lobby-filler',
        'Default content when nothing is scheduled',
    ),
    frameFeed(
        'fd-3002',
        'Spring Sale Poster',
        2,
        'image',
        '2026-11-24T14:40:00.000Z',
        'https://cdn.example.com/assets/spring-sale.jpg',
    ),
    frameFeed(
        'fd-3003',
        'Brand Story Video',
        3,
        'video',
        '2026-11-21T11:05:00.000Z',
        'https://cdn.example.com/assets/brand-story.mp4',
        'Main showroom wall',
    ),
    frameFeed(
        'fd-3004',
        'Grand Opening Live',
        4,
        'live',
        '2026-11-18T16:30:00.000Z',
        'https://stream.example.com/live/grand-opening',
        'Ribbon cutting stream',
    ),
    frameFeed(
        'fd-3005',
        'Showroom Hours Banner',
        5,
        'widget',
        '2026-11-15T08:20:00.000Z',
        '',
        'Custom widget from the dealer',
    ),
    frameFeed(
        'fd-3006',
        'Menu Board Filler',
        6,
        'filler',
        '2026-11-12T12:00:00.000Z',
        'https://files.example.com/folders/menu',
    ),
    frameFeed(
        'fd-3007',
        'Promo Clip',
        7,
        'video',
        '2026-11-08T10:45:00.000Z',
        'https://cdn.example.com/assets/promo.mp4',
        'Lobby',
    ),
    frameFeed(
        'fd-3008',
        'Product Spotlight',
        1,
        'image',
        '2026-10-28T09:30:00.000Z',
        'https://cdn.example.com/assets/spotlight.jpg',
        'New products poster',
    ),
    frameFeed(
        'fd-3009',
        'Install Walkthrough',
        1,
        'video',
        '2026-10-19T14:10:00.000Z',
        'https://cdn.example.com/assets/install.mp4',
        'Showroom demo video',
    ),
];

/** Feeds created or edited in this session. */
const feedStore = createStore<ApiWidgetFeed>(FEED_SEED, 'feedId');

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
 * Returns the feeds the signed-in user may see, newest first.
 *
 * @returns The feeds.
 */
function visibleFeeds(): ApiWidgetFeed[] {
    const ownDealerId = signedInDealerId();
    return feedStore
        .all()
        .filter((feed) => !ownDealerId || feed.dealerId === ownDealerId)
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

/**
 * Picks the thumbnail of a feed from its template.
 *
 * @param templateId - Chosen template.
 * @returns The thumbnail address.
 */
function thumbnailOf(templateId: string | null): string {
    return TEMPLATES.find((item) => item.templateId === templateId)?.imageUrl ?? FEED_THUMBNAIL;
}

/**
 * Returns the catalog with counts scoped to the signed-in user.
 *
 * @returns The widgets.
 */
function catalog(): ApiWidget[] {
    const all = feedStore.all();
    const visible = visibleFeeds();
    return CATALOG.map((widget) => ({
        ...widget,
        dealerCount: new Set(
            all.filter((feed) => feed.kind === widget.kind).map((feed) => feed.dealerId),
        ).size,
        feedCount: visible.filter((feed) => feed.kind === widget.kind).length,
    }));
}

/**
 * Finds a feed for the playlist dummy data.
 *
 * @param feedId - Feed id.
 * @returns The feed, or undefined.
 */
export function findMockWidgetFeed(feedId: string): ApiWidgetFeed | undefined {
    return feedStore.get(feedId);
}

/** Widget dummy routes. Specific paths come before `/:id` paths. */
export const WIDGETS_MOCK_ROUTES: MockRoute[] = [
    {
        method: 'GET',
        path: '/api/widgets',
        handler: () => list(catalog()),
    },
    {
        method: 'GET',
        path: '/api/widgets/templates',
        handler: (req: MockRequest) =>
            list(
                TEMPLATES.filter((item) =>
                    matchesFilters(item, (req.filters ?? {}) as Record<string, unknown>),
                ),
            ),
    },
    {
        method: 'GET',
        path: '/api/widgets/feeds',
        handler: (req: MockRequest) =>
            list(
                visibleFeeds().filter((feed) =>
                    matchesFilters(feed, (req.filters ?? {}) as Record<string, unknown>),
                ),
            ),
    },
    {
        method: 'GET',
        path: '/api/widgets/feeds/:id',
        handler: ({ params }) =>
            single(visibleFeeds().find((feed) => feed.feedId === params['id']) ?? null),
    },
    {
        method: 'POST',
        path: '/api/widgets/feeds',
        handler: ({ body }) => {
            const data = body as CreateWidgetFeedDto;
            const ownDealerId = signedInDealerId();
            const ownerId = ownDealerId ?? data.dealerId;
            const now = new Date().toISOString();
            const feed = feedStore.create({
                ...data,
                feedId: `${data.kind.slice(0, 2)}-${Date.now()}`,
                dealerId: ownerId,
                dealerName:
                    DEALERS.find((dealer) => dealer.dealerId === ownerId)?.dealerName ??
                    'Assigned dealer',
                thumbnailUrl: thumbnailOf(data.templateId),
                createdAt: now,
                updatedAt: now,
            });
            return single(feed);
        },
    },
    {
        method: 'PATCH',
        path: '/api/widgets/feeds/:id',
        handler: ({ params, body }) => {
            const current = feedStore.get(params['id']);
            if (!current) return single(null);
            const data = body as UpdateWidgetFeedDto;
            const ownerId = signedInDealerId() ?? data.dealerId;
            const feed = feedStore.update(params['id'], {
                ...data,
                dealerId: ownerId,
                dealerName:
                    DEALERS.find((dealer) => dealer.dealerId === ownerId)?.dealerName ??
                    current.dealerName,
                thumbnailUrl: thumbnailOf(data.templateId),
                updatedAt: new Date().toISOString(),
            });
            return single(feed);
        },
    },
];
