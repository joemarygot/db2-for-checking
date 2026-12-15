/** A single row in the single dealer Activity tab table. */
export interface UiDealerActivity {
    /** Activity log id, also the id the table expands rows by */
    id: string;
    /** What the activity acted on, e.g. "Assigned a license" */
    activityTarget: string;
    /** Full name of the user who performed the activity */
    user: string;
    /** Role of the user, drives the role badge colour */
    role: string;
    /** Module the activity belongs to, e.g. "Host" or "Screen" */
    module: string;
    /** Action performed, drives the action badge colour */
    action: string;
    /** ISO timestamp of the activity, shown as `MM/DD/YY hh:mm AM/PM` */
    createdAt: string;
    /** Extra details shown when the row is expanded */
    details: UiDealerActivityDetails;
}

/** Expanded-row details of a dealer activity. */
export interface UiDealerActivityDetails {
    /** Activity log identifier, e.g. "#AL-1248" */
    logId: string;
    /** Module the event was recorded under */
    module: string;
    /** Identifier of the affected record */
    target: string;
    /** IP address of the session */
    ipAddress: string;
    /** Browser and operating system of the session */
    device: string;
    /** Updated fields as "Field: previous → new", empty when none were recorded */
    changes: string[];
}

/** Mapped shape of one row of the single dealer Activity table. */
export interface DealerActivityRow {
    id: string;
    activityTarget: string;
    user: string;
    role: string;
    module: string;
    action: string;
    /** Date and time as `MM/DD/YY hh:mm AM/PM` */
    dateTime: string;
    /** ISO timestamp the Event section formats with its timezone */
    createdAt: string;
    details: UiDealerActivityDetails;
}

/** Label and value pair rendered in an expanded activity section. */
export interface DealerActivityDetailField {
    /** Field label */
    label: string;
    /** Field value */
    value: string;
}
