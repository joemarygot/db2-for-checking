import { DealerRiskStatus } from '@core/services/dealer/dealer.interface';
import { TableColumn, TableTag } from '@shared';
import { COLORS } from '@shared/constants';

/**
 * Leading rail colour per dealer risk band.
 *
 * @remarks
 * Mirrors the risk chart's series colours so the table rail, its legend, and the
 * analytics chart all read as the same scale.
 */
export const DEALER_RISK_ACCENT_COLORS: Record<DealerRiskStatus, string> = {
    onTrack: '#3ADB30',
    atRisk: '#FFA500',
    highRisk: '#E73535',
};

/** Risk legend rendered beside the dealers table title. */
export const DEALER_RISK_TAGS: TableTag[] = [
    { label: 'On Track', color: DEALER_RISK_ACCENT_COLORS.onTrack },
    { label: 'At Risk', color: DEALER_RISK_ACCENT_COLORS.atRisk },
    { label: 'High Risk', color: DEALER_RISK_ACCENT_COLORS.highRisk },
];

/**
 * Pill colour per dealer account status.
 *
 * @remarks
 * Keys are matched case-insensitively against `status.statusLabel`, which the API is
 * inconsistent about casing. Unmapped labels fall back to the table's slate default.
 */
export const DEALER_STATUS_BADGE_COLORS: Record<string, string> = {
    active: '#3ADB30',
    inactive: '#94A3B8',
};

/**
 * Marks a column as sortable in the pantry table header.
 *
 * @remarks
 * The pantry table only renders its header sort button when a column sets both
 * `filter` and `filterType: 'date'` — the `'date'` type is what routes it to the
 * sort-only branch instead of the filter popover. It carries no date semantics here.
 *
 * @remarks
 * Enough on its own for a table with grouped headers, which this one has. A flat table also
 * needs `[sortArrows]="true"` on `<app-table>` / `<app-table-panel>` before the arrow appears —
 * see that input for why.
 */
export const SORTABLE = { filter: true, filterType: 'date' } as const;

/**
 * Width preset for the numeric sub-columns under Licenses / Hosts / Advertisers.
 *
 * @remarks
 * `minWidth` has to be spelled out. The pantry table stamps its `defaultMinWidth` (100px)
 * onto any column that omits one, which silently clamps a narrower `width` — the values
 * here are all below that floor. Columns with longer headers ("Unassigned", "Scheduled")
 * override `width` since the header text, not the digits, decides how narrow they can go.
 */
const NUMERIC = { width: '75px', minWidth: '75px' } as const;

/**
 * Sort applied to the dealer list before the user touches a header.
 *
 * @remarks
 * Without this the first request carries no `sortBy` at all, so the initial order is
 * whatever the API defaults to and the first header click looks like it does nothing.
 * Deliberately points at a column that is not `SORTABLE`, so clicking any sortable
 * column is always a visible change away from this baseline.
 */
export const DEALER_DEFAULT_SORT = { field: 'createdAt', order: 'desc' } as const;

export const DEALERS_TABLE_COLUMNS: TableColumn[] = [
    // Alias columns keep their original casing, so an uppercase 30-character alias is the
    // width to plan for: "ALIAS-DEALER-NORTHWEST-REGION1" measures 205px plus 28px of
    // gutters. At 100px the CSS ellipsis cut in around 11 characters and the limit never
    // showed.
    {
        field: 'dealerAlias',
        header: 'Dealer Alias',
        width: '240px',
        hasRedirect: true,
        truncateLimit: 30,
    },
    {
        field: 'businessName',
        header: 'Business Name',
        width: '250px',
        hasRedirect: true,
        truncateLimit: 40,
    },
    {
        field: 'contactPerson',
        header: 'Contact Person',
        width: '150px',
        truncateLimit: 20,
    },
    { field: 'age', header: 'Age', width: '100px', minWidth: '100px', ...SORTABLE },
    {
        field: 'licenses',
        header: 'Licenses',
        children: [
            { field: 'licenses.total', header: 'Total', ...NUMERIC, ...SORTABLE },
            {
                field: 'licenses.unassigned',
                header: 'Unassigned',
                ...NUMERIC,
                width: '110px',
                ...SORTABLE,
            },
            { field: 'licenses.online', header: 'Online', ...NUMERIC, ...SORTABLE },
            { field: 'licenses.offline', header: 'Offline', ...NUMERIC, ...SORTABLE },
        ],
    },
    {
        field: 'hosts',
        header: 'Hosts',
        children: [
            {
                field: 'hosts.schedule',
                header: 'Scheduled',
                ...NUMERIC,
                width: '100px',
                ...SORTABLE,
            },
            { field: 'hosts.total', header: 'Total', ...NUMERIC, ...SORTABLE },
            { field: 'hosts.active', header: 'Active', ...NUMERIC, ...SORTABLE },
        ],
    },
    {
        field: 'advertisers',
        header: 'Advertisers',
        children: [
            { field: 'advertisers.total', header: 'Total', ...NUMERIC, ...SORTABLE },
            { field: 'advertisers.active', header: 'Active', ...NUMERIC, ...SORTABLE },
        ],
    },
    {
        field: 'status',
        header: 'Status',
        width: '100px',
        minWidth: '100px',
        type: 'badge',
        colorMap: DEALER_STATUS_BADGE_COLORS,
    },
    {
        field: 'actions',
        header: 'Actions',
        type: 'actions',
        width: '70px',
        minWidth: '70px',
        actions: [
            {
                name: 'Edit',
                icon: 'pencil-box',
                size: 13,
                hightlighLabel: true,
                color: COLORS.information,
            },
            {
                name: 'Delete',
                icon: 'delete',
                size: 13,
                hightlighLabel: true,
                color: COLORS.danger,
            },
        ],
    },
];
