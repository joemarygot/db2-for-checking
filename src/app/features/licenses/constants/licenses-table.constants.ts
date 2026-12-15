import { TableColumn, TableTag } from '@shared/interfaces';

/**
 * Marks a column as sortable in the pantry table header.
 *
 * @remarks
 * With `columnDraggable` off — the state `app-table` renders in — the pantry header only
 * draws its sort button when a column sets both `filter` and `filterType: 'date'`. The
 * `'date'` type is what routes it to the sort-only branch; it carries no date semantics.
 * Mirrors the `SORTABLE` const in the dealers table constants.
 *
 * @remarks
 * Only half of what the arrow needs on this table. Pantry picks the funnel branch whenever a
 * `#header` content template is supplied, and `app-table` supplies one unless the page sets
 * `[sortArrows]="true"` — which the licenses table does. See that input for why.
 */
const SORTABLE = { filter: true, filterType: 'date' } as const;

/**
 * How many tags the Tags cell renders before collapsing the rest behind a "+N" chip.
 * The Tags column is sized to hold exactly this many, so a third would wrap and stretch
 * the row — keep the two in step if either changes.
 */
export const TAGS_VISIBLE_LIMIT: number = 2;

/**
 * The Tags overflow card's own box and spacing, mirrored from `.tags-popover` in the stylesheet.
 *
 * @remarks These numbers only place the card; the stylesheet draws it. They are duplicated here
 * because the card is pinned to viewport coordinates measured before it paints, so its size has
 * to be known up front — see `resolveTagsPopoverAnchor`. Changing one means changing the other.
 */
export const TAGS_POPOVER = {
    /** Card box, matching the stylesheet's `max-width` / `max-height`. */
    maxWidth: 300,
    maxHeight: 280,
    /** Distance between the card and its trigger. */
    gap: 6,
    /** Closest the card may sit to a viewport edge. */
    viewportMargin: 8,
} as const;

/**
 * Every license status: the `licenseKeyStatus` value the mapper writes, the label the legend
 * shows, and its colour. Colours come from the semantic tokens in `tailwind.config.js`:
 * success (Online), danger (Offline), slate 400 (Unassigned), warning (Ready for Pairing),
 * information (Pending Install) and slate 600 (Disabled).
 */
export const LICENSE_STATUS_META: { key: string; label: string; color: string }[] = [
    { key: 'Inactive', label: 'Offline', color: '#E83E3E' },
    { key: 'Active', label: 'Online', color: '#3ADB30' },
    { key: 'Unassigned', label: 'Unassigned', color: '#94A3B8' },
    { key: 'Pending', label: 'Ready for Pairing', color: '#FFA500' },
    { key: 'Pending Install', label: 'Pending Install', color: '#095AF3' },
    { key: 'Disabled', label: 'Disabled', color: '#475569' },
];

/** Legend shown beside the licenses table title. */
export const LICENSE_STATUS_TAGS: TableTag[] = LICENSE_STATUS_META.map(({ label, color }) => ({
    label,
    color,
}));

/** Colour of each `licenseKeyStatus` value, for the row rail and the status dot. */
export const LICENSE_STATUS_ACCENT_COLORS: Record<string, string> = Object.fromEntries(
    LICENSE_STATUS_META.map(({ key, color }) => [key, color]),
);

/**
 * The columns data for the licenses table.
 */
export const LICENSE_COLUMNS: TableColumn[] = [
    { field: 'screenshot', header: 'Screenshot', width: '100px', type: 'image' },
    {
        field: 'licenseKey',
        header: 'License Key',
        width: '200px',
        type: 'status-copy',
        hasRedirect: true,
        noCapitalize: true, // Prevents the text from being Capitalized since the styles.scss has rule there that would capitalize the first letter
        ...SORTABLE,
        colorMap: LICENSE_STATUS_ACCENT_COLORS,
    },

    { field: 'alias', header: 'Alias', width: '200px' },
    // Holds `TAGS_VISIBLE_LIMIT` badges plus the "+N" on one line for the pairs that actually
    // occur — "philips" + "plug schedule" is the widest at 153px, the count adds 19px and the
    // cell gutters 28px. Sized to real data rather than the theoretical longest pair, which
    // wanted 230px and pushed the table into horizontal scroll; the column shares the table's
    // leftover width anyway, so it renders wider than this whenever there is room.
    { field: 'tags', header: 'Tags', width: '210px', type: 'tags' },
    { field: 'dealer', header: 'Dealer', width: '200px', ...SORTABLE },
    { field: 'anydesk', header: 'Anydesk', width: '180px' },
    // "B8:27:EB:1A:2C:3D" is 17 chars; 160px keeps the full address on one line without
    // extra slack, matching how the other device-identifier columns above are sized.
    // `noCapitalize` keeps every octet's casing as reported instead of the table's default
    // sentence-case display forcing just the first character uppercase.
    { field: 'macAddress', header: 'MAC Address', width: '170px', noCapitalize: true },
    // 30 chars needs roughly 190px of text box, so the column is widened to match — at
    // 110px the CSS ellipsis cut in around 13 characters and the limit never showed.
    { field: 'host', header: 'Host', width: '240px', truncateLimit: 30 },
    { field: 'installationDate', header: 'Installation Date', width: '140px', ...SORTABLE },
    {
        field: 'installRequestDate',
        header: 'Installation Request Date',
        width: '140px',
        ...SORTABLE,
    },
    {
        field: 'actions',
        header: 'Actions',
        width: '80px',
        minWidth: '80px',
        type: 'actions',
        actions: [{ icon: 'delete', name: 'delete', color: 'red' }],
    },
];

/**
 * Valid fields for license search.
 */
export const LICENSE_SEARCH_FIELDS: string[] = [
    'licenseId', // UUID partial search - confirmed working per backend team
    'licenseKey', // TODO: Pending backend support for partial search on UUID binary column
    'alias',
    'hostLocation.city',
    'hostLocation.zip',
    'hostLocation.region',
    'hostLocation.hostLocationName',
    'owner.firstName',
    'owner.lastName',
];

/**
 * License column `field` → the `sortBy` path `GET /api/licenses` orders by.
 *
 * @remarks
 * Sorting is served by the API, so each entry names the path into the *payload* rather than the
 * row field its cell renders from. The two diverge wherever the mapper renames or formats a
 * value — Installation Date reads `installDate` upstream. Compare `mapLicenseToUi` in the
 * licenses service, which walks the same paths.
 *
 * @remarks
 * A column missing from this map sends no `sortBy` of its own and falls back to
 * {@link LICENSE_DEFAULT_SORT}, so a header that gains {@link SORTABLE} before an entry here
 * degrades to the default order instead of asking the API to order by a path it cannot resolve.
 */
export const LICENSE_SORT_FIELDS: Record<string, string> = {
    licenseKey: 'licenseKey',
    dealer: 'dealer',
    installationDate: 'installDate',
    installRequestDate: 'installRequestDate',
};

/**
 * Sort applied to the license list before the user touches a header.
 *
 * @remarks
 * Newest first, so a license that was just generated shows at the top of the table. Matches the
 * single-dealer license table. Points at a column that is not {@link SORTABLE}, so clicking any
 * sortable header is always a visible change away from this baseline.
 */
export const LICENSE_DEFAULT_SORT = { field: 'createdAt', order: 'desc' } as const;
