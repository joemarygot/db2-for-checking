import type { FilterOption } from '@shared/components/filter-dropdown/filter-dropdown.component';

/**
 * Dropdown config for status filter.
 */
export const DEALER_STATUS_FILTER_CONFIG = {
    options: [
        { label: 'Online', value: 'online' },
        { label: 'Offline', value: 'offline' },
    ],
    placeholder: 'Status',
    fullWidth: false,
};

/**
 * Table column each filter group narrows, keyed by the filter option's `id`.
 *
 * Simpler terms: This is used by the table component (ntv-table wrapper component)
 * to know which columns are being filtered. So when users hide a column, and
 * then filter on that column, the table can flag that filter as applied to a
 * hidden column. The values here are equivalent to the `field` in the `dealerTableColumns`
 *
 * @remarks
 * Filter ids are query-param keys, not column fields, so the table cannot work out on its
 * own which column a given filter affects — it needs this to warn when a filter is applied
 * to a column the user has hidden. `riskStatus` is deliberately absent: it drives the row's
 * colour rail rather than a column, so it can never be hidden.
 */
export const DEALER_FILTER_COLUMN_FIELDS: Record<string, string> = {
    totalLicenses: 'licenses.total',
    totalHosts: 'hosts.total',
    monthAsDealer: 'age',
    unassigned: 'licenses.unassigned',
};

/**
 * Filter options shown in the "Filter by" dropdown.
 */
export const DEALER_FILTER_OPTIONS: FilterOption[] = [
    {
        label: 'Total Count',
        expanded: false,
        children: [
            {
                label: 'Licenses',
                expanded: false,
                isRadio: true,
                children: [
                    {
                        label: '0-5 licenses',
                        checked: false,
                        value: 'licenses_0_5',
                        id: 'totalLicenses',
                    },
                    {
                        label: '6-10 licenses',
                        checked: false,
                        value: 'licenses_6_10',
                        id: 'totalLicenses',
                    },
                    {
                        label: '11 and above licenses',
                        checked: false,
                        value: 'licenses_11_plus',
                        id: 'totalLicenses',
                    },
                ],
            },
            {
                label: 'Hosts',
                expanded: false,
                isRadio: true,
                children: [
                    {
                        label: '0-5 hosts',
                        checked: false,
                        value: 'hosts_0_5',
                        id: 'totalHosts',
                    },
                    {
                        label: '6-10 hosts',
                        checked: false,
                        value: 'hosts_6_10',
                        id: 'totalHosts',
                    },
                    {
                        label: '11 and above hosts',
                        checked: false,
                        value: 'hosts_11_plus',
                        id: 'totalHosts',
                    },
                ],
            },
        ],
    },
    {
        label: 'Age',
        expanded: false,
        isRadio: true,
        children: [
            { label: '0-3 months', checked: false, value: 'months_0_3', id: 'monthAsDealer' },
            { label: '4-9 months', checked: false, value: 'months_4_9', id: 'monthAsDealer' },
            {
                label: 'Above 10 months',
                checked: false,
                value: 'months_10_plus',
                id: 'monthAsDealer',
            },
        ],
    },
    {
        label: 'Unassigned',
        expanded: false,
        isRadio: true,
        children: [
            {
                label: 'Less than 20%',
                checked: false,
                value: 'lt_20_percent',
                id: 'unassigned',
            },
            {
                label: 'Greater than 10%',
                checked: false,
                value: 'gt_10_percent',
                id: 'unassigned',
            },
            {
                label: 'Greater than 20%',
                checked: false,
                value: 'gt_20_percent',
                id: 'unassigned',
            },
        ],
    },
    {
        label: 'Status',
        expanded: false,
        isRadio: true,
        children: [
            { label: 'On Track', checked: false, value: 'onTrack', id: 'riskStatus' },
            { label: 'At Risk', checked: false, value: 'atRisk', id: 'riskStatus' },
            { label: 'High Risk', checked: false, value: 'highRisk', id: 'riskStatus' },
        ],
    },
];

/**
 * Default page size for dealers list.
 */
export const DEALER_PAGE_SIZE = 15;
