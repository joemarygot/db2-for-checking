import { TableColumn } from '@shared';

import {
    UiDealerActivity,
    UiDealerActivityDetails,
} from '../components/dealer-activity-tab/dealer-activity-tab.interfaces';

/**
 * Column definitions of the single dealer Activity tab table. The `#` column is the table's own
 * index column.
 *
 * @remarks None are sortable: UAC 5 fixes the order to most recent first. `role` and `action`
 * render through cell templates; the row chevron is the table's own `rowChevron` column.
 */
export const DEALER_ACTIVITY_TABLE_COLUMNS: TableColumn[] = [
    { field: 'activityTarget', header: 'Activity Target', width: '280px' },
    { field: 'user', header: 'User', width: '200px' },
    { field: 'role', header: 'Role', width: '160px' },
    { field: 'module', header: 'Module', width: '140px' },
    { field: 'action', header: 'Action', width: '160px' },
    { field: 'dateTime', header: 'Date & Time', width: '180px' },
];

/** Rows shown per page before Show More. */
export const DEALER_ACTIVITY_PAGE_SIZE: number = 10;

/** Role badge BEM modifier per user role. */
export const DEALER_ACTIVITY_ROLE_MODIFIERS: Record<string, string> = {
    'Super Admin': 'super-admin',
    'Dealer Admin': 'dealer-admin',
    Dealer: 'dealer',
};

/** Action badge BEM modifier per action. */
export const DEALER_ACTIVITY_ACTION_MODIFIERS: Record<string, string> = {
    Assigned: 'assigned',
    Created: 'created',
    Updated: 'updated',
    Unassigned: 'unassigned',
};

/** Shown in the Changes section when an activity recorded no field changes. */
export const DEALER_ACTIVITY_NO_CHANGES: string = 'No field changes recorded';

/** Placeholder expanded details shared by the mock rows. */
const MOCK_DETAILS: UiDealerActivityDetails = {
    logId: '#AL-1248',
    module: 'Licenses',
    target: 'LIC-50488',
    ipAddress: '192.168.3.243',
    device: 'Google Chrome · Windows',
    changes: [],
};

const MOCK_ACTIVITIES: Omit<UiDealerActivity, 'id'>[] = [
    {
        activityTarget: 'Assigned a license',
        user: 'Joe Admin',
        role: 'Super Admin',
        module: 'Host',
        action: 'Assigned',
        createdAt: '2026-10-01T16:41:00-05:00',
        details: MOCK_DETAILS,
    },
    {
        activityTarget: 'Created a screen',
        user: 'Joe Admin',
        role: 'Super Admin',
        module: 'Screen',
        action: 'Created',
        createdAt: '2026-10-01T15:14:00-05:00',
        details: { ...MOCK_DETAILS, module: 'Screens', target: 'SCR-10231' },
    },
    {
        activityTarget: 'Modified the host',
        user: 'Noob Inc.',
        role: 'Dealer',
        module: 'Host',
        action: 'Updated',
        createdAt: '2026-10-01T13:58:00-05:00',
        details: {
            ...MOCK_DETAILS,
            module: 'Hosts',
            target: 'HST-20417',
            changes: ['Host Name: Burger Place → Burger Place #2', 'City: Austin → Dallas'],
        },
    },
    {
        activityTarget: 'Unassigned a license',
        user: 'Noob Inc.',
        role: 'Dealer',
        module: 'Host',
        action: 'Unassigned',
        createdAt: '2026-05-05T15:37:00-05:00',
        details: MOCK_DETAILS,
    },
    {
        activityTarget: 'Assigned a license',
        user: 'Togy Dealer Admin',
        role: 'Dealer Admin',
        module: 'Host',
        action: 'Assigned',
        createdAt: '2026-05-05T15:36:00-05:00',
        details: MOCK_DETAILS,
    },
    {
        activityTarget: 'Created a screen',
        user: 'Joe Admin',
        role: 'Super Admin',
        module: 'Screen',
        action: 'Created',
        createdAt: '2026-05-05T15:35:00-05:00',
        details: { ...MOCK_DETAILS, module: 'Screens', target: 'SCR-10230' },
    },
    {
        activityTarget: 'Modified the host',
        user: 'Noob Inc.',
        role: 'Dealer',
        module: 'Host',
        action: 'Updated',
        createdAt: '2026-05-05T15:34:00-05:00',
        details: { ...MOCK_DETAILS, module: 'Hosts', target: 'HST-20416' },
    },
    {
        activityTarget: 'Assigned a license',
        user: 'Joe Admin',
        role: 'Super Admin',
        module: 'Host',
        action: 'Assigned',
        createdAt: '2026-05-05T15:33:00-05:00',
        details: MOCK_DETAILS,
    },
    {
        activityTarget: 'Unassigned a license',
        user: 'Joe Admin',
        role: 'Super Admin',
        module: 'Host',
        action: 'Unassigned',
        createdAt: '2026-05-05T15:32:00-05:00',
        details: MOCK_DETAILS,
    },
    {
        activityTarget: 'Created a screen',
        user: 'Joe Admin',
        role: 'Super Admin',
        module: 'Host',
        action: 'Created',
        createdAt: '2026-05-05T15:31:00-05:00',
        details: { ...MOCK_DETAILS, module: 'Screens', target: 'SCR-10229' },
    },
    {
        activityTarget: 'Assigned a license',
        user: 'Togy Dealer Admin',
        role: 'Dealer Admin',
        module: 'Host',
        action: 'Assigned',
        createdAt: '2026-05-04T11:20:00-05:00',
        details: MOCK_DETAILS,
    },
    {
        activityTarget: 'Modified the host',
        user: 'Noob Inc.',
        role: 'Dealer',
        module: 'Host',
        action: 'Updated',
        createdAt: '2026-05-04T10:02:00-05:00',
        details: { ...MOCK_DETAILS, module: 'Hosts', target: 'HST-20415' },
    },
];

/** Placeholder rows with their ids, newest first, until the dealer activity API is wired. */
export const DEALER_ACTIVITY_DATA: UiDealerActivity[] = MOCK_ACTIVITIES.map((activity, index) => ({
    id: `activity-log-${index + 1}`,
    ...activity,
}));
