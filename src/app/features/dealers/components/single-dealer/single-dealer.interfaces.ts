import { Signal } from '@angular/core';
import { MetadataRecord } from '@core/services/licenses/licenses.interfaces';
import { UILicense } from '@features/licenses/interfaces/ui-license-table.interface';
import { TableColumn, TableTag } from '@shared';

/** Mapped UI shape for the single-dealer header. */
export interface UiSingleDealer {
    businessName: string;
    dealerAlias: string;
    statusLabel: string;
    locationLine: string;
    dealerSinceDisplay: string;
}

/** Data shape for hydrating the dealer edit form */
export interface DealerEditHydration {
    userId: string;
    clientInformationId: string;
    initialEmail: string;
    userMetadata: MetadataRecord | null;
    firstName: string;
    lastName: string;
    contactPersonPhone: string;
    contactPerson: string;
    /** `clientInformation.metadata` from the API (used when patching client metadata). */
    clientMetadata: MetadataRecord | null;
    businessName: string;
    dealerAlias: string;
    dealerId: string;
    city: string;
    state: string;
    region: string;
    /**
     * Whether the dealer account is active, driving the modal's Active toggle. Read from the
     * record's `status` block (falling back to `user.statusId`) and sent back as the patch body's
     * top-level `status` boolean.
     */
    isActive: boolean;
    /** Carried from GET dealer / user for PATCH `/api/users/{id}` (not edited in this form). */
    username?: string;
    auth0UserId?: string;
    statusId?: number;
    organizationIdSignin?: string;
    profilePicture?: string | null;
    /**
     * Auth0 email verification state, shown as the caption under the modal's Email Address field.
     * `null` reads as unverified — the API sends it for an address that was never verified. Only an
     * absent field renders no caption, since that is the record saying nothing either way.
     */
    emailVerified?: boolean | null;
    /**
     * ISO timestamp of the last password reset, shown as the caption under Reset Password.
     * Null or absent when the account has never been reset.
     */
    lastPasswordReset?: string | null;
}

/** Payload emitted when updating a dealer */
export interface DealerEditSubmitPayload {
    userId: string;
    clientInformationId: string;
    initialEmail: string;
    userMetadata: MetadataRecord | null;
    firstName: string;
    lastName: string;
    dealerId: string;
    dealerAlias: string;
    businessName: string;
    contactPerson: string;
    contactPersonPhone: string;
    emailAddress: string;
    city: string;
    state: string;
    region: string;
    /** State of the Active toggle at submit time; goes out as the patch body's `status`. */
    isActive: boolean;
    username?: string;
    auth0UserId?: string;
    statusId?: number;
    organizationIdSignin?: string;
    profilePicture?: string | null;
    /**
     * Newly picked avatar awaiting upload, or null when the image was not touched. The parent
     * uploads it and sends the resulting URL as `user.profilePicture`.
     */
    profileImageFile?: File | null;
}

/** Callback handlers for dealer loading process */
export interface DealerLoadCallbacks {
    /** Called when loading completes successfully */
    onComplete?: () => void;
    /** Called when refreshing the data fails */
    onRefreshFailed?: () => void;
}

/** UI model for license action events */
export interface LicenseActionEvent {
    /** The action identifier (e.g., 'edit', 'delete') */
    action: string;
    /** The license row data */
    row: UILicense;
}

/**
 * A license tag together with the two colours its chip renders with.
 *
 * @remarks The API sends one hex per tag; it paints the label directly and, at 12% opacity, the
 * fill behind it — so the chip needs no palette entry of its own. Both are resolved in
 * `mapDealerLicenseToRow` rather than the template, which only binds them.
 */
export interface SingleDealerLicenseTag {
    label: string;
    /** The tag's own hex colour, or the neutral fallback when it carries none. */
    color: string;
    /** `color` at 12% opacity, as `rgba()`. */
    background: string;
}

/**
 * Viewport coordinates the Tags overflow card is pinned to.
 *
 * @remarks The card is `position: fixed`, so it carries one vertical edge and never both:
 * `top` when it hangs below its trigger, `bottom` when there is no room there and it flips above.
 */
export interface SingleDealerTagsPopoverAnchor {
    left: number;
    top: number | null;
    bottom: number | null;
    placement: 'top' | 'bottom';
}

/**
 * A speed reading together with the colours its cell is painted with.
 *
 * @remarks Green at or above the healthy threshold and red below it, each on its own colour at 12%
 * — so a slow license is visible while scanning the column rather than only on reading the
 * number. Both colours are null when the license reported no speed at all, which leaves the style
 * bindings unset and the cell with the table's own plain text.
 */
export interface SingleDealerSpeedCell {
    label: string;
    color: string | null;
    background: string | null;
}

/** Row shape for the License tab table on the single-dealer page. */
export interface SingleDealerLicenseRow {
    id: string;
    /** Undefined when the license has no screenshot, matching `UILicense` on the licenses table. */
    screenshot: string | undefined;
    licenseKey: string;
    licenseKeyStatus: string;
    tags: SingleDealerLicenseTag[];
    host: string;
    /**
     * Raw `hostLocationId` from the API, kept alongside the display `host` string so a click can
     * tell an unassigned license (null) from one whose host name just didn't resolve.
     */
    hostLocationId: string | null;
    alias: string;
    lastUpdate: string;
    lastStartup: string;
    uploadSpeed: SingleDealerSpeedCell;
    downloadSpeed: SingleDealerSpeedCell;
    displayStatus: string;
    macAddress: string;
    anydesk: { label: string; value: string }[];
    screen: string;
    installationDate: string;
    installationRequestDate: string;
    /**
     * Raw ISO `installDate`, kept alongside the formatted cell so the edit modal can seed its
     * picker without re-parsing the display string.
     */
    installDateRaw: string | null;
    /** Raw ISO `installRequestDate`, the counterpart to {@link installDateRaw}. */
    installRequestDateRaw: string | null;
    /**
     * Raw `alias`, kept alongside the formatted cell so the edit modal seeds with the stored value
     * rather than the em-dash placeholder an empty alias renders as.
     */
    aliasRaw: string | null;
    /** Drives the Activate toggle in the license table. */
    activate: boolean;
}

/** The two license row fields that are editable inline via the pencil affordance. */
export type SingleDealerDateField = 'installationDate' | 'installationRequestDate';

/** The license alias cell currently open in the edit modal. */
export interface SingleDealerAliasEdit {
    /** License id, used as both the row key and the update endpoint's path segment. */
    licenseId: string;
    /** Currently stored alias, seeding the input. Empty when the license has none. */
    currentAlias: string;
}

/** The license row whose Delete icon is waiting on the confirmation modal. */
export interface SingleDealerLicenseDeletePrompt {
    /** License id, handed to `DELETE /api/licenses/:id` and used as the row key afterwards. */
    licenseId: string;
    /** License key, named in the failure toast so the user can tell which row did not delete. */
    licenseKey: string;
}

/** The license row whose Activate toggle is waiting on the confirmation modal. */
export interface SingleDealerActivationPrompt {
    /** License id, used as the row key when the confirmed state is written back. */
    licenseId: string;
    /** License key, named in the modal message so the user can tell which row they hit. */
    licenseKey: string;
    /** The state the toggle would move to — `true` activates, `false` deactivates. */
    nextState: boolean;
    /** Whether the license is paired to a player device, so a deactivation also unlinks it. */
    isPaired: boolean;
}

/** The license date cell currently open in the edit modal. */
export interface SingleDealerDateEdit {
    /** License id, used as both the row key and the update endpoint's path segment. */
    licenseId: string;
    /** Which of the two date columns is being edited. */
    field: SingleDealerDateField;
    /** Heading shown in the modal, taken from the column header. */
    label: string;
    /** Currently stored value, seeding the picker. Null when the cell is empty. */
    currentDate: Date | null;
    /**
     * Earliest allowed date, or null when unbounded. Set when editing the installation date, which
     * cannot precede the request date already on the row.
     */
    minDate: Date | null;
    /**
     * Latest allowed date, or null when unbounded. Set when editing the request date, which cannot
     * run past the installation date already on the row.
     */
    maxDate: Date | null;
    /** Message shown when the picked date breaks {@link minDate} / {@link maxDate}. */
    boundsMessage: string;
}

/** Acknowledgement shown after an edit saves. */
export interface SingleDealerEditSuccess {
    /** Heading naming what was updated, eg. "Installation Date Updated". */
    title: string;
    /** Body text confirming the change landed. */
    message: string;
    /**
     * Whether dismissing the acknowledgement reloads the page.
     *
     * @remarks Set by the dealer edit, whose changes reach further than the record this page
     * fetches — the sub-navbar, the stats blocks and the license rows all read from the account it
     * patched. The inline license edits leave it unset: each writes its own row back in place, so a
     * reload there would only cost the user the pages they had loaded.
     */
    reloadOnClose?: boolean;
}

/**
 * The license toolbar's narrowing that lives outside the filter tree.
 *
 * @remarks The Timezone dropdown and the date range picker each hold their own state rather than a
 * node in the tree, so they are handed to `buildSingleDealerLicenseFilters` separately. Both are
 * optional: an absent or null field contributes nothing to the request.
 */
export interface SingleDealerToolbarFilters {
    /** Id of the picked timezone, narrowing on the host location's own. */
    timezoneId?: number | null;
    /** Picked creation-date window, inclusive at both ends. */
    dateRange?: { start: Date; end: Date } | null;
}

/** Row shape for the Zone tab table on the single-dealer page. */
export interface SingleDealerZoneRow {
    id: string;
    zoneName: string;
    hostCount: number;
    licenseCount: number;
    status: string;
    createdAt: string;
}

/** Row shape for the Impersonate Log tab table on the single-dealer page. */
export interface SingleDealerImpersonateLogRow {
    id: string;
    impersonator: string;
    email: string;
    ipAddress: string;
    action: string;
    timestamp: string;
    status: string;
}

/** Union of every row shape rendered across the single-dealer tabs. */
export type SingleDealerTableRow =
    SingleDealerLicenseRow | SingleDealerZoneRow | SingleDealerImpersonateLogRow;

/** Payload emitted by `<app-table-panel>` when a redirectable cell is clicked. */
export interface SingleDealerCellClickEvent {
    field: string;
    value: unknown;
    row: SingleDealerTableRow;
}

/** A tab that renders a table panel. */
export interface SingleDealerTableTabConfig {
    kind: 'table';
    label: string;
    /**
     * Heading shown above the tab's table.
     *
     * @remarks Separate from {@link label}, which names the tab itself. Required rather than
     * optional so a new tab has to name its table — the shared panel's default reads
     * "Data Table", which is wrong on every tab here.
     */
    tableTitle: string;
    /**
     * Status legend rendered beside {@link tableTitle}.
     *
     * @remarks Optional — a tab whose rows carry no status dot omits it and shows the title alone.
     */
    tableTags?: TableTag[];
    columns: TableColumn[];
    /**
     * Rows for the tab's table.
     *
     * @remarks Read-only here — the Licenses tab supplies a `computed` of its sorted, page-capped
     * rows, while the static tabs supply a plain signal.
     */
    data: Signal<SingleDealerTableRow[]>;
    placeholder: string;
    showFilters: boolean;
    /**
     * Whether the tab's table header carries the column filters and their reset button.
     *
     * @remarks Separate from {@link showFilters}, which drives the toolbar's own "Filter by"
     * dropdown: this one is the table's per-column filtering, and it is what puts pantry's
     * reset-column-filters button beside the column-visibility gear. Client-side, so it narrows
     * only the rows already fetched — see the Licenses tab, which pages in from the server.
     */
    filterEnabled: boolean;
    /** Drives the table's skeleton state. Omitted for tabs whose data is not fetched. */
    loading?: Signal<boolean>;
    /** Drives the spinner shown over existing rows while a Show More page is in flight. */
    overlay?: Signal<boolean>;
    /**
     * Row count across all pages, for the footer count and Show More. Omitted for tabs that load
     * everything up front, which fall back to the length of their own data.
     */
    total?: Signal<number>;
}

/** The Hosts tab, which owns its own table, fetching and filters. */
export interface SingleDealerHostsTabConfig {
    kind: 'hosts';
    label: string;
}

/** The Advertisers tab, which owns its own table and fetching. */
export interface SingleDealerAdvertisersTabConfig {
    /** Discriminator. */
    kind: 'advertisers';
    /** Tab label. */
    label: string;
}

/** The Activity tab, which owns its own activity log table. */
export interface SingleDealerActivityTabConfig {
    kind: 'activity';
    label: string;
}

/** The Territory tab, which owns its own map, General Information card and host list. */
export interface SingleDealerTerritoryTabConfig {
    kind: 'territory';
    label: string;
}

/** The Impersonate Log tab, which owns its own table, replay and deletes. */
export interface SingleDealerImpersonateTabConfig {
    /** Discriminator. */
    kind: 'impersonate';
    /** Tab label. */
    label: string;
}

/** The Programmatic tab, which owns its own provider and host toggles. */
export interface SingleDealerProgrammaticTabConfig {
    /** Discriminator. */
    kind: 'programmatic';
    /** Tab label. */
    label: string;
}

/** Per-tab configuration for the single-dealer tabs section. */
export type SingleDealerTabConfig =
    | SingleDealerTableTabConfig
    | SingleDealerHostsTabConfig
    | SingleDealerAdvertisersTabConfig
    | SingleDealerActivityTabConfig
    | SingleDealerImpersonateTabConfig
    | SingleDealerProgrammaticTabConfig
    | SingleDealerTerritoryTabConfig;
