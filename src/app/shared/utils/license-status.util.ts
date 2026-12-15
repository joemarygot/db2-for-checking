import {
    LicenseStatusFilter,
    LicenseStatusOrderBy,
} from '@core/services/licenses/licenses.interfaces';

/**
 * Maps the "License Status" leaf ids to the values the API's `licenseStatus` query param accepts.
 *
 * @remarks
 * Keyed by the ids declared on the `license-status` group in `FILTER_BY_TREE`
 * (`@features/licenses/constants/filter-by.constants`), which is the tree every consumer of
 * `app-license-filter` renders. Declared in the enum's own order so a given selection always
 * serializes identically, which keeps the request's cache key stable.
 */
export const LICENSE_STATUS_FILTER_MAP: Record<string, LicenseStatusFilter> = {
    assigned: 'assigned',
    'assigned:online': 'online',
    'assigned:offline': 'offline',
    'offline:5_days': 'offline_5_days',
    'offline:6_30_days': 'offline_6_30_days',
    'offline:>30days': 'offline_over_30_days',
    unassigned: 'unassigned',
    'ready-for-pairing': 'ready_for_pairing',
    'pending-install': 'pending_install',
    disabled: 'disabled',
    inactive: 'inactive',
    'recent-installs': 'recent_installs',
};

/**
 * Maps the "Order by License Status" leaf ids to the values the API's `orderByLicenseStatus` query
 * param accepts.
 *
 * @remarks
 * Keyed by the leaf ids on `FILTER_BY_TREE`'s `order-by-license-status` group.
 */
export const LICENSE_STATUS_ORDER_BY_MAP: Record<string, LicenseStatusOrderBy> = {
    'order-online': 'online',
    'order-offline': 'offline',
    'order-display-on': 'display_on',
    'order-display-off': 'display_off',
};

/**
 * Resolves the license filter tree's checked-id map into the `licenseStatus` query param.
 *
 * @remarks
 * The group is multi-select and the param is OR'd server-side, so every ticked id contributes its
 * own value — including a parent ticked alongside one of its own children, which widens the result
 * rather than narrowing it. Returns `undefined` when nothing in the group is ticked so the caller
 * can drop the param rather than send an empty array.
 *
 * @param checkedMap - Checked-id map as emitted by `LicenseFilterComponent.selectionChange`.
 * @returns The ticked statuses in enum order, or undefined when the group has no selection.
 */
export function resolveLicenseStatusFilters(
    checkedMap: Record<string, boolean>,
): LicenseStatusFilter[] | undefined {
    const statuses = Object.entries(LICENSE_STATUS_FILTER_MAP)
        .filter(([id]) => checkedMap[id])
        .map(([, status]) => status);

    return statuses.length > 0 ? statuses : undefined;
}

/**
 * Resolves the license filter tree's checked-id map into the `orderByLicenseStatus` query param.
 *
 * @remarks
 * The group is single-select, so at most one of its leaves is ever ticked; the first match wins if
 * a stale map somehow carries more than one. Returns `undefined` when nothing in the group is
 * ticked so the caller can drop the param rather than send an empty value.
 *
 * @param checkedMap - Checked-id map as emitted by `LicenseFilterComponent.selectionChange`.
 * @returns The matching order value, or undefined when the group has no selection.
 */
export function resolveLicenseStatusOrder(
    checkedMap: Record<string, boolean>,
): LicenseStatusOrderBy | undefined {
    for (const [id, value] of Object.entries(LICENSE_STATUS_ORDER_BY_MAP)) {
        if (checkedMap[id]) return value;
    }
    return undefined;
}
