/** Local Imports */
import { UIEntityCard, UINavItem, UIStatCard } from './dashboard.interfaces';

/** Links of the side navigation. */
export const NAV_ITEMS: UINavItem[] = [
    { id: 'dashboard', label: 'Dashboard', icon: 'chart' },
    { id: 'dealers', label: 'Dealers', icon: 'briefcase' },
    { id: 'hosts', label: 'Hosts', icon: 'map' },
    { id: 'licenses', label: 'Licenses', icon: 'license' },
    { id: 'advertisers', label: 'Advertisers', icon: 'ad' },
    { id: 'locator', label: 'Locator', icon: 'pin' },
    { id: 'tags', label: 'Tags', icon: 'tag' },
    { id: 'media', label: 'Media Library', icon: 'images' },
    { id: 'feeds', label: 'Feeds', icon: 'feed' },
    { id: 'fillers', label: 'Fillers Library', icon: 'film' },
    { id: 'playlists', label: 'Playlists', icon: 'play' },
    { id: 'screens', label: 'Screens', icon: 'monitor' },
    { id: 'installations', label: 'Installations', icon: 'box', badge: 47 },
    { id: 'users', label: 'Users', icon: 'users' },
    { id: 'templates', label: 'Templates', icon: 'layout' },
    { id: 'directory', label: 'Directory', icon: 'sitemap' },
    { id: 'reports', label: 'Reports', icon: 'chart' },
    { id: 'tools', label: 'Tools', icon: 'wrench' },
    { id: 'programmatic', label: 'Programmatic', icon: 'robot' },
];

/** Entity cards in the top row. Dummy numbers. */
export const ENTITY_CARDS: UIEntityCard[] = [
    {
        title: 'Dealers',
        icon: 'briefcase',
        primaryValue: 296,
        primaryLabel: 'Active',
        secondaryValue: 170,
        secondaryLabel: 'Inactive',
        total: 466,
        totalLabel: 'Total Dealers',
        newThisWeek: 0,
        newLastWeek: 1,
    },
    {
        title: 'Hosts',
        icon: 'map',
        primaryValue: 6473,
        primaryLabel: 'Active',
        secondaryValue: 62,
        secondaryLabel: 'Inactive',
        total: 6535,
        totalLabel: 'Total Hosts',
        newThisWeek: 0,
        newLastWeek: 0,
    },
    {
        title: 'Advertisers',
        icon: 'ad',
        primaryValue: 5649,
        primaryLabel: 'Active',
        secondaryValue: 115,
        secondaryLabel: 'Inactive',
        total: 5764,
        totalLabel: 'Total Advertisers',
        newThisWeek: 0,
        newLastWeek: 0,
    },
    {
        title: 'Licenses',
        icon: 'license',
        primaryValue: 6737,
        primaryLabel: 'Assigned',
        secondaryValue: 143,
        secondaryLabel: 'Unassigned',
        total: 7105,
        totalLabel: 'Total Licenses',
        alert: '225 inactive licenses',
        newThisWeek: 0,
        newLastWeek: 2,
    },
];

/** Stat cards in the middle row. Dummy numbers. */
export const STAT_CARDS: UIStatCard[] = [
    {
        title: 'Total Statistics Average for Dealer',
        icon: 'chart',
        figures: [
            { value: 22, label: 'Hosts', icon: 'map', tone: 'green' },
            { value: 19, label: 'Advertisers', icon: 'ad', tone: 'green' },
            { value: 24, label: 'Licenses', icon: 'license', tone: 'green' },
        ],
    },
    {
        title: "Today's Activities",
        icon: 'history',
        figures: [
            { value: 2, label: 'Content Uploads', icon: 'imageUp', tone: 'green' },
            { value: 2, label: 'Feeds Created', icon: 'feed', tone: 'green' },
        ],
    },
    {
        title: 'Scheduled Installation Stats',
        icon: 'calendar',
        figures: [
            { value: 48, label: 'Current Month', icon: 'calendar', tone: 'red' },
            { value: 23, label: 'Previous Month', icon: 'calendar', tone: 'grey' },
            { value: 0, label: 'Next Month', icon: 'calendar', tone: 'green' },
        ],
    },
];

/** Smaller cards in the bottom row. Dummy numbers. */
export const SUMMARY_CARDS: UIStatCard[] = [
    {
        title: 'Installation',
        icon: 'monitor',
        figures: [{ value: 47, label: 'Total Installations', icon: 'wrench', tone: 'green' }],
    },
    {
        title: 'Users Today',
        icon: 'users',
        figures: [{ value: 4, label: 'User Sign-ins', icon: 'signIn', tone: 'green' }],
    },
];

/** Version strings shown in the corner badge. Placeholder values. */
export const APP_VERSION = { ui: '1.65.1', api: '1.63.0' };
