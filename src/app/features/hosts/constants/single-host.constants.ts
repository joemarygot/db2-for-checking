/** Third Party Imports */
import { ErrorStateConfig, TabHeader } from '@ntv360/component-pantry';

/** Local Imports */
import { HostStatsBucket } from '@core/services/hosts/hosts.interfaces';
import { SVG_ICONS } from '@shared/constants';
import { TableTag } from '@shared/interfaces';
import {
    SingleHostDeviceAction,
    SingleHostDeviceActionCopy,
    SingleHostErrorVariant,
    SingleHostLicensePagination,
    SingleHostQuickActionOption,
    SingleHostStatusFilterOption,
} from '../interface';

/**
 * Constants used by the single-host page (mock / UI fixtures).
 *
 * These values are used in development and storybook to render the host
 * details view. They are intentionally simple fixtures and not authoritative
 * production data.
 */

/**
 * @typedef {Object} DealerInfoItem
 * @property {string} label - Field label to display in the UI.
 * @property {string} value - Corresponding field value.
 */

/**
 * @typedef {Object} HostField
 * @property {string} label - Display label for the field.
 * @property {string} value - Display value for the field.
 */

/**
 * @typedef {Object} HostData
 * @property {HostField} id - ID field object containing label and value.
 * @property {HostField} name - Name field object containing label and value.
 * @property {string} image - URL to the host image.
 * @property {DealerInfoItem[]} dealerInfo - Array of dealer/metadata fields.
 */

/**
 * Mock host details used by the single-host view.
 * @type {HostData}
 */
export const HOST_DATA = {
    id: { label: 'ID', value: '1' },
    name: { label: 'Name', value: 'Zone 1 - Peppa Flame Restaurant and Lounge' },
    image: 'https://picsum.photos/200/300',
    dealerInfo: [
        { label: 'Assigned Dealer', value: 'Noob Inc.' },
        { label: 'Created by', value: 'Noob Inc.' },
        { label: 'Notes', value: 'N/A' },
        { label: 'Category', value: 'Music Store' },
        { label: 'Address', value: '900 S Wabash Ave, Chicago, IL 60605' },
    ],
};

/** License tab search fields; partial `licenseKey` matches wait on backend support. */
export const SINGLE_HOST_LICENSE_SEARCH_FIELDS = ['licenseKey', 'alias'] as const;

/** Extra wait before a License tab search is sent; 0 because the table toolbar already debounces it. */
export const SINGLE_HOST_LICENSE_SEARCH_DEBOUNCE_MS: number = 0;

/** All-zero weekly bucket, shown on the trend cards until the host stats load. */
export const EMPTY_STATS_BUCKET: HostStatsBucket = {
    thisWeek: 0,
    lastWeek: 0,
    twoWeeksAgo: 0,
    overall: 0,
};

/** Tag chip colors, applied by position since API tags carry no color. */
export const HOST_TAG_COLORS: string[] = ['#E83E3E', '#095AF3', '#26A69A', '#3ADB30', '#FFA500'];

/** Gear menu actions; `modifier` tints each option's sprite `icon`. */
export const QUICK_ACTION_OPTIONS: readonly SingleHostQuickActionOption[] = [
    {
        label: 'Reload',
        value: 'reload',
        icon: SVG_ICONS['quickReload'],
        modifier: 'reload',
        requiresLicenses: false,
    },
    {
        label: 'Unassign License',
        value: 'unassign-license',
        icon: SVG_ICONS['quickUnassign'],
        modifier: 'unassign',
        requiresLicenses: true,
    },
    {
        label: 'Content Update',
        value: 'content-update',
        icon: SVG_ICONS['quickContentUpdate'],
        modifier: 'content-update',
        requiresLicenses: true,
    },
    {
        label: 'Screenshot',
        value: 'screenshot',
        icon: SVG_ICONS['quickScreenshot'],
        modifier: 'screenshot',
        requiresLicenses: true,
    },
    {
        label: 'Reboot Pi',
        value: 'reboot',
        icon: SVG_ICONS['quickPower'],
        modifier: 'reboot-pi',
        requiresLicenses: true,
    },
];

/** Tooltip on the gear menu actions that need licenses, while the host has none. */
export const SINGLE_HOST_NO_LICENSES_TOOLTIP: string = 'No licenses assigned to this host yet.';

/** Confirmation copy for each device action in the gear menu. */
export const SINGLE_HOST_DEVICE_ACTION_COPY: Record<
    SingleHostDeviceAction,
    SingleHostDeviceActionCopy
> = {
    'content-update': {
        title: 'Push Update?',
        message:
            'You are about to push the latest content to {count}. Are you sure you want to continue?',
        confirmText: 'Continue',
        emptyTitle: 'Content Update Not Sent',
        emptyMessage: 'This host has no licenses to push content to.',
        failedTitle: 'Content Update Failed',
        failedMessage: 'Failed to push the content update. Please try again.',
    },
    reboot: {
        title: 'Reboot Pi?',
        message:
            'You are about to reboot the Pi linked to {count}. Are you sure you want to continue?',
        confirmText: 'Reboot',
        emptyTitle: 'Reboot Not Sent',
        emptyMessage: 'This host has no licenses to reboot.',
        failedTitle: 'Reboot Failed',
        failedMessage: 'Failed to send the reboot. Please try again.',
    },
};

/** License tab paging on load: the first page of 10, with no total until the first response. */
export const SINGLE_HOST_LICENSE_PAGINATION: SingleHostLicensePagination = {
    page: 1,
    limit: 10,
    totalCount: 0,
};

/** Licenses fetched per page when collecting every license on the host. */
export const SINGLE_HOST_LICENSE_BATCH_SIZE: number = 100;

/** Page the error states' Go Back button returns to. */
export const SINGLE_HOST_BACK_PATH: string = '/hosts';

/** Page the 404 error state's Go Home button opens. */
export const SINGLE_HOST_HOME_PATH: string = '/dashboard';

/** Copy for each fullscreen error state, passed through `[config]` so the titles are not overridden by the library defaults. */
export const SINGLE_HOST_ERROR_STATES: Record<SingleHostErrorVariant, ErrorStateConfig> = {
    '404': {
        type: '404',
        title: 'Host Not Found',
        message: 'This host is no longer available. It may have been deleted.',
    },
    '403': {
        type: '403',
        title: 'Access Denied',
        message: "You don't have permission to view this host.",
    },
    '500': {
        type: '500',
        title: 'Something Went Wrong',
        message: "We couldn't load this host. Please try again.",
    },
};

/** Legend shown beside the License Data table title. */
export const SINGLE_HOST_LICENSE_STATUS_TAGS: TableTag[] = [
    { label: 'Online', color: '#3ADB30' },
    { label: 'Disabled', color: '#94A3B8' },
];

/** Colour of the License Data row rail for each `licenseKeyStatus` value. */
export const SINGLE_HOST_LICENSE_ACCENT_COLORS: Record<string, string> = {
    Active: '#3ADB30',
    Pending: '#94A3B8',
    Inactive: '#94A3B8',
    Unassigned: '#94A3B8',
};

/** Id of the Status group in the License tab's Filter by dropdown. */
export const SINGLE_HOST_STATUS_FILTER_GROUP_ID: string = 'license-status';

/** Id of the Type group in the License tab's Filter by dropdown. */
export const SINGLE_HOST_TYPE_FILTER_GROUP_ID: string = 'license-type';

/** Prefix of a Type option's id, followed by its screen type id. */
export const SINGLE_HOST_TYPE_FILTER_ID_PREFIX: string = 'type:';

/** Status options of the License tab's Filter by dropdown and the `licenseStatus` value each sends. */
export const SINGLE_HOST_STATUS_FILTER_OPTIONS: readonly SingleHostStatusFilterOption[] = [
    { id: 'status:online', label: 'Online', value: 'online' },
    { id: 'status:offline', label: 'Offline', value: 'offline' },
    { id: 'status:pending', label: 'Pending Install', value: 'pending' },
    { id: 'status:unassigned', label: 'Ready for Pairing', value: 'unassigned' },
    { id: 'status:inactive', label: 'Disabled', value: 'inactive' },
];

/** Hint beside the License tab's Filter by button. */
export const SINGLE_HOST_UNASSIGN_HINT: string = 'Select licenses to unassign';

export const SINGLE_HOST_TABS: TabHeader[] = [
    { label: 'License' },
    { label: 'Content' },
    { label: 'Advertisers' },
    { label: 'Activity' },
];
