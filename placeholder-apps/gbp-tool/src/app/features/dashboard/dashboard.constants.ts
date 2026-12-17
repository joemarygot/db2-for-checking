/** Local Imports */
import {
    UIFranchiseeBar,
    UIHealthRow,
    UILatestBusiness,
    UINavItem,
    UIService,
    UIStatBox,
} from './dashboard.interfaces';

/** Links of the side navigation. */
export const NAV_ITEMS: UINavItem[] = [
    { id: 'dashboard', label: 'Dashboard', icon: 'dashboard' },
    { id: 'templates', label: 'Templates', icon: 'file' },
    { id: 'franchisee', label: 'Franchisee', icon: 'store' },
    { id: 'businesses', label: 'Businesses', icon: 'building' },
    { id: 'report-schedule', label: 'Report Schedule', icon: 'calendar' },
    { id: 'report-generations', label: 'Report Generations', icon: 'fileChart' },
    { id: 'users', label: 'Users', icon: 'users' },
    { id: 'settings', label: 'Settings', icon: 'settings' },
];

/** Version shown in the sidebar footer. */
export const APP_VERSION = 'v1.5.0';

/** Figures of the top franchisees card. Dummy data. */
export const FRANCHISEE_STATS: UIStatBox[] = [
    { label: 'Businesses', value: '36', tone: 'default' },
    { label: 'Franchisees', value: '102', tone: 'default' },
    { label: 'Top 5 share', value: '100.0%', tone: 'orange' },
];

/** Bars of the top franchisees chart. Made-up names. */
export const FRANCHISEE_BARS: UIFranchiseeBar[] = [
    { name: 'Northwind Media', count: 35, share: 97.2 },
    { name: 'Harbor Point Ads', count: 1, share: 2.8 },
    { name: 'Summit Signage', count: 0, share: 0 },
    { name: 'Lakeside Displays', count: 0, share: 0 },
    { name: 'Cedar Grove Media', count: 0, share: 0 },
    { name: 'Bluestone Network', count: 0, share: 0 },
    { name: 'Riverbend Screens', count: 0, share: 0 },
    { name: 'Maple Ridge Ads', count: 0, share: 0 },
    { name: 'Ironwood Digital', count: 0, share: 0 },
    { name: 'Pinecrest Media', count: 0, share: 0 },
];

/** Top value of the chart axis. */
export const CHART_MAX = 51;

/** Tick labels of the chart axis. */
export const CHART_TICKS: number[] = [0, 13, 26, 38, 51];

/** Figures of the businesses card. Dummy data. */
export const BUSINESS_STATS: UIStatBox[] = [
    { label: 'Total businesses', value: '36', tone: 'default' },
    { label: 'New this week', value: '0', tone: 'orange' },
    { label: 'Healthy GBP', value: '35', tone: 'green', hasInfo: true },
    { label: 'Reports this month', value: '0', tone: 'default' },
];

/** Rows of the latest businesses list. Made-up names. */
export const LATEST_BUSINESSES: UILatestBusiness[] = [
    { name: 'Copper Kettle Cafe', franchisee: 'Northwind Media', addedOn: 'Nov 28', status: 'not-connected' },
    { name: 'Brightside Dental', franchisee: 'Northwind Media', addedOn: 'Nov 21', status: 'healthy' },
    { name: 'Oak Street Fitness', franchisee: 'Harbor Point Ads', addedOn: 'Nov 14', status: 'healthy' },
    { name: 'Golden Crust Bakery', franchisee: 'Northwind Media', addedOn: 'Nov 9', status: 'healthy' },
    { name: 'Lakeview Auto Care', franchisee: 'Northwind Media', addedOn: 'Nov 3', status: 'healthy' },
];

/** Businesses with a working Google connection. Dummy data. */
export const CONNECTED_COUNT = 35;

/** All businesses, for the connection bar. Dummy data. */
export const TOTAL_BUSINESSES = 36;

/** Rows of the Google connection health card. Dummy data. */
export const HEALTH_ROWS: UIHealthRow[] = [
    { label: 'Healthy', count: 35, tone: 'green' },
    { label: 'Expiring soon', count: 0, tone: 'orange' },
    { label: 'Disconnected', count: 0, tone: 'red' },
];

/** Backends the dashboard depends on. Dummy data. */
export const SERVICES: UIService[] = [
    {
        name: 'Backend Service',
        description: 'Database and authentication',
        latencyMs: 238,
        checkedAt: '9:41 AM',
    },
    {
        name: 'Widget Service',
        description: 'Report templates and rendering',
        latencyMs: 115,
        checkedAt: '9:41 AM',
    },
];

/** Figures of the templates card. Dummy data. */
export const TEMPLATE_STATS: UIStatBox[] = [
    { label: 'Total templates', value: '18', tone: 'default' },
    { label: 'Reports generated', value: '20', tone: 'orange' },
];
