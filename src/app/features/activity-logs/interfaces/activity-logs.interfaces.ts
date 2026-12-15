/** Time window offered by the Timeframe dropdown */
export type ActivityTimeframe = 'all' | 'today' | 'last7' | 'last30' | 'last90';

/** Timeframe dropdown option */
export interface ActivityTimeframeOption {
    /** Option label */
    label: string;
    /** Timeframe key */
    value: ActivityTimeframe;
    /** Days back from now, null for no lower bound, 0 for since midnight */
    days: number | null;
}

/** Filter section ids, matching the feed's query param names */
export interface ActivityLogFilterIds {
    /** Module section id */
    readonly module: 'module';
    /** Action section id */
    readonly action: 'action';
}

/** Module and action picked in the Filter by dropdown, empty for all */
export interface ActivityFilterSelection {
    /** Selected module */
    module: string;
    /** Selected action */
    action: string;
}

/** Inclusive time bounds sent to the feed */
export interface ActivityTimeRange {
    /** Lower bound, ISO-8601 */
    from?: string;
    /** Upper bound, ISO-8601 */
    to?: string;
}

/** Expanded-row details of an activity log */
export interface UiActivityLogDetails {
    /** Display log id, e.g. `AL-0178` */
    logId: string;
    /** Module the event was recorded under */
    module: string;
    /** Name of the affected record */
    target: string;
    /** Caller IP address */
    ipAddress: string;
    /** Browser and operating system of the session */
    device: string;
    /** Changed fields as `Field: previous → new` */
    changes: string[];
    /** Changed fields split into label, previous and new value */
    changeFields: ActivityLogChange[];
}

/** One changed field of an activity log */
export interface ActivityLogChange {
    /** Field label */
    label: string;
    /** Value before the change */
    previous: string;
    /** Value after the change */
    next: string;
}

/** One row of the Activity Logs table */
export interface UiActivityLog {
    /** Event id, also the id the table expands rows by */
    id: string;
    /** Affected record */
    activityTarget: string;
    /** Name of who performed the action */
    user: string;
    /** Role of who performed the action, drives the role badge */
    role: string;
    /** Module label */
    module: string;
    /** Action label, drives the action badge */
    action: string;
    /** Date and time as `MM/DD/YY hh:mm AM/PM` */
    dateTime: string;
    /** ISO timestamp the Event section formats with its timezone */
    createdAt: string;
    /** Extra details shown when the row is expanded */
    details: UiActivityLogDetails;
}

/** Label and value pair rendered in an expanded section */
export interface ActivityLogDetailField {
    /** Field label */
    label: string;
    /** Field value */
    value: string;
}
