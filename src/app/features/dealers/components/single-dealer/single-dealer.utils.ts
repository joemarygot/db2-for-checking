import { HttpErrorResponse } from '@angular/common/http';
import {
    ApiClientInformation,
    ApiDealerInformation,
    ApiDealerLicense,
    ApiDealerLicenseTag,
    DealerPatchBody,
    DealerPatchUserBody,
    DealerStatusInformation,
    DealerUserInfo,
} from '@core/services/dealer/dealer.interface';
import {
    AcountStatus,
    endOfDay,
    FilterOption,
    formatDateDisplay,
    formatDateOnly,
    hexToRgba,
    isHexColor,
    startOfDay,
    toValidDate,
} from '@shared';

import {
    DealerEditHydration,
    DealerEditSubmitPayload,
    SingleDealerLicenseRow,
    SingleDealerLicenseTag,
    SingleDealerSpeedCell,
    SingleDealerToolbarFilters,
} from './single-dealer.interfaces';

/** Placeholder rendered in a license cell with no value. */
const EMPTY_CELL = '—';

/** Empty payload used before a dealer record is available. */
const EMPTY_DEALER_EDIT_HYDRATION: DealerEditHydration = {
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
};

/**
 * Flat dealer record shape returned by `GET /api/users/:id`, where user scalars sit at the top
 * level instead of under `user`, and `clientInformation` may hang off the first client assignment.
 */
type FlatDealerRecord = Partial<DealerUserInfo> & {
    clientInformation?: ApiClientInformation;
    userClientAssignments?: { clientInformation?: ApiClientInformation }[];
};

/**
 * @private
 * @description Resolves the two dealer payload shapes the app receives: `GET /api/dealers`
 * nests the account under `user`, while `GET /api/users/:id` returns it flat.
 * @param api - Dealer record from either endpoint
 * @returns The user scalars and client information, wherever they were nested
 */
function resolveDealerRecord(api: ApiDealerInformation): {
    user: Partial<DealerUserInfo>;
    clientInformation: ApiClientInformation | undefined;
} {
    const flat = api as FlatDealerRecord;
    return {
        user: api.user ?? flat,
        clientInformation:
            api.clientInformation ?? flat.userClientAssignments?.[0]?.clientInformation,
    };
}

/**
 * @public
 * @description Flattens a dealer record into the form-ready shape `<app-edit-dealer-modal [dealer]>`
 * expects: pulls scalar fields from `user` and `clientInformation`, reads `contactPerson` from the
 * client metadata (falling back to `firstName` + `lastName`), reduces the contact number to the
 * digits the form's control accepts, and carries non-edited identity fields (`username`,
 * `auth0UserId`, `statusId`, `organizationIdSignin`, `profilePicture`) through for the PATCH call.
 * Accepts both the nested (`/api/dealers`) and flat (`/api/users/:id`) payload shapes.
 * @remarks
 * This doubles as the baseline `buildDealerPatchBody` diffs against, so every value here has to be
 * in the shape the form will hand back — normalizing on one side only would read as an edit and
 * patch a field the admin never touched.
 * @param api - Dealer record from the API, or null before/without a fetched record
 * @returns Populated hydration payload, or an all-empty one when `api` is null so the
 * modal's reactive form can still bind without errors
 */
export function mapDealerToEditHydration(api: ApiDealerInformation | null): DealerEditHydration {
    if (!api) {
        return { ...EMPTY_DEALER_EDIT_HYDRATION };
    }
    const { user: u, clientInformation: ci } = resolveDealerRecord(api);
    const fullName = `${u?.firstName ?? ''} ${u?.lastName ?? ''}`.trim();
    const contactPerson = String(ci?.metadata?.['contactPerson'] ?? '').trim();
    return {
        userId: u?.userId ?? '',
        clientInformationId: ci?.clientInformationId ?? '',
        initialEmail: u?.emailAddress ?? '',
        userMetadata: u?.metadata ?? null,
        firstName: u?.firstName ?? '',
        lastName: u?.lastName ?? '',
        contactPersonPhone: toContactNumberDigits(u?.contactNumber),
        contactPerson: contactPerson || fullName,
        clientMetadata: ci?.metadata ?? null,
        businessName: ci?.businessName ?? '',
        dealerAlias: ci?.alias ?? '',
        dealerId: '',
        city: ci?.city ?? '',
        state: ci?.state ?? '',
        region: ci?.region ?? '',
        isActive: resolveDealerIsActive(api, u),
        username: u?.username,
        auth0UserId: u?.auth0UserId,
        statusId: u?.statusId,
        organizationIdSignin: u?.organizationIdSignin,
        profilePicture: u?.profilePicture,
        emailVerified: u?.emailVerified,
        lastPasswordReset: u?.lastPasswordReset ?? null,
    };
}

/**
 * @private
 * @description Resolves whether a dealer account is active for the modal's Active toggle, reading
 * `status` in each of the three shapes it arrives in: the plain boolean the PATCH body writes, the
 * `{ statusId, statusLabel }` block `GET /api/dealers` returns, and — for the flat
 * `GET /api/users/:id` shape, which carries no status at all — the account's own `statusId`.
 * Defaults to active when none is present, so a record missing the field never renders as
 * deactivated.
 * @param api - Dealer record from either endpoint
 * @param user - User scalars resolved out of that record
 * @returns Whether the dealer reads as active
 */
function resolveDealerIsActive(api: ApiDealerInformation, user: Partial<DealerUserInfo>): boolean {
    const status = api.status as DealerStatusInformation | boolean | null | undefined;
    if (typeof status === 'boolean') {
        return status;
    }
    const label = normalizeString(status?.statusLabel).toLowerCase();
    if (label) {
        return label === 'active';
    }
    const statusId = status?.statusId ?? user.statusId;
    return statusId === undefined ? true : statusId === AcountStatus.ACTIVE;
}

/**
 * @private
 * @description Unwraps the city autocomplete's composite `city|state|region` selection key back to
 * the plain city name the API stores.
 * @param value - Raw `city` form value
 * @returns City name without the state/region suffix
 */
function toPlainCity(value: unknown): string {
    return normalizeString(normalizeString(value).split('|')[0]);
}

/**
 * @private
 * @description Reduces a stored contact number to the bare digits the edit form's `contactNumber`
 * control accepts, dropping separators and a US country code.
 * @remarks
 * Stored numbers carry whatever formatting they were typed with — `916-833-3203` is ten digits but
 * fails the control's `^[0-9]{10}$` pattern, which hydrated the form straight into an invalid state
 * over a number that was never wrong. The form already strips separators as you type, so digits-only
 * is the shape it treats as canonical; this just applies it on the way in.
 *
 * A digit run that is neither ten long nor eleven-with-a-leading-`1` is returned as-is rather than
 * truncated, so a genuinely malformed number keeps its real value and reports itself through
 * validation instead of being quietly cut to length.
 * @param value - Contact number as stored on the account
 * @returns Digits only, or the untouched digit run when it is not a recognizable US number
 */
function toContactNumberDigits(value: unknown): string {
    const digits = normalizeString(value).replace(/\D/g, '');
    if (digits.length === 11 && digits.startsWith('1')) {
        return digits.slice(1);
    }
    return digits;
}

/**
 * One field of a patch block: which key it goes out as, which submitted value fills it, which
 * baseline field decides whether it changed, and how the submitted value is read when the form
 * holds it in a different shape than the API.
 */
interface DealerPatchFieldSpec<TKey extends string> {
    key: TKey;
    from: keyof DealerEditSubmitPayload;
    against: keyof DealerEditHydration;
    read?: (value: unknown) => string;
}

/** `user` block fields and the hydration fields they are diffed against */
const USER_PATCH_FIELDS: DealerPatchFieldSpec<
    'firstName' | 'lastName' | 'emailAddress' | 'contactNumber'
>[] = [
    { key: 'firstName', from: 'firstName', against: 'firstName' },
    { key: 'lastName', from: 'lastName', against: 'lastName' },
    { key: 'emailAddress', from: 'emailAddress', against: 'initialEmail' },
    { key: 'contactNumber', from: 'contactPersonPhone', against: 'contactPersonPhone' },
];

/** `clientInformation` block fields, excluding the metadata-encoded `contactPerson` */
const CLIENT_INFORMATION_PATCH_FIELDS: DealerPatchFieldSpec<
    'businessName' | 'alias' | 'city' | 'state' | 'region'
>[] = [
    { key: 'businessName', from: 'businessName', against: 'businessName' },
    { key: 'alias', from: 'dealerAlias', against: 'dealerAlias' },
    { key: 'city', from: 'city', against: 'city', read: toPlainCity },
    { key: 'state', from: 'state', against: 'state' },
    { key: 'region', from: 'region', against: 'region' },
];

/**
 * @private
 * @description Diffs each spec's submitted value against its baseline, keeping only what changed.
 * Both sides are normalized first, so `null`, `undefined`, and untrimmed whitespace never read as
 * an edit.
 * @param specs - Field mappings for one patch block
 * @param payload - Values emitted by the edit form
 * @param baseline - Hydration the form was populated from
 * @returns Changed fields keyed by their patch-body names, empty when nothing differs
 */
function collectChangedFields<TKey extends string>(
    specs: DealerPatchFieldSpec<TKey>[],
    payload: DealerEditSubmitPayload,
    baseline: DealerEditHydration,
): Partial<Record<TKey, string>> {
    const changed: Partial<Record<TKey, string>> = {};
    for (const { key, from, against, read } of specs) {
        const value = (read ?? normalizeString)(payload[from]);
        if (value !== normalizeString(baseline[against])) {
            changed[key] = value;
        }
    }
    return changed;
}

/**
 * @public
 * @description Builds the body for `PATCH /api/dealers/:userId` from an edit-dealer submission,
 * splitting the changes into the endpoint's `user` and `clientInformation` blocks. Only fields that
 * differ from the hydrated baseline are sent — the endpoint is partial by contract — and each block
 * is omitted entirely when nothing inside it changed. `contactPerson` goes out as a JSON-encoded
 * `clientInformation.metadata` string merged onto the existing record so other keys survive, and a
 * flipped Active toggle goes out as the top-level `status` boolean.
 * @param payload - Values emitted by `<app-edit-dealer-modal (update)>`
 * @param baseline - Hydration the form was populated from
 * @returns Patch body, empty (no blocks) when nothing changed
 */
export function buildDealerPatchBody(
    payload: DealerEditSubmitPayload,
    baseline: DealerEditHydration,
): DealerPatchBody {
    const body: DealerPatchBody = {};

    const userChanges = collectChangedFields(USER_PATCH_FIELDS, payload, baseline);
    if (Object.keys(userChanges).length > 0) {
        const auth0UserId = normalizeString(payload.auth0UserId);
        const user: DealerPatchUserBody = { userId: payload.userId, ...userChanges };
        if (auth0UserId) {
            user.auth0UserId = auth0UserId;
        }
        body.user = user;
    }

    const clientInformation: NonNullable<DealerPatchBody['clientInformation']> =
        collectChangedFields(CLIENT_INFORMATION_PATCH_FIELDS, payload, baseline);

    const contactPerson = normalizeString(payload.contactPerson);
    if (contactPerson !== normalizeString(baseline.contactPerson)) {
        clientInformation.metadata = JSON.stringify({
            ...(baseline.clientMetadata ?? {}),
            contactPerson,
        });
    }

    if (Object.keys(clientInformation).length > 0) {
        body.clientInformation = clientInformation;
    }

    if (payload.isActive !== baseline.isActive) {
        body.status = payload.isActive;
    }

    return body;
}

/**
 * @public
 * @description True when a {@link buildDealerPatchBody} result carries no changes, so the request
 * can be skipped.
 * @param body - Patch body to inspect
 * @returns Whether every block is absent
 */
export function isDealerPatchEmpty(body: DealerPatchBody): boolean {
    return (
        !body.user &&
        !body.clientInformation &&
        !body.userClientAssignment &&
        body.status === undefined
    );
}

/**
 * @public
 * @description Adds an uploaded avatar URL to a patch body's `user` block, creating that block when
 * the image is the only change. Returns the body untouched when there is no new URL.
 * @param body - Patch body from {@link buildDealerPatchBody}
 * @param userId - Dealer user id, required on the `user` block
 * @param profilePicture - Uploaded image URL, or null when the avatar was not replaced
 * @returns Patch body carrying `user.profilePicture`
 */
export function withDealerProfilePicture(
    body: DealerPatchBody,
    userId: string,
    profilePicture: string | null,
): DealerPatchBody {
    if (!profilePicture) {
        return body;
    }
    return { ...body, user: { ...(body.user ?? { userId }), profilePicture } };
}

const PASSWORD_CHANGE_LIMIT_HTTP_STATUS = 502;
const PASSWORD_CHANGE_LIMIT_ERROR = 'unable to process change password request';

/**
 * @public
 * @description Formats a duration in seconds for UI countdown labels (`X mins Y secs`, or `Y secs` under a minute).
 * @param seconds - Total seconds to format
 * @returns Formatted string (e.g. "5 mins 0 secs", "1 min 5 secs", "56 secs"), or empty when seconds is not positive
 */
export function formatCooldownTime(seconds: number): string {
    if (seconds <= 0) return '';
    const minutes = Math.floor(seconds / 60);
    const secs = seconds % 60;
    const minPart = minutes === 0 ? '' : `${minutes} ${minutes === 1 ? 'min' : 'mins'}`;
    const secPart = `${secs} ${secs === 1 ? 'sec' : 'secs'}`;
    return minPart ? `${minPart} ${secPart}` : secPart;
}

/** Milliseconds in a day, used to age {@link formatLastPasswordChange}'s timestamp. */
const MS_PER_DAY = 86_400_000;

/**
 * @public
 * @description Formats a `lastPasswordReset` timestamp for the caption under Reset Password.
 * @remarks Whole days are counted down rather than rounded, so a reset earlier the same day reads
 * as "today" instead of jumping to a full day. A timestamp in the future — clock skew between the
 * API and the browser — collapses to "today" for the same reason.
 * @param isoTimestamp - The account's last password reset, or null when it has never been reset
 * @returns Caption text (e.g. "Last changed 94 days ago"), or empty when there is no usable date
 */
export function formatLastPasswordChange(isoTimestamp?: string | null): string {
    if (!isoTimestamp) return '';

    const changedAt = new Date(isoTimestamp).getTime();
    if (Number.isNaN(changedAt)) return '';

    const days = Math.floor((Date.now() - changedAt) / MS_PER_DAY);
    if (days <= 0) return 'Last changed today';
    if (days === 1) return 'Last changed yesterday';
    return `Last changed ${days} days ago`;
}

/**
 * @public
 * @description Coerces a value to a trimmed string for safe comparisons and display.
 * @param value - Arbitrary input (often form or API field)
 * @returns Trimmed string, or empty string for nullish input
 */
export function normalizeString(value: unknown): string {
    return String(value ?? '').trim();
}

/**
 * @public
 * @description Strips non-digits from a phone string while preserving a leading plus for tel: URIs.
 * @param phone - Raw phone string
 * @returns Compact string suitable for tel: links
 */
export function getCompactPhone(phone: string): string {
    const compact = phone.replace(/[^\d+]/g, '');
    return compact.length > 0 ? compact : phone;
}

/**
 * @private
 * @description Finds the sibling list a node belongs to — its parent's children, or the tree's own
 * roots when the node is top level.
 * @param nodes - Nodes to search, depth first
 * @param nodeId - Id to match
 * @returns The list holding the node, or null when the id is not in the tree
 */
function findFilterSiblings(nodes: FilterOption[], nodeId: string): FilterOption[] | null {
    if (nodes.some((node) => node.id === nodeId)) {
        return nodes;
    }
    for (const node of nodes) {
        const found = node.children ? findFilterSiblings(node.children, nodeId) : null;
        if (found) {
            return found;
        }
    }
    return null;
}

/**
 * @private
 * @description Clears a node together with everything under it.
 * @param node - Branch root
 * @returns void
 */
function clearFilterBranch(node: FilterOption): void {
    node.checked = false;
    node.indeterminate = false;
    node.children?.forEach(clearFilterBranch);
}

/**
 * @public
 * @description Applies a radio pick to the tree it belongs to: every sibling is cleared along with
 * its whole branch, then the picked node is ticked.
 *
 * @remarks Mutates in place, matching how the filter dropdown itself records selection — the nodes
 * handed to it are the state.
 *
 * @remarks The dropdown clears the picked node's immediate siblings on its own but stops there,
 * which leaves a deeper pick standing wherever a group mixes plain options with sub-groups:
 * `Unassigned` and `Assigned > Online` are siblings under License Status, so choosing one has to
 * drop the other. Clearing each sibling's whole branch is what makes the group read as
 * single-select.
 *
 * @param tree - The toolbar's filter tree
 * @param nodeId - Id of the picked node
 * @returns void
 */
export function applyRadioSelection(tree: FilterOption[], nodeId: string): void {
    const siblings = findFilterSiblings(tree, nodeId);
    if (!siblings) {
        return;
    }
    siblings.forEach(clearFilterBranch);
    const selected = siblings.find((sibling) => sibling.id === nodeId);
    if (selected) {
        selected.checked = true;
    }
}

/**
 * @private
 * @description Collects the ticked options of a filter tree. Only childless nodes are gathered — a
 * node with children renders as a plain header in the dropdown and is never selectable.
 * @param nodes - Nodes to walk, depth first
 * @returns The ticked leaf options, in tree order
 */
function collectCheckedFilterOptions(nodes: FilterOption[]): FilterOption[] {
    return nodes.flatMap((node) => {
        if (node.children?.length) {
            return collectCheckedFilterOptions(node.children);
        }
        return node.checked && node.id ? [node] : [];
    });
}

/**
 * @private
 * @description Resolves a days-ago offset against the current clock.
 * @param days - How many days back to step
 * @returns The date as `YYYY-MM-DD`
 */
function daysAgo(days: number): string {
    const date = new Date();
    date.setDate(date.getDate() - days);
    return formatDateOnly(date);
}

/**
 * @public
 * @description Translates the license toolbar's ticked filter options into the `filters` payload
 * `GET /api/dealers/:id/licenses` is refetched with.
 *
 * @remarks Each group is single-select but the groups combine, so every ticked option contributes
 * its own key and the result is the intersection of them all. An empty `checkedMap` yields an empty
 * object, which the caller drops rather than sending.
 *
 * @remarks The endpoint's own fields (`state`, the nested `deviceStatus` / `playerInfo` blocks) take
 * plain values, matching `DealerService.getDealerLicenses`; only the date ranges need the
 * `_gte` / `_lte` operator form, since there is no other way to express a window.
 *
 * @remarks The timezone and the date range come from the toolbar's own controls rather than the tree,
 * so they arrive in {@link SingleDealerToolbarFilters}. The timezone narrows
 * `hostLocation.timezoneId` — a license carries no timezone of its own, it inherits the one recorded
 * on the host it is installed at.
 *
 * @remarks The date range narrows `createdAt`, the license's own creation timestamp — the same field
 * the table's default order reads. Both bounds go out as full ISO instants covering the whole of the
 * picked days: `createdAt` is a timestamp, so a bare `YYYY-MM-DD` upper bound would resolve to
 * midnight and drop everything created during the end day itself.
 *
 * @remarks The tree's License Status group is deliberately absent here — the endpoint narrows on it
 * through its own `licenseStatus` param, which owns what each status means (notably the `offline_*`
 * windows this used to approximate with client-side date maths). See `resolveLicenseStatusFilters`.
 * Same for "Order by License Status", which orders rather than narrows — see
 * `resolveLicenseStatusOrder`.
 *
 * @param checkedMap - The license filter tree's own checked-id map, as emitted by
 * `LicenseFilterComponent.selectionChange`
 * @param toolbar - Narrowing from the toolbar controls that sit outside the tree
 * @returns Filters for the dealer-licenses request, empty when nothing is ticked
 */
export function buildSingleDealerLicenseFilters(
    checkedMap: Record<string, boolean>,
    toolbar: SingleDealerToolbarFilters = {},
): Record<string, unknown> {
    const filters: Record<string, unknown> = {};
    const map = checkedMap;

    if (toolbar.timezoneId !== undefined && toolbar.timezoneId !== null) {
        filters['hostLocation.timezoneId'] = { _eq: toolbar.timezoneId };
    }

    if (toolbar.dateRange) {
        filters['createdAt'] = {
            _gte: startOfDay(toolbar.dateRange.start).toISOString(),
            _lte: endOfDay(toolbar.dateRange.end).toISOString(),
        };
    }

    // 1. Player UI / Server Versions
    const selectedPlayerUiVersions = Object.keys(map)
        .filter((key) => key.startsWith('player-ui-') && map[key])
        .map((key) => key.replace('player-ui-', ''));

    if (selectedPlayerUiVersions.length > 0) {
        filters['playerInfo.uiVersion'] = { _in: selectedPlayerUiVersions };
    }

    const selectedPlayerServerVersions = Object.keys(map)
        .filter((key) => key.startsWith('player-server-') && map[key])
        .map((key) => key.replace('player-server-', ''));

    if (selectedPlayerServerVersions.length > 0) {
        filters['playerInfo.serverVersion'] = { _in: selectedPlayerServerVersions };
    }

    return filters;
}

/**
 * @private
 * @description Formats a license timestamp as `MM/DD/YY hh:mm AM` for the table's datetime columns.
 * @param value - ISO timestamp from the license payload
 * @returns Formatted datetime, or the em-dash placeholder
 */
function formatLicenseDateTime(value: string | null | undefined): string {
    const date = toValidDate(value);
    if (!date) {
        return EMPTY_CELL;
    }
    const time = date.toLocaleTimeString('en-US', {
        hour: '2-digit',
        minute: '2-digit',
        hour12: true,
    });
    return `${formatDateDisplay(date)} ${time}`;
}

/**
 * @public
 * @description Formats a license timestamp as `MM/DD/YY` for the table's date-only columns.
 * Exported so an inline date edit can re-render its cell exactly as the initial mapping did.
 * @param value - ISO timestamp from the license payload
 * @returns Formatted date, or the em-dash placeholder
 */
export function formatLicenseDate(value: string | null | undefined): string {
    const date = toValidDate(value);
    return date ? formatDateDisplay(date) : EMPTY_CELL;
}

/**
 * @private
 * @description Formats an internet speed reading for the upload/download columns, rounded to two
 * decimals.
 *
 * @remarks Accepts a string as well as a number: the payload types `uploadMbps`/`downloadMbps` as
 * `number`, but the API sends them as decimal strings (`'34.875600'`), which is why the raw
 * interpolation this replaced rendered six decimal places. `Number()` covers both, and a reading
 * that does not parse falls back to the placeholder rather than rendering `NaN MB/s`.
 *
 * @param mbps - Megabits per second from the license's `internetMetric` block
 * @returns Speed with its unit, or the em-dash placeholder
 */
function formatLicenseSpeed(mbps: number | string | null | undefined): string {
    if (mbps == null || mbps === '') return EMPTY_CELL;

    const value = Number(mbps);
    return Number.isFinite(value) ? `${value.toFixed(2)} MB/s` : EMPTY_CELL;
}

/**
 * @description Maps a speed reading onto the label and colours its cell renders with.
 *
 * @remarks The threshold splits the column into a healthy green and a slow red at
 * {@link LOW_SPEED_THRESHOLD_MBPS}; a reading sitting exactly on it counts as healthy. The fill is
 * that same colour at {@link CELL_BG_OPACITY}.
 *
 * @remarks A license with no reading — or one whose reading does not parse — is left uncoloured
 * rather than painted red: nothing was measured, which is not the same as measuring slow.
 * {@link formatLicenseSpeed} already decides that, so its placeholder is what is tested here.
 *
 * @param mbps - Megabits per second from the license's `internetMetric` block
 * @returns The cell-ready reading
 */
function mapLicenseSpeed(mbps: number | string | null | undefined): SingleDealerSpeedCell {
    const label = formatLicenseSpeed(mbps);
    if (label === EMPTY_CELL) return { label, color: null, background: null };

    const color = Number(mbps) < LOW_SPEED_THRESHOLD_MBPS ? LOW_SPEED_COLOR : HEALTHY_SPEED_COLOR;

    return { label, color, background: hexToRgba(color, CELL_BG_OPACITY) };
}

/** Chip colour for a tag the API sends without one — the same slate the table's text uses. */
const DEFAULT_TAG_COLOR = '#4E5D78';

/**
 * Opacity of a tinted cell's fill — tags and speed readings alike — matching the tint the
 * toolbar's filter chips are painted with.
 */
const CELL_BG_OPACITY = 0.12;

/** Speed, in MB/s, below which a reading is painted as slow. */
const LOW_SPEED_THRESHOLD_MBPS = 5;

/** Colour of a speed reading at or above {@link LOW_SPEED_THRESHOLD_MBPS}. */
const HEALTHY_SPEED_COLOR = '#3ADB30';

/** Colour of a speed reading below {@link LOW_SPEED_THRESHOLD_MBPS}. */
const LOW_SPEED_COLOR = '#E73535';

/**
 * @description Maps a license tag onto the label and pair of colours its chip renders with.
 *
 * @remarks The tag's own hex paints the label and, at {@link CELL_BG_OPACITY}, the fill behind it.
 * A tag that arrives with no colour — or one stored in some notation `rgba()` cannot be built
 * from — falls back to {@link DEFAULT_TAG_COLOR} so the chip is never left unpainted.
 *
 * @param tag - A tag from the license's `tags` array
 * @returns The chip-ready tag, or null when it carries no label
 */
function mapDealerLicenseTag(
    tag: ApiDealerLicenseTag | null | undefined,
): SingleDealerLicenseTag | null {
    const label = normalizeString(tag?.tagLabel);
    if (!label) return null;

    const raw = normalizeString(tag?.color);
    const color = isHexColor(raw) ? raw : DEFAULT_TAG_COLOR;

    return { label, color, background: hexToRgba(color, CELL_BG_OPACITY) };
}

/**
 * @public
 * @description Flattens a license from `GET /api/dealers/:id/licenses` into the row shape the
 * single-dealer Licenses table renders. Every cell falls back to the em-dash placeholder so a
 * sparsely-populated license still fills the row.
 *
 * @remarks The two status columns feed the table's dot renderers, which compare against the literal
 * `'ON'`: `licenseKeyStatus` comes from the license's `state`, and `displayStatus` from the device's
 * reported `displayStatus` flag.
 *
 * @remarks `screen` reads the expanded screen block's `screenName`; a license with no screen
 * assigned — or one whose screen carries no name — falls back to the placeholder like every other
 * cell here.
 *
 * @remarks The speed columns carry colours of their own — see {@link SingleDealerSpeedCell} — so
 * a slow license stands out in the column.
 *
 * @remarks `tags` keeps each tag's colour rather than flattening to labels — see
 * {@link SingleDealerLicenseTag} — and drops any tag with no label, which would otherwise render
 * as an empty chip.
 *
 * @remarks Both time columns read the `licenseTimestamp` block: `lastStartup` from `timeIn` (when
 * the player last came online) and `lastUpdate` from `contentsUpdated` (when it last pulled new
 * content). Neither falls back to the block's own `updatedAt`, which tracks the row rather than
 * either event.
 *
 * @param license - A license row from the dealer-licenses endpoint
 * @returns Table-ready license row
 */
export function mapDealerLicenseToRow(license: ApiDealerLicense): SingleDealerLicenseRow {
    const lastUpdateRaw = license.licenseTimestamp?.contentsUpdated;
    const lastStartupRaw = license.licenseTimestamp?.timeIn;
    const anydesk: SingleDealerLicenseRow['anydesk'] = [];
    const anydeskId = normalizeString(license.anyDesk?.id ?? license.deviceInfo?.anydeskId);
    const anydeskPassword = normalizeString(license.anyDesk?.password);
    if (anydeskId) {
        anydesk.push({ label: 'ID', value: anydeskId });
    }
    if (anydeskPassword) {
        anydesk.push({ label: 'PW', value: anydeskPassword });
    }

    return {
        id: license.licenseId,
        screenshot: license.screenshotUrl ?? undefined,
        licenseKey: license.licenseKey,
        licenseKeyStatus: normalizeString(license.state).toLowerCase() === 'online' ? 'ON' : 'OFF',
        tags: (license.tags ?? [])
            .map((tag) => mapDealerLicenseTag(tag))
            .filter((tag): tag is SingleDealerLicenseTag => tag !== null),
        host: license.hostLocation?.hostLocationName || EMPTY_CELL,
        hostLocationId: license.hostLocationId ?? null,
        alias: license.alias || EMPTY_CELL,
        lastUpdate: formatLicenseDateTime(lastUpdateRaw),
        lastStartup: formatLicenseDateTime(lastStartupRaw),
        uploadSpeed: mapLicenseSpeed(license.internetMetric?.uploadMbps),
        downloadSpeed: mapLicenseSpeed(license.internetMetric?.downloadMbps),
        displayStatus: license.deviceStatus?.displayStatus ? 'ON' : 'OFF',
        macAddress: license.deviceInfo?.macAddress || EMPTY_CELL,
        anydesk,
        screen: normalizeString(license.screen?.screenName) || EMPTY_CELL,
        installationDate: formatLicenseDate(license.installDate),
        installationRequestDate: formatLicenseDate(license.installRequestDate),
        installDateRaw: license.installDate ?? null,
        installRequestDateRaw: license.installRequestDate ?? null,
        aliasRaw: license.alias ?? null,
        activate: license.isActivated,
    };
}

/**
 * Filename of the stock grey-silhouette avatar, shared by the bundled `/default_profile.png` asset
 * and the S3 copy (`DEFAULT_USER_AVATAR`) that the create-user flow stores when nobody uploads one.
 */
const DEFAULT_AVATAR_FILENAME: string = '/default_profile.png';

/**
 * @public
 * @description True when an avatar URL points at the stock silhouette rather than a real upload, so
 * callers can treat it as "no picture" and render the design placeholder instead.
 * @param url - Avatar URL taken from the dealer record
 */
export function isDefaultAvatarUrl(url: string | null | undefined): boolean {
    const path = (url ?? '').trim().toLowerCase().split(/[?#]/)[0] ?? '';
    return path.endsWith(DEFAULT_AVATAR_FILENAME);
}

/**
 * @public
 * @description True when `POST /api/users/:id/force-password-change` failed due to rate limiting.
 */
export function isDealerPasswordChangeLimitError(err: unknown): boolean {
    if (!(err instanceof HttpErrorResponse) || err.status !== PASSWORD_CHANGE_LIMIT_HTTP_STATUS) {
        return false;
    }
    const errors = (err.error as { errors?: unknown } | undefined)?.errors;
    if (!Array.isArray(errors)) {
        return false;
    }
    return errors.some(
        (message) =>
            typeof message === 'string' &&
            message.trim().toLowerCase().includes(PASSWORD_CHANGE_LIMIT_ERROR),
    );
}
