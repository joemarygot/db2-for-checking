/** Core Imports */
import {
    ApiAppCategory,
    ApiAppFavorites,
    ApiAppRegistry,
    ApiRegistryApp,
    SaveAppFavoritesDto,
} from '@core/services/app-switcher/app-switcher.interfaces';

/** Local Imports */
import { MockRoute } from './mock-backend.types';
import { single } from './mock-backend.util';

/** Seed categories in display order. */
const CATEGORY_SEED: ApiAppCategory[] = [
    { id: 'dms', name: 'DMS', order: 1 },
    { id: 'screens', name: 'Screens', order: 2 },
    { id: 'internal', name: 'Internal', order: 3 },
    { id: 'flyers', name: 'Flyers', order: 4 },
    { id: 'public', name: 'Public', order: 5 },
];

/** Seed apps as `[id, name, category, icon, status]`. */
const APP_SEED: Array<[string, string, string, string, ApiRegistryApp['status']]> = [
    ['prospect', 'Prospect Analyzer', 'dms', 'search', 'live'],
    ['gbp', 'GBP Tool', 'dms', 'map', 'live'],
    ['proposal', 'Proposal Builder', 'dms', 'file', 'live'],
    ['dash1', 'Dashboard V1', 'screens', 'monitor', 'live'],
    ['dash2', 'Dashboard V2', 'screens', 'monitor', 'live'],
    ['pulse', 'Pulse HQ', 'screens', 'chart', 'beta'],
    ['programmatic', 'Programmatic', 'internal', 'chart', 'live'],
    ['lmp', 'LMP Tool', 'internal', 'pin', 'live'],
    ['aws-cost', 'AWS Cost Explorer', 'internal', 'cloud', 'live'],
    ['corp-report', 'Corporate Report', 'internal', 'report', 'live'],
    ['kb', 'Knowledge Base', 'internal', 'book', 'live'],
    ['graphics', 'NTV360 Graphics', 'internal', 'image', 'live'],
    ['office', 'NTV360 Office', 'internal', 'building', 'live'],
    ['hr', 'HR Tool', 'internal', 'users', 'live'],
    ['template-library', 'NTV360 Template Library', 'internal', 'layout', 'live'],
    ['seo-checkup', 'NTV360 SEO Checkup', 'internal', 'search', 'live'],
    ['case-studies', 'Case Studies Dashboard', 'internal', 'chart', 'live'],
    ['wp-donation', 'WordPress Donation Sites', 'internal', 'globe', 'live'],
    ['weatherbug-gbp', 'Weatherbug x GBP Screensavers', 'internal', 'cloud', 'live'],
    ['order-monitor', 'Order Monitoring', 'flyers', 'list', 'live'],
    ['flyers-polotno', 'Flyers Polotno', 'flyers', 'image', 'beta'],
    ['catalog', 'Product Catalog', 'flyers', 'grid', 'live'],
    ['main-site', 'NTV360 Main Site', 'public', 'globe', 'live'],
    ['franchise', 'NTV360 Franchise', 'public', 'building', 'live'],
    ['nctvworkph', 'NTV360 NCTVWORKph', 'public', 'briefcase', 'live'],
];

/** Pinned apps of a user who has not chosen any. */
const DEFAULT_FAVORITES: string[] = ['dash2', 'dash1', 'pulse'];

/** Logo files per app id, served from `public/assets/app-switcher/`. */
const APP_LOGOS: Record<string, Pick<ApiRegistryApp, 'logo' | 'logoFill' | 'logoOnDark'>> = {
    gbp: { logo: 'assets/app-switcher/gbp-tool.svg', logoFill: true },
    pulse: { logo: 'assets/app-switcher/pulse-hq.svg', logoFill: true },
    prospect: { logo: 'assets/app-switcher/prospect-analyzer.svg' },
    proposal: { logo: 'assets/app-switcher/proposal-builder.png' },
    dash1: { logo: 'assets/app-switcher/n-compass.svg' },
    kb: { logo: 'assets/app-switcher/n-compass.svg' },
    dash2: { logo: 'assets/app-switcher/ntv-logo.svg' },
};

/** Addresses of apps that have a local placeholder; every other app gets a made-up address. */
const APP_URLS: Record<string, string> = {
    prospect: 'http://localhost:7002',
    dash1: 'http://localhost:7003',
    proposal: 'http://localhost:7004',
    gbp: 'http://localhost:7005',
};

/** Apps built from the seed, ordered inside each category. */
const APPS: ApiRegistryApp[] = APP_SEED.map(([id, name, category, icon, status], index) => ({
    id,
    name,
    category,
    icon,
    ...APP_LOGOS[id],
    url: APP_URLS[id] ?? `https://${id}.example.test`,
    order: index + 1,
    status,
}));

/** In-memory pinned app ids; changes reset on reload. */
let favoriteIds: string[] = [...DEFAULT_FAVORITES];

/** Routes of the proposed app registry API. */
export const APP_SWITCHER_MOCK_ROUTES: MockRoute[] = [
    {
        method: 'GET',
        path: '/api/apps',
        handler: (): ReturnType<typeof single<ApiAppRegistry>> =>
            single({
                categories: CATEGORY_SEED,
                apps: APPS.filter((app) => app.status !== 'hidden'),
                defaultFavorites: DEFAULT_FAVORITES,
            }),
    },
    {
        method: 'GET',
        path: '/api/me/app-favorites',
        handler: (): ReturnType<typeof single<ApiAppFavorites>> => single({ appIds: favoriteIds }),
    },
    {
        method: 'PUT',
        path: '/api/me/app-favorites',
        handler: (req): ReturnType<typeof single<ApiAppFavorites>> => {
            const body = req.body as SaveAppFavoritesDto;
            favoriteIds = body.appIds.filter((id) => APPS.some((app) => app.id === id));
            return single({ appIds: favoriteIds });
        },
    },
];
