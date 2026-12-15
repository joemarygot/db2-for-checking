/** Core Imports */
import { ActivityLogEntityType } from '@core';

/** Column headers of the single host Activity tab table, after the `#` column */
export const HOST_ACTIVITY_HEADERS: string[] = [
    'Activity Target',
    'User',
    'Role',
    'Module',
    'Action',
    'Date & Time',
];

/** Rows requested per page */
export const HOST_ACTIVITY_PAGE_SIZE: number = 10;

/** Placeholder rows shown while a page loads */
export const HOST_ACTIVITY_SKELETON_ROWS: number[] = Array.from(
    { length: HOST_ACTIVITY_PAGE_SIZE },
    (_, index) => index,
);

/** Entity slug of a host in the activity-logs entity feed */
export const HOST_ACTIVITY_ENTITY_TYPE: ActivityLogEntityType = 'host_location';

/** Role tag BEM modifier per user role */
export const HOST_ACTIVITY_ROLE_MODIFIERS: Record<string, string> = {
    'Super Admin': 'super-admin',
    'Dealer Admin': 'dealer-admin',
    Dealer: 'dealer',
};

/** Action tag BEM modifier per action */
export const HOST_ACTIVITY_ACTION_MODIFIERS: Record<string, string> = {
    Added: 'created',
    Assigned: 'assigned',
    Created: 'created',
    Updated: 'updated',
    Deleted: 'unassigned',
    Unassigned: 'unassigned',
};

/** Placeholder text when an activity recorded no field changes */
export const HOST_ACTIVITY_NO_CHANGES: string = 'No field changes recorded';

/** Filter by groups of the host Activity tab, each reading one field of an activity row. */
export const HOST_ACTIVITY_FILTER_GROUPS: {
    id: string;
    label: string;
    field: 'role' | 'module' | 'action';
}[] = [
    { id: 'role', label: 'Role', field: 'role' },
    { id: 'module', label: 'Module', field: 'module' },
    { id: 'action', label: 'Action', field: 'action' },
];
