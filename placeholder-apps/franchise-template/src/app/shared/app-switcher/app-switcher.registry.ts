/** Local Imports */
import { ApiAppCategory, ApiAppRegistry, ApiRegistryApp } from './app-switcher.interfaces';

/** Categories in display order. */
const CATEGORIES: ApiAppCategory[] = [
    { id: 'dms', name: 'DMS', order: 1 },
    { id: 'screens', name: 'Screens', order: 2 },
    { id: 'internal', name: 'Internal', order: 3 },
    { id: 'flyers', name: 'Flyers', order: 4 },
    { id: 'public', name: 'Public', order: 5 },
];

/** Apps as `[id, name, category, icon, status]`, kept in step with the NTV dashboard's mock. */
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
    ['franchise-template', 'Franchise Template', 'internal', 'layout', 'live'],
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

/** Same-site addresses of the placeholder pages inside the dashboard. */
const APP_URLS: Record<string, string> = {
    prospect: '/apps/prospect/',
    gbp: '/apps/gbp/',
    proposal: '/apps/proposal/',
    dash1: '/apps/dash1/',
    dash2: '/dashboard',
    pulse: '/apps/pulse/',
    programmatic: '/apps/programmatic/',
    lmp: '/apps/lmp/',
    'aws-cost': '/apps/aws-cost/',
    'corp-report': '/apps/corp-report/',
    kb: '/apps/kb/',
    graphics: '/apps/graphics/',
    office: '/apps/office/',
    hr: '/apps/hr/',
    'template-library': '/apps/template-library/',
    'franchise-template': '/apps/franchise-template/',
    'seo-checkup': '/apps/seo-checkup/',
    'case-studies': '/apps/case-studies/',
    'wp-donation': '/apps/wp-donation/',
    'weatherbug-gbp': '/apps/weatherbug-gbp/',
    'order-monitor': '/apps/order-monitor/',
    'flyers-polotno': '/apps/flyers-polotno/',
    catalog: '/apps/catalog/',
    'main-site': '/apps/main-site/',
    franchise: '/apps/franchise/',
    nctvworkph: '/apps/nctvworkph/',
};

/** Built-in app registry; stands in for `GET /api/apps` until a shared registry exists. */
export const APP_REGISTRY: ApiAppRegistry = {
    categories: CATEGORIES,
    apps: APP_SEED.map(([id, name, category, icon, status], index) => ({
        id,
        name,
        category,
        icon,
        ...APP_LOGOS[id],
        url: APP_URLS[id] ?? `/apps/${id}/`,
        order: index + 1,
        status,
    })),
    defaultFavorites: ['franchise-template', 'dash2', 'prospect'],
};

/** Browser storage key of the pinned app ids. */
export const FAVORITES_STORAGE_KEY = 'app-switcher-favorites';
