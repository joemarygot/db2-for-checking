import { FilterNode } from '../interfaces';

export const FILTER_BY_TREE: FilterNode[] = [
    {
        id: 'license-status',
        label: 'License Status',
        children: [
            {
                id: 'assigned',
                label: 'Assigned',
                children: [
                    {
                        id: 'assigned:online',
                        label: 'Online',
                    },
                    {
                        id: 'assigned:offline',
                        label: 'Offline',
                        isRadio: true,
                        children: [
                            {
                                id: 'offline:5_days',
                                label: '5 days',
                            },
                            {
                                id: 'offline:6_30_days',
                                label: '6-30 days',
                            },
                            {
                                id: 'offline:>30days',
                                label: '>30 days',
                            },
                        ],
                    },
                ],
            },
            {
                id: 'unassigned',
                label: 'Unassigned',
            },
            {
                id: 'ready-for-pairing',
                label: 'Ready for Pairing',
            },
            {
                id: 'pending-install',
                label: 'Pending Install',
            },
            {
                id: 'disabled',
                label: 'Disabled',
            },
            {
                id: 'inactive',
                label: 'Inactive',
            },
            {
                id: 'recent-installs',
                label: 'Recent Installs',
            },
        ],
    },
    {
        id: 'order-by-license-status',
        label: 'Order by License Status',
        isRadio: true,
        children: [
            {
                id: 'order-online',
                label: 'Online',
                isRadio: true,
            },
            {
                id: 'order-offline',
                label: 'Offline',
                isRadio: true,
            },
            {
                id: 'order-display-on',
                label: 'Display On',
                isRadio: true,
            },
            {
                id: 'order-display-off',
                label: 'Display Off',
                isRadio: true,
            },
        ],
    },
];

/**
 * Filter tree for the "Filter by" dropdown on the single-license content list.
 */
export const SINGLE_LICENSE_FILTER_BY: FilterNode[] = [
    {
        id: 'content-schedule-status',
        label: 'Content Schedule Status',
        children: [
            {
                id: 'schedule-all',
                label: 'All',
            },
            {
                id: 'schedule-active',
                label: 'Active',
            },
            {
                id: 'schedule-future',
                label: 'Future',
            },
            {
                id: 'schedule-inactive',
                label: 'Inactive',
            },
        ],
    },
    {
        id: 'owner-type',
        label: 'Owner Type',
        children: [
            {
                id: 'owner-host',
                label: 'Host',
            },
            {
                id: 'owner-advertiser',
                label: 'Advertiser',
            },
            {
                id: 'owner-other',
                label: 'Other',
            },
        ],
    },
    {
        id: 'content-type',
        label: 'Content Type',
        children: [
            {
                id: 'content-image',
                label: 'Image',
            },
            {
                id: 'content-video',
                label: 'Video',
            },
            {
                id: 'content-widget',
                label: 'Widget',
            },
        ],
    },
];
