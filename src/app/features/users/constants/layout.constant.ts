import { AutocompleteConfig } from '@ntv360/component-pantry';
import { TableColumn, TableToolbarButton } from '@shared';
import { FilterOption } from '@shared/components/filter-dropdown/filter-dropdown.component';
import { COLORS } from '@shared/constants';

/**
 * Users stats card icon colours — Figma "Section/Statistics": each icon in its own colour on
 * that colour at 12% alpha.
 */
export const USERS_STATS_CUSTOM_COLORS: Record<string, { iconColor: string; bgColor: string }> = {
    totalUsers: {
        iconColor: '#3ADB30',
        bgColor: '#3ADB301F',
    },
    superAdmins: {
        iconColor: '#8E0064',
        bgColor: '#8E00641F',
    },
    dealerAdmins: {
        iconColor: '#FF5900',
        bgColor: '#FF59001F',
    },
    dealers: {
        iconColor: '#095AF3',
        bgColor: '#095AF31F',
    },
};

/** Dealer Admin role badge colour from the design; amber, unlike the orange stats card. */
export const DEALER_ADMIN_BADGE_COLOR: string = '#FFA500';

/**
 * Static stats card descriptors used to shape API values into UI cards, in display order.
 */
export const USERS_STATS_CARDS = [
    { title: 'Total Users', description: 'All registered users across the platform' },
    { title: 'Super Admins', description: 'User with full administrative privileges' },
    { title: 'Dealers Admin', description: 'Admin users managing dealers' },
    { title: 'Dealers', description: 'Primary dealers managing territories' },
] as const;

/**
 * Users stats color class
 */
export const USERS_STATS_COLOR_CLASS: Record<string, string> = {
    totalUsers: 'text-green-600',
    superAdmins: 'text-green-600',
    dealerAdmins: 'text-green-600',
    dealers: 'text-green-600',
};

/**
 * Users page controls right side buttons
 */
export const USERS_CONTROLS_BUTTONS: TableToolbarButton[] = [
    {
        buttonName: 'Export',
        icon: 'export',
        variant: 'accent',
        disabled: false,
    },
];

/**
 * Pill text colour per email verification status — Figma `success.main` / `warning.main`.
 */
export const USER_STATUS_BADGE_COLORS: Record<string, string> = {
    Verified: '#3ADB30',
    Unverified: '#FFA500',
};

/**
 * Pill background per email verification status — the matching text colour at 12% alpha.
 */
export const USER_STATUS_BADGE_BACKGROUNDS: Record<string, string> = {
    Verified: '#3ADB301F',
    Unverified: '#FFA5001F',
};

/** Pill text colour per role. */
export const USER_ROLE_BADGE_COLORS: Record<string, string> = {
    'Super Admin': USERS_STATS_CUSTOM_COLORS['superAdmins'].iconColor,
    'Dealer Admin': DEALER_ADMIN_BADGE_COLOR,
    Dealer: USERS_STATS_CUSTOM_COLORS['dealers'].iconColor,
};

/** Pill background per role — the matching text colour at 12% alpha. */
export const USER_ROLE_BADGE_BACKGROUNDS: Record<string, string> = {
    'Super Admin': USERS_STATS_CUSTOM_COLORS['superAdmins'].bgColor,
    'Dealer Admin': `${DEALER_ADMIN_BADGE_COLOR}1F`,
    Dealer: USERS_STATS_CUSTOM_COLORS['dealers'].bgColor,
};

/** Leaf `id` of a Role filter option — its `value` is the client type id */
export const USERS_FILTER_ROLE_ID: string = 'role';

/** Leaf `id` of a Status filter option — its `value` is `verified` or `unverified` */
export const USERS_FILTER_STATUS_ID: string = 'status';

/** Leaf `id` of an Email Notification filter option — its `value` is `on` or `off` */
export const USERS_FILTER_NOTIFICATION_ID: string = 'notification';

/** Roles a user can hold, in the order the Role filter lists them. */
export const USERS_ROLE_NAMES: string[] = ['Super Admin', 'Dealer Admin', 'Dealer'];

/**
 * Figma "Filter By XL" (node 4534:11519): Role (checkboxes, any number) and Status (one pick).
 * Role's children are the client types, filled in once they load.
 */
export const USERS_FILTER_GROUPS: FilterOption[] = [
    { label: 'Role', expanded: false, children: [] },
    {
        label: 'Status',
        expanded: false,
        isRadio: true,
        children: [
            { label: 'Verified', value: 'verified', checked: false, id: USERS_FILTER_STATUS_ID },
            {
                label: 'Unverified',
                value: 'unverified',
                checked: false,
                id: USERS_FILTER_STATUS_ID,
            },
        ],
    },
    {
        label: 'Email Notification',
        expanded: false,
        isRadio: true,
        children: [
            { label: 'On', value: 'on', checked: false, id: USERS_FILTER_NOTIFICATION_ID },
            { label: 'Off', value: 'off', checked: false, id: USERS_FILTER_NOTIFICATION_ID },
        ],
    },
];

/**
 * Users table columns layout
 */
export const USERS_TABLE_COLUMNS: TableColumn[] = [
    {
        field: 'name',
        header: 'Name',
        width: '200px',
        hasRedirect: true,
        /** 0 = no character cap; cell uses column width + CSS ellipsis (`truncate` on table cell). */
        truncateLimit: 0,
    },
    {
        field: 'emailAddress',
        header: 'Email Address',
        width: '220px',
        truncateLimit: 0,
    },
    {
        field: 'contactNumber',
        header: 'Contact Number',
        width: '150px',
    },
    {
        field: 'role',
        header: 'Role',
        width: '150px',
        type: 'badge',
        colorMap: USER_ROLE_BADGE_COLORS,
        bgColorMap: USER_ROLE_BADGE_BACKGROUNDS,
    },
    {
        field: 'businessName',
        header: 'Business Name',
        width: '150px',
    },
    { field: 'enableEmailNotification', header: 'Email Notification', width: '100px' },
    {
        field: 'status',
        header: 'Status',
        width: '120px',
        type: 'badge',
        colorMap: USER_STATUS_BADGE_COLORS,
        bgColorMap: USER_STATUS_BADGE_BACKGROUNDS,
    },
    {
        field: 'createdAt',
        header: 'Creation Date',
        width: '150px',
    },
    { field: 'createdBy', header: 'Created By', width: '150px' },
    {
        field: 'actions',
        header: 'Actions',
        width: '100px',
        type: 'actions',
        actions: [
            {
                icon: 'outline-trash',
                name: 'Delete',
                size: 13,
                color: COLORS.danger,
                hightlighLabel: true,
            },
        ],
    },
];

/**
 * Filter Autocomplete configurations
 */
export const USERS_FILTER_AUTOCOMPLETE_CONFIG: AutocompleteConfig = {
    searchable: false,
    multiple: false,
    checkbox: true,
    placeholder: 'Timezone',
};

/**
 * Single user activity table columns layout
 */
export const SINGLE_USER_ACTIVITY_TABLE_COLUMNS: TableColumn[] = [
    { field: 'action', header: 'Action', width: '140px' },
    { field: 'module', header: 'Module', width: '160px' },
    { field: 'details', header: 'Details', width: '320px' },
    { field: 'createdAt', header: 'Date & Time', width: '160px' },
];

/**
 * Dealer Admin detail, Dealers tab table columns layout
 */
export const SINGLE_USER_DEALERS_TABLE_COLUMNS: TableColumn[] = [
    { field: 'businessName', header: 'Dealer Name', width: '220px' },
    { field: 'hostCount', header: 'Hosts', width: '120px' },
    { field: 'licenseCount', header: 'Licenses', width: '120px' },
    { field: 'dateAdded', header: 'Date Added', width: '160px' },
    {
        field: 'actions',
        header: 'Actions',
        width: '100px',
        type: 'actions',
        actions: [
            {
                icon: 'outline-trash',
                name: 'Delete',
                size: 13,
                color: COLORS.danger,
                hightlighLabel: true,
            },
        ],
    },
];

/**
 * Profile settings activity table columns layout
 */
export const USER_ACTIVITY_TABLE_COLUMNS: TableColumn[] = [
    { field: 'activityTarget', header: 'Activity Target', width: '80px' },
    { field: 'activityDescription', header: 'Activity Description', width: '300px' },
    { field: 'createdAt', header: 'Creation Date', width: '100px' },
    {
        field: 'actions',
        header: 'Actions',
        width: '80px',
        type: 'actions',
        actions: [
            {
                icon: 'eye',
                name: 'View',
                size: 14,
                color: COLORS.primary,
            },
        ],
    },
];
