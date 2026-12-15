// sub-navbar.config.ts
export interface SubNavbarConfig {
    baseUrl: string;
    label: string;
    parent?: string;
    detailRegex?: RegExp;
    detailLabel?: string;
    /** When true, the sub-navbar only renders on detail pages, not the list page */
    detailOnly?: boolean;
}

/**
 * Array of sub-navbar configurations
 * @returns Array of sub-navbar configurations
 */
export const SUB_NAVBAR_CONFIG: SubNavbarConfig[] = [
    {
        baseUrl: '/dashboard',
        label: 'Dashboard',
    },
    {
        baseUrl: '/licenses',
        label: 'Licenses',
        detailRegex: /\/licenses\/([^/?#]+)/,
        detailLabel: 'Licenses',
    },
    {
        baseUrl: '/hosts',
        label: 'Hosts',
        parent: 'Host',
        detailRegex: /\/hosts\/([^/?#]+)/,
        detailLabel: 'Single Host',
    },
    {
        baseUrl: '/dealers',
        label: 'Dealers',
        detailRegex: /\/dealers\/([^/?#]+)/,
        detailLabel: 'Single Dealer',
    },
    {
        baseUrl: '/media-library',
        label: 'Media Library',
        detailRegex: /\/media-library\/([a-zA-Z0-9_-]+)/,
        detailLabel: 'Single Media',
    },
    {
        baseUrl: '/channel-library',
        label: 'Channel Library',
        detailRegex: /\/channel-library\/([a-zA-Z0-9_-]+)/,
        detailLabel: 'Single Content',
        detailOnly: true,
    },
    {
        baseUrl: '/channels',
        label: 'Channel',
        detailRegex: /\/channels\/([a-zA-Z0-9_-]+)/,
        detailLabel: 'Single Channel',
        detailOnly: true,
    },
    {
        baseUrl: '/users',
        label: 'Users',
        detailRegex: /\/users\/([a-zA-Z0-9_-]+)/,
        detailLabel: 'Single User',
    },
    {
        baseUrl: '/advertisers',
        label: 'Advertisers',
        detailRegex: /\/advertisers\/([^/?#]+)/,
    },
    {
        baseUrl: '/playlists',
        label: 'Playlists',
        detailRegex: /\/playlists\/(\d+|create)/,
    },
    {
        baseUrl: '/screens',
        label: 'Screens',
        detailRegex: /\/screens\/([a-zA-Z0-9_-]+)/,
    },
    {
        baseUrl: '/locator',
        label: 'Locator',
    },
    {
        baseUrl: '/installations',
        label: 'Installations',
    },
    {
        baseUrl: '/tags',
        label: 'Tags',
    },
    {
        baseUrl: '/widgets',
        label: 'Widgets',
        parent: 'Widgets',
        detailRegex: /\/widgets\/([^/?#]+)/,
        detailLabel: 'Widget',
    },
    {
        baseUrl: '/reports',
        label: 'Reports',
    },
    {
        baseUrl: '/tools',
        label: 'Administrative Tools',
    },
    {
        baseUrl: '/programmatic',
        label: 'Programmatic',
    },
    {
        baseUrl: '/activity-logs',
        label: 'Activity Logs',
    },
    {
        baseUrl: '/templates',
        label: 'Templates',
        parent: 'Template',
        detailRegex: /\/templates\/([^/?#]+)/,
        detailLabel: 'Single Template',
    },
];
