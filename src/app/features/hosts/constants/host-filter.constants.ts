/** Local Imports */
import { HostFilterParams } from '@core/services/hosts/hosts.interfaces';
import { FilterNode } from '@features/licenses/interfaces/filter-node.interface';

/** Filter-tree id of the license-count group. */
export const HOST_FILTER_LICENSE_GROUP_ID: string = 'host-license-range';

/** Filter-tree id of the entity-age group. */
export const HOST_FILTER_AGE_GROUP_ID: string = 'host-age-range';

/** Filter-tree id of the dealer group. */
export const HOST_FILTER_DEALER_GROUP_ID: string = 'host-dealer';

/** Prefix that turns a dealer's owner id into its filter-tree leaf id. */
export const HOST_FILTER_DEALER_ID_PREFIX: string = 'host-dealer-';

/**
 * Static part of the hosts filter tree: the license-count and entity-age presets, each a
 * single-select group. The dealer group is appended once dealers have loaded.
 */
export const HOST_FILTER_TREE: FilterNode[] = [
    {
        id: HOST_FILTER_LICENSE_GROUP_ID,
        label: 'Licenses',
        isRadio: true,
        children: [
            { id: 'host-license-0-5', label: '0 - 5 Licenses', filterValue: 'licenses_0_5' },
            { id: 'host-license-6-10', label: '6 - 10 Licenses', filterValue: 'licenses_6_10' },
            {
                id: 'host-license-11-plus',
                label: '11 and Above Licenses',
                filterValue: 'licenses_11_plus',
            },
        ],
    },
    {
        id: HOST_FILTER_AGE_GROUP_ID,
        label: 'Hosts',
        isRadio: true,
        children: [
            { id: 'host-age-0-3', label: '0 - 3 months', filterValue: 'months_0_3' },
            { id: 'host-age-4-9', label: '4 - 9 months', filterValue: 'months_4_9' },
            { id: 'host-age-10-plus', label: 'Above 10 months', filterValue: 'months_10_plus' },
        ],
    },
];

/** Filter state with nothing selected. */
export const EMPTY_HOST_FILTERS: HostFilterParams = {
    totalLicenses: null,
    monthAsHost: null,
    dealerIds: [],
};

/** Dealers the filter lists per search, the rest are reached by searching. */
export const HOST_FILTER_DEALER_PAGE_SIZE: number = 100;

/** Dealer fields a dealer search matches against. */
export const HOST_FILTER_DEALER_SEARCH_FIELDS: readonly string[] = [
    'clientInformation.alias',
    'clientInformation.businessName',
];
