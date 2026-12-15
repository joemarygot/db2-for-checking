/** Core Imports */
import {
    LocatorLicenseState,
    LocatorTerritoryKind,
} from '@core/services/locator/dealer-locator.interfaces';

/** Local Imports */
import {
    LocatorDealerFilterGroup,
    LocatorHealthFilter,
    LocatorHostFilters,
    LocatorHostStatus,
} from '../interfaces/locator.interfaces';

/** Map tiles, the same source as the shared territory map. */
export const LOCATOR_TILE_URL = 'https://mt1.google.com/vt/lyrs=m&x={x}&y={y}&z={z}';

/** Attribution of the map tiles. */
export const LOCATOR_TILE_ATTRIBUTION = '&copy; Google';

/** Width kept clear on the right of the map while the territory panel is open, in pixels. */
export const LOCATOR_PANEL_WIDTH = 460;

/** Width kept clear on the left of the map while the dealer panel is open, in pixels. */
export const LOCATOR_LEFT_PANEL_WIDTH = 472;

/** Zoom used when jumping to one host. */
export const LOCATOR_HOST_ZOOM = 13;

/** Highest zoom when fitting territories. */
export const LOCATOR_FIT_MAX_ZOOM = 11;

/** Starting view of the map. */
export const LOCATOR_DEFAULT_VIEW: { center: [number, number]; zoom: number } = {
    center: [30.6, -97.2],
    zoom: 6.5,
};

/** Territory outline and fill colour by kind. */
export const LOCATOR_TERRITORY_COLORS: Record<LocatorTerritoryKind, string> = {
    individual: '#F7931E',
    merged: '#5B4BD6',
    unassigned: '#1FA38A',
};

/** Labels of the territory kinds. */
export const LOCATOR_TERRITORY_LABELS: Record<LocatorTerritoryKind, string> = {
    individual: 'Individual Territory',
    merged: 'Merged Territory',
    unassigned: 'Unassigned Territory',
};

/** Colour of a territory being drawn or edited. */
export const LOCATOR_DRAFT_COLOR = '#F7931E';

/** Colours offered when merging territories. */
export const LOCATOR_MERGE_COLORS: string[] = [
    '#5B4BD6',
    '#F7931E',
    '#1FA38A',
    '#3D7BF7',
    '#E73535',
    '#B55BB0',
    '#0E9F6E',
    '#C27C0E',
    '#2563EB',
    '#DB2777',
    '#0891B2',
    '#9333EA',
    '#16A34A',
    '#EA580C',
];

/** Health counts shown under the bar, in order. */
export const LOCATOR_HEALTH_STATES: {
    key: LocatorHealthFilter;
    label: string;
}[] = [
    { key: 'playing', label: 'Playing' },
    { key: 'pending', label: 'Pending' },
    { key: 'offline', label: 'Offline' },
    { key: 'not-installed', label: 'Not installed' },
];

/** License State choices of the host Filter dropdown. */
export const LOCATOR_LICENSE_FILTERS: { value: LocatorLicenseState; label: string }[] = [
    { value: 'playing', label: 'Playing' },
    { value: 'pending', label: 'Pending' },
    { value: 'offline', label: 'Offline' },
    { value: 'not-installed', label: 'Not Installed' },
];

/** Labels of the host states. */
export const LOCATOR_HOST_STATUS_LABELS: Record<LocatorHostStatus, string> = {
    online: 'Online',
    pending: 'Pending',
    offline: 'Offline',
    inactive: 'Inactive',
};

/** Host filters with nothing picked. */
export const LOCATOR_EMPTY_HOST_FILTERS: LocatorHostFilters = {
    health: null,
    search: '',
    categories: [],
    statuses: [],
    licenseStates: [],
};

/** Chip groups of the dealer filters. */
export const LOCATOR_DEALER_FILTER_GROUPS: LocatorDealerFilterGroup[] = [
    {
        key: 'risk',
        title: 'Status',
        options: [
            ['on-track', 'On Track'],
            ['at-risk', 'At Risk'],
            ['high-risk', 'High Risk'],
        ],
    },
    {
        key: 'age',
        title: 'Age',
        options: [
            ['0-3', '0-3 months'],
            ['4-9', '4-9 months'],
            ['10+', '10+ months'],
        ],
    },
    {
        key: 'unassigned',
        title: 'Unassigned',
        options: [
            ['lt20', 'less than 20%'],
            ['gt10', 'greater than 10%'],
            ['gt20', 'greater than 20%'],
        ],
    },
    {
        key: 'hosts',
        title: 'Hosts',
        options: [
            ['0-5', '0-5 hosts'],
            ['6-10', '6-10 hosts'],
            ['10+', '10+ hosts'],
        ],
    },
    {
        key: 'licenses',
        title: 'Licenses',
        options: [
            ['0-5', '0-5 licenses'],
            ['6-10', '6-10 licenses'],
            ['10+', '10+ licenses'],
        ],
    },
];

/** Chip groups of the territory filters. */
export const LOCATOR_TERRITORY_FILTER_GROUPS: LocatorDealerFilterGroup[] = [
    {
        key: 'type',
        title: 'Type',
        options: [
            ['merged', 'Merged'],
            ['individual', 'Individual'],
            ['unassigned', 'Unassigned'],
        ],
    },
    LOCATOR_DEALER_FILTER_GROUPS.find((group) => group.key === 'hosts') as LocatorDealerFilterGroup,
    LOCATOR_DEALER_FILTER_GROUPS.find(
        (group) => group.key === 'licenses',
    ) as LocatorDealerFilterGroup,
];

/** Pin icon file per host category, lower case. Unknown categories use the buildings icon. */
export const LOCATOR_CATEGORY_ICONS: Record<string, string> = {
    restaurant: 'cat-fast-food',
    'coffee shop': 'cat-fast-food',
    bakery: 'cat-fast-food',
    brewery: 'cat-fast-food',
    gym: 'cat-gym',
    pharmacy: 'cat-pharmacy',
    dentist: 'cat-hospital',
    optometrist: 'cat-hospital',
    retail: 'cat-mall-supermarket',
    laundromat: 'cat-convenience-store',
    'car wash': 'cat-gas-station',
    library: 'cat-library',
    church: 'cat-church',
};
