import { TableColumn } from '@shared';
import type { FilterOption } from '@shared/components/filter-dropdown/filter-dropdown.component';
import { COLORS } from '@shared/constants';
import { PLAYLIST_NO_LICENSES_TOOLTIP } from './single-playlist.constant';

/**
 * Pill text colour per playlist assignment status.
 *
 * @remarks
 * Keys are matched against the row's `status` ('Assigned' | 'Unassigned'), derived from
 * whether the playlist has any assigned licenses. Values mirror the Figma spec:
 * `success.main` for Assigned, `primary.600` for Unassigned (`tailwind.config.js`'s
 * `theme.extend.colors`).
 */
export const PLAYLIST_STATUS_BADGE_COLORS: Record<string, string> = {
    Assigned: '#3ADB30',
    Unassigned: '#586176',
};

/**
 * Pill background colour per playlist assignment status, paired with
 * {@link PLAYLIST_STATUS_BADGE_COLORS}.
 *
 * @remarks
 * Per the Figma spec, each is its own reference colour at 12% alpha rather than a tint of
 * the matching foreground: Assigned is `success.main` at 12%, Unassigned is `primary.main`
 * (not `primary.600`) at 12% — both from `tailwind.config.js`'s `theme.extend.colors`.
 */
export const PLAYLIST_STATUS_BADGE_BACKGROUNDS: Record<string, string> = {
    Assigned: '#3ADB301F',
    Unassigned: '#0916351F',
};

/** "Filter by" dropdown options for the Playlists table's assignment status */
export const PLAYLIST_ASSIGNMENT_FILTER_OPTIONS: FilterOption[] = [
    { label: 'Assigned', value: 'assigned' },
    { label: 'Unassigned', value: 'unassigned' },
];

/** Minimum time the cloning progress modal stays up, so a fast clone doesn't flash it */
export const PLAYLIST_CLONE_MODAL_MIN_MS: number = 2000;

/** Fields the Playlists tab search box matches against (`searchFields` on `GET /api/playlists`) */
export const PLAYLIST_SEARCH_FIELDS: string[] = ['playlistName', 'clientInformation.businessName'];

/** Table fields `GET /api/playlists/export` accepts; other shown columns are left out. */
export const PLAYLIST_EXPORT_FIELDS: string[] = [
    'playlistName',
    'description',
    'assignedTo',
    'totalContent',
    'totalLicenses',
];

export const TECH_MAGIC_PLAYLIST_COLUMNS: TableColumn[] = [
    {
        field: 'playlistName',
        header: 'Playlist Name',
        width: '150px',
        hasRedirect: true,
        noCapitalize: true,
    },
    {
        field: 'publishedDate',
        header: 'Published Date',
        width: '150px',
    },
    {
        field: 'assignedTo',
        header: 'Assigned To',
        width: '150px',
        noCapitalize: true,
    },
    {
        field: 'totalContent',
        header: 'Total Content',
        width: '150px',
    },
    {
        field: 'status',
        header: 'Status',
        width: '120px',
        type: 'badge',
        colorMap: PLAYLIST_STATUS_BADGE_COLORS,
        bgColorMap: PLAYLIST_STATUS_BADGE_BACKGROUNDS,
    },
    {
        field: 'actions',
        header: 'Actions',
        width: '100px',
        type: 'actions',
        actions: [
            {
                icon: 'outline-trash',
                name: 'Delete',
                size: 14,
                color: COLORS.danger,
            },
            {
                icon: 'pencil-box',
                name: 'Edit',
                size: 13,
                color: COLORS.primary,
            },
            {
                icon: 'copy',
                name: 'Clone',
                size: 13,
                color: COLORS.warning,
            },
            {
                icon: 'upload',
                name: 'Push Updates to All Licenses',
                size: 13.5,
                color: COLORS.information,
                disabledWhenEmpty: 'assignedLicenses',
                disabledTooltip: PLAYLIST_NO_LICENSES_TOOLTIP,
            },
        ],
    },
];

export const PLAYLISTS_TABLE_COLUMNS: TableColumn[] = [
    { field: 'dealerAlias', header: 'Dealer Alias', width: '150px', hasRedirect: true },
    {
        field: 'businessName',
        header: 'Business Name',
        width: '100px',
        hasRedirect: true,
    },
    { field: 'contantPerson', header: 'Contact Person', width: '150px' },
    { field: 'age', header: 'Age', width: '100px' },
    {
        field: 'licenses',
        header: 'Licenses',
        children: [
            {
                field: 'total',
                header: 'Total',
            },
            {
                field: 'unassigned',
                header: 'Unassigned',
            },
            {
                field: 'online',
                header: 'Online',
            },
            {
                field: 'offline',
                header: 'Offline',
            },
        ],
    },
    // {
    //     field: 'hosts',
    //     header: 'Hosts',
    //     children: [
    //         {
    //             field: 'total',
    //             header: 'Total',
    //         },
    //         {
    //             field: 'scheduled',
    //             header: 'Scheduled',
    //         },
    //         {
    //             field: 'active',
    //             header: 'Active',
    //         },
    //     ],
    // },
    {
        field: 'advertisers',
        header: 'Advertisers',
        children: [
            {
                field: 'total',
                header: 'Total',
            },
            {
                field: 'active',
                header: 'Active',
            },
        ],
    },
    { field: 'status', header: 'Status', width: '150px', type: 'status' },
    {
        field: 'actions',
        header: 'Actions',
        width: '150px',
        type: 'actions',
        actions: [
            // {
            //     icon: 'screenshot',
            //     name: 'Screenshot',
            //     size: 15,
            //     color: COLORS.primary,
            // },
            {
                icon: 'outline-trash',
                name: 'Delete',
                size: 15,
                color: COLORS.danger,
                hightlighLabel: true,
            },
        ],
    },
];
