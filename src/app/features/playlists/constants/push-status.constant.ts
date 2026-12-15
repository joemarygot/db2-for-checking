/** Core Imports */
import { ApiPlaylistPushLicenseStatus } from '@core';

/** Local Imports */
import { PushStatusFilter } from '../interfaces/push-status.interface';

/** Milliseconds between Push Status refreshes while a license is still pending or updating. */
export const PUSH_STATUS_POLL_MS: number = 3000;

/** Most milliseconds Push Status stays open on its own after a push before it closes. */
export const PUSH_STATUS_AUTO_CLOSE_MS: number = 30000;

/** Label of each license status, as the status badge reads it. */
export const PUSH_STATUS_LABELS: Record<ApiPlaylistPushLicenseStatus, string> = {
    pending: 'Pending',
    updating: 'Updating',
    done: 'Done',
    offline: 'Offline',
    failed: 'Failed',
};

/** Filter chips of Push Status, in the order the design draws them. */
export const PUSH_STATUS_FILTERS: { key: PushStatusFilter; label: string }[] = [
    { key: 'all', label: 'All' },
    { key: 'pending', label: 'Pending' },
    { key: 'updating', label: 'Updating' },
    { key: 'done', label: 'Done' },
    { key: 'offline', label: 'Offline' },
    { key: 'failed', label: 'Failed' },
];

/** Statuses the header summary names after "n of N done", in the order the design draws them. */
export const PUSH_STATUS_SUMMARY_ORDER: ApiPlaylistPushLicenseStatus[] = [
    'offline',
    'failed',
    'updating',
    'pending',
];

/** Message of an empty Push Status filter. */
export const PUSH_STATUS_EMPTY_MESSAGE: string = 'No licenses match this filter.';

/** Message of Push Status before the playlist was ever pushed. */
export const PUSH_STATUS_NEVER_PUSHED_MESSAGE: string = 'This playlist has not been pushed yet.';
