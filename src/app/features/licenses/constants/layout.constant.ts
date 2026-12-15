/** Tabs configuration for the single license page */
export const SINGLE_LICENSE_VIEW_TABS = [
    { label: 'Details' },
    { label: 'Content' },
    { label: 'Activity Logs' },
    { label: 'Settings' },
    { label: 'Installation' },
];
/**
 * `tab` query value of each single license tab, by its index. Details is the default tab, so it
 * has none and leaves the param out of the URL.
 */
export const SINGLE_LICENSE_TAB_QUERY_VALUES: readonly string[] = [
    '',
    'content',
    'activity-logs',
    'settings',
    'installation',
];

/** Tab indexes that stay open while the license has no linked device: Details and Installation. */
export const SINGLE_LICENSE_UNPAIRED_TABS: readonly number[] = [0, 4];

/** Indexes of the single license tabs that dealer users do not see: Activity Logs and Installation. */
export const SINGLE_LICENSE_DEALER_HIDDEN_TABS: readonly number[] = [2, 4];
export const LICENSE_TOOLBAR = {};
