import { TableAction } from '@shared';

import { DealerEditHydration, SingleDealerDateField } from './single-dealer.interfaces';

/**
 * Per-column wiring for the editable license date cells: the modal heading, the row field holding
 * the raw ISO value, and the key the update endpoint expects.
 */
export const SINGLE_DEALER_DATE_FIELDS: Record<
    SingleDealerDateField,
    {
        label: string;
        raw: 'installDateRaw' | 'installRequestDateRaw';
        dto: 'installDate' | 'installRequestDate';
    }
> = {
    installationDate: {
        label: 'Installation Date',
        raw: 'installDateRaw',
        dto: 'installDate',
    },
    installationRequestDate: {
        label: 'Installation Request Date',
        raw: 'installRequestDateRaw',
        dto: 'installRequestDate',
    },
};

/** Empty hydration state for a new or unloaded dealer */
export const EMPTY_DEALER_HYDRATION: DealerEditHydration = {
    userId: '',
    clientInformationId: '',
    initialEmail: '',
    userMetadata: null,
    firstName: '',
    lastName: '',
    contactPersonPhone: '',
    contactPerson: '',
    clientMetadata: null,
    businessName: '',
    dealerAlias: '',
    dealerId: '',
    city: '',
    state: '',
    region: '',
    isActive: true,
} as const;

/** Path to the global SVG sprite */
export const SPRITE_PATH = 'assets/icons/icons-sprite.svg';

/**
 * Elements a press must never turn into a table drag-pan: anything clickable, anything typed into,
 * and the header row, whose cells carry the pantry's own sort and resize gestures.
 */
export const TABLE_PAN_IGNORED_TARGETS =
    'button, a, input, label, select, textarea, ntv-toggle-button, thead, [contenteditable="true"]';

/**
 * Pointer travel, in pixels, past which a drag-pan swallows the click it produces instead of letting
 * it read as a cell click. Below it a press with a little wobble still opens the license.
 */
export const TABLE_PAN_CLICK_THRESHOLD = 4;

/**
 * Overflow actions for a license row, rendered in the Actions cell's ellipsis popover beside the
 * inline Delete icon.
 *
 * @remarks `name` doubles as the menu label and the key `onActionClick` looks up in
 * `DEALER_LICENSE_ACTION_BY_NAME`, so these stay display-cased. Screenshot and Reboot Player only
 * for now: Reboot Pi keeps its modal flow, so adding it back here is all it takes to restore it.
 * Icons are raw sprite ids — the popover builds its `<use href>` from them directly rather than
 * through {@link SVG_ICONS}. Typed with `color` mandatory because `<app-table-actions>` declares it
 * that way, unlike the optional `color` on {@link TableAction} that inline action icons are built
 * from.
 */
export const SINGLE_DEALER_LICENSE_MORE_ACTIONS: Required<
    Pick<TableAction, 'icon' | 'name' | 'color'>
>[] = [
    { icon: 'screenshot', name: 'Screenshot', color: '#D10334' },
    { icon: 'power', name: 'Reboot Player', color: '#D10334' },
];

/**
 * Colors for the license toolbar's Bulk Delete and Export buttons.
 *
 * @remarks Named here rather than inlined so each hex reads as the theme token it is, since the
 * toolbar takes them as plain strings: `primary-100` / `primary-600` for the muted Bulk Delete fill
 * and its slate label, `accent-main` for Export's red.
 */
export const SINGLE_DEALER_TOOLBAR_BUTTON_COLORS = {
    /** `primary-100` — Bulk Delete's flat fill. */
    BULK_DELETE_FILL: '#E6E7EA',
    /** `primary-600` — Bulk Delete's label and trash glyph. */
    BULK_DELETE_TEXT: '#586176',
    /** `accent-main` — Export's label and glyph, matching the border its variant already draws. */
    EXPORT_TEXT: '#D10334',
} as const;

/** Page size sent as `limit` when fetching the dealer's licenses. */
export const SINGLE_DEALER_LICENSE_PAGE_SIZE = 15;

/**
 * License column `field` → the `sortBy` path `GET /api/dealers/:id/licenses` orders by.
 *
 * @remarks Sorting is served by the API, so each column names the path into the *payload* rather
 * than the row field its cell renders from. The two diverge wherever a value is formatted for
 * display or lifted out of a nested block: the Host cell reads
 * `hostLocation.hostLocationName`, and the speed columns read the `internetMetric` numbers behind
 * their `'40 MB/s'` text. Compare `mapDealerLicenseToRow`, which walks the same paths.
 *
 * @remarks A column missing from this map sends no `sortBy` of its own and falls back to
 * {@link SINGLE_DEALER_LICENSE_DEFAULT_SORT}, so a header that gains `SORTABLE` before an entry
 * here degrades to the default order instead of erroring.
 */
/**
 * How many tags the Licenses table's Tags cell renders before the rest collapse behind the
 * "+N" chip that opens the overflow card.
 *
 * @remarks The column is 180px wide, which holds two chips on a line — a third wraps and stretches
 * every row in the table. Raising this means widening the column to match.
 */
export const SINGLE_DEALER_TAGS_VISIBLE_LIMIT: number = 2;

/**
 * The Tags overflow card's own box and spacing, mirrored from `.tags-popover` in the stylesheet.
 *
 * @remarks These numbers only place the card; the stylesheet draws it. They are duplicated here
 * because the card is pinned to viewport coordinates measured before it paints, so its size has
 * to be known up front — see `resolveTagsPopoverAnchor`. Changing one means changing the other.
 */
export const SINGLE_DEALER_TAGS_POPOVER = {
    /** Card box, matching the stylesheet's `max-width` / `max-height`. */
    maxWidth: 300,
    maxHeight: 280,
    /** Distance between the card and its trigger. */
    gap: 6,
    /** Closest the card may sit to a viewport edge. */
    viewportMargin: 8,
} as const;

export const SINGLE_DEALER_LICENSE_SORT_FIELDS: Record<string, string> = {
    licenseKey: 'licenseKey',
    host: 'hostLocation.hostLocationName',
    alias: 'alias',
    lastUpdate: 'licenseTimestamp.contentsUpdated',
    lastStartup: 'licenseTimestamp.timeIn',
    uploadSpeed: 'internetMetric.uploadMbps',
    downloadSpeed: 'internetMetric.downloadMbps',
    displayStatus: 'deviceStatus.displayStatus',
    macAddress: 'deviceInfo.macAddress',
    screen: 'screen.screenName',
    installationDate: 'installDate',
    installationRequestDate: 'installRequestDate',
};

/**
 * Sort applied to the dealer's licenses before the user touches a header.
 *
 * @remarks Mirrors `DEALER_DEFAULT_SORT` on the dealer list: without it the first request carries
 * no `sortBy` at all, so the initial order is whatever the API defaults to and the first header
 * click looks like it did nothing. Deliberately points at a column that is not `SORTABLE`, so
 * clicking any sortable column is always a visible change away from this baseline.
 */
export const SINGLE_DEALER_LICENSE_DEFAULT_SORT = { field: 'createdAt', order: 'desc' } as const;

/**
 * Fallback countdown (seconds) for Change password after a successful send, used only when
 * `GET /api/dealers/:id/change-password-expiry` reports no usable TTL.
 */
export const DEALER_CHANGE_PASSWORD_MIN_COOLDOWN_SECONDS = 5 * 60;

/** User-facing labels for the dealer save success message */
export const DEALER_SAVE_MESSAGES = {
    DEFAULT: 'Dealer and account details were updated successfully.',
    EMAIL_CHANGED:
        'Your changes have been saved. If you updated your email, check your inbox to verify the new address.',
    REFRESH_FAILED:
        'Your changes were saved, but this page could not be refreshed. Try reloading the browser.',
} as const;

/** Shown when force-password-change hits the server rate limit (502). */
export const DEALER_PASSWORD_CHANGE_LIMIT = {
    TITLE: 'Change password',
    MESSAGE:
        'Too many password reset requests. For security reasons, please wait a few minutes before trying again.',
} as const;

/** Display labels and tooltips */
export const DEALER_UI_LABELS = {
    PASSWORD_RESET_SENT: 'Password reset sent',
    CHANGES_SAVED: 'Changes saved',
    MODIFY: 'Modify',
    LICENSES: 'Licenses',
    SEARCH_PLACEHOLDER: 'Search by License Key or Alias',
    LICENSE_DELETE_TITLE: 'Delete License?',
    LICENSE_DELETE_MESSAGE:
        'This action cannot be undone. All related data for this <strong>License</strong> will be removed and will no longer be accessible.',
    LICENSE_DELETE_CONFIRM: 'Delete',
    LICENSE_DELETE_SUCCESS_TITLE: 'License deleted',
    LICENSE_DELETE_SUCCESS_MESSAGE: 'The license was deleted successfully.',
    LICENSE_BULK_DELETE_TITLE: 'Confirm Bulk Deleting Licenses',
    LICENSE_BULK_DELETE_CONFIRM: 'Delete',
    LICENSE_BULK_DELETE_SUCCESS_TITLE: 'Bulk Deletion Success',
    LICENSE_BULK_DELETE_SUCCESS_MESSAGE: 'Selected licenses have been successfully deleted.',
    LICENSE_EXPORT_ERROR_TITLE: 'Export Failed',
    LICENSE_EXPORT_ERROR_MESSAGE:
        'An error occurred while exporting the licenses. Please try again.',
    DEALER_DELETE_SUCCESS_TITLE: 'Successfully Deleted',
} as const;
