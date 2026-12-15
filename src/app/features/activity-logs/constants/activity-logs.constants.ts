/** Core Imports */
import { ApiActivityKpi } from '@core';

/** Shared Imports */
import { STAT_FLAT_TREND_CLASS } from '@shared/constants';
import { TableColumn } from '@shared/interfaces';

/** Local Imports */
import {
    ActivityLogFilterIds,
    ActivityTimeframeOption,
} from '../interfaces/activity-logs.interfaces';

/** Column definitions of the Activity Logs table; the `#` column and chevron belong to the table */
export const ACTIVITY_LOGS_COLUMNS: TableColumn[] = [
    { field: 'activityTarget', header: 'Activity Target', width: '680px', noCapitalize: true },
    { field: 'user', header: 'User', width: '200px', noCapitalize: true },
    { field: 'role', header: 'Role', width: '200px', noCapitalize: true },
    { field: 'module', header: 'Module', width: '200px', noCapitalize: true },
    { field: 'action', header: 'Action', width: '200px', noCapitalize: true },
    { field: 'dateTime', header: 'Date & Time', width: '200px', noCapitalize: true },
];

/** Rows requested per page */
export const ACTIVITY_LOGS_PAGE_SIZE: number = 50;

/** Title of the activity table, also shown above its loading skeleton */
export const ACTIVITY_LOGS_TABLE_TITLE: string = 'Activity Log Data';

/** Search placeholder */
export const ACTIVITY_LOGS_SEARCH_PLACEHOLDER: string =
    'Search User, Description, Target, IP Address or Log ID';

/** Filename the export falls back to when the response names none */
export const ACTIVITY_LOGS_EXPORT_FILE_NAME: string = 'Activity_Logs.xlsx';

/** Shown in the Changes section when no field changes were recorded */
export const ACTIVITY_LOGS_NO_CHANGES: string = 'No field changes recorded';

/** Placeholder for a missing value */
export const ACTIVITY_LOGS_EMPTY_VALUE: string = '—';

/** Changed fields whose values are user ids shown as full names */
export const ACTIVITY_LOGS_USER_ID_FIELDS: string[] = ['created_by', 'updated_by'];

/** Display labels for raw changed field keys */
export const ACTIVITY_LOGS_CHANGE_FIELD_LABELS: Record<string, string> = {
    created_by: 'Created By',
    updated_by: 'Updated By',
    host_location_name: 'Host Business Name',
    category: 'Category',
    contact_person: 'Contact Person',
    contact_number: 'Contact Number',
    email_address: 'Email Address',
    address_line1: 'Address',
    address_line2: 'Address Line 2',
    city: 'City',
    state: 'State',
    region: 'Region',
    zip: 'Zip Code',
    country: 'Country',
    latitude: 'Latitude',
    longitude: 'Longitude',
    timezone_id: 'Timezone',
    status_id: 'Status',
    owner_id: 'Dealer',
    business_hours: 'Hours',
    logo: 'Logo',
    notes: 'Notes',
};

/** Filter section ids, matching the feed's query param names */
export const ACTIVITY_LOGS_FILTER_IDS: ActivityLogFilterIds = {
    module: 'module',
    action: 'action',
} as const;

/** Module filter values the meta endpoint does not list yet */
export const ACTIVITY_LOGS_EXTRA_MODULES: string[] = [
    'Channel Library',
    'Device Control',
    'Folders',
];

/** Value of the "All" radio option in a filter section */
export const ACTIVITY_LOGS_FILTER_ALL: string = 'all';

/** Timeframe dropdown options */
export const ACTIVITY_LOGS_TIMEFRAMES: ActivityTimeframeOption[] = [
    { label: 'All Timeframe', value: 'all', days: null },
    { label: 'Today', value: 'today', days: 0 },
    { label: 'Last 7 Days', value: 'last7', days: 7 },
    { label: 'Last 30 Days', value: 'last30', days: 30 },
    { label: 'Last 90 Days', value: 'last90', days: 90 },
];

/** Role badge BEM modifier per role */
export const ACTIVITY_LOGS_ROLE_MODIFIERS: Record<string, string> = {
    'Super Admin': 'super-admin',
    'Dealer Admin': 'dealer-admin',
    Dealer: 'dealer',
};

/** Past-tense badge label per API action; actions already in past tense are left out */
export const ACTIVITY_LOGS_ACTION_LABELS: Record<string, string> = {
    Add: 'Added',
    Assign: 'Assigned',
    Create: 'Created',
    Delete: 'Deleted',
    Generate: 'Generated',
    Unassign: 'Unassigned',
    Update: 'Updated',
};

/** Noun per target entity slug, used in the Activity Target sentence */
export const ACTIVITY_LOGS_TARGET_LABELS: Record<string, string> = {
    contents: 'file',
    host_location: 'host',
    licenses: 'license',
    playlists: 'playlist',
    screen: 'screen',
    user: 'user',
};

/** Action badge BEM modifier per badge label */
export const ACTIVITY_LOGS_ACTION_MODIFIERS: Record<string, string> = {
    Added: 'success',
    Created: 'success',
    Generated: 'success',
    Imported: 'success',
    Updated: 'information',
    Exported: 'information',
    Assigned: 'warning',
    Impersonated: 'warning',
    Linked: 'warning',
    Deleted: 'danger',
    Removed: 'danger',
    Unassigned: 'danger',
    Unlinked: 'danger',
    Uploaded: 'alert',
    'Logged In': 'alert',
    'Logged Out': 'alert',
    Fetched: 'alert',
    Ran: 'alert',
    Rebooted: 'alert',
    Screenshot: 'alert',
    Synced: 'alert',
};

/** KPI badge classes when nothing changed */
export const ACTIVITY_LOGS_TREND_FLAT_CLASS: string = STAT_FLAT_TREND_CLASS;

/** Zeroed KPI totals shown while loading or when the request fails */
export const EMPTY_ACTIVITY_KPI: ApiActivityKpi = {
    timezone: '',
    today: { count: 0, previous: 0, changePct: 0 },
    week: { count: 0, previous: 0, changePct: 0 },
    activeUsersToday: { count: 0, previous: 0, changePct: 0 },
};
