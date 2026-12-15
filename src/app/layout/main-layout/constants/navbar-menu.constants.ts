import { SVG_ICONS } from '@shared/constants';

/**
 * Interface for navbar menu items
 * @param label - Label of the menu item
 * @param iconKey - Key of the icon
 * @param active - Whether the menu item is active
 * @param route - Route of the menu item
 * @param iconSize - Size of the icon
 */
export interface NavbarSubItem {
    label: string;
    route?: string;
    externalUrl?: string;
}

export interface NavbarMenuItem {
    label: string;
    iconKey: keyof typeof SVG_ICONS;
    active: boolean;
    route?: string;
    externalUrl?: string;
    iconSize?: number;
    hasDropdown?: boolean;
    subItems?: NavbarSubItem[];
}

/**
 * Array of navbar menu items
 * @returns Array of navbar menu items
 */
export const NAVBAR_MENU_ITEMS: NavbarMenuItem[] = [
    {
        label: 'Dashboard',
        iconKey: 'dashboard',
        active: false,
        route: '/dashboard',
    },
    {
        label: 'Network',
        iconKey: 'networkWired',
        active: false,
        hasDropdown: true,
        subItems: [
            { label: 'Dealers', route: '/dealers' },
            { label: 'Hosts', route: '/hosts' },
            { label: 'Advertisers', route: '/advertisers' },
            { label: 'Licenses', route: '/licenses' },
            { label: 'Locator', route: '/locator' },
            { label: 'Users', route: '/users' },
        ],
    },
    {
        label: 'Content',
        iconKey: 'clapperboardPlay',
        active: false,
        hasDropdown: true,
        subItems: [
            { label: 'Media Library', route: '/media-library' },
            { label: 'Widgets', route: '/widgets' },
            { label: 'Playlists', route: '/playlists' },
        ],
    },
    {
        label: 'Channel',
        iconKey: 'channel',
        active: false,
        hasDropdown: true,
        subItems: [
            { label: 'Channel Manager', route: '/channels' },
            { label: 'Channel Library', route: '/channel-library' },
        ],
    },
    {
        label: 'Display',
        iconKey: 'screens',
        active: false,
        hasDropdown: true,
        subItems: [
            { label: 'Screens', route: '/screens' },
            { label: 'Templates', route: '/templates' },
            { label: 'Installations', route: '/installations' },
            { label: 'Reports', route: '/reports' },
            { label: 'Tags', route: '/tags' },
        ],
    },
    {
        label: 'System',
        iconKey: 'gear',
        active: false,
        hasDropdown: true,
        subItems: [
            { label: 'Tools', route: '/tools' },
            { label: 'Programmatic', route: '/programmatic' },
            { label: 'Activity Logs', route: '/activity-logs' },
        ],
    },
];

/** Menu entries Dealers and Dealer Admins do not see */
export const NAVBAR_DEALER_HIDDEN_SUB_ITEMS: string[] = [
    'Dealers',
    'Users',
    'Reports',
    'Templates',
    'Tools',
    'Programmatic',
];

/** Top-level menus Dealers and Dealer Admins do not see */
export const NAVBAR_DEALER_HIDDEN_MENUS: string[] = ['System'];
