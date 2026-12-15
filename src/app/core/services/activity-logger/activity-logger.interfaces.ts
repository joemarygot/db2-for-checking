/** Shared Imports */
import { AppModule } from '@shared/interfaces/global.enum';

/** What the user did. */
export type ActivityAction =
    'Create' | 'Update' | 'Delete' | 'Assign' | 'Unassign' | 'Export' | 'Bulk-Delete';

/** The record an action was performed on, e.g. the Host licenses were assigned to. */
export interface ActivityTarget {
    /** Kind of record, e.g. `Host` */
    type: string;
    /** Identifier of the record */
    id: string;
    /** Display name of the record */
    name: string;
}

/** One field an action changed. */
export interface ActivityChange {
    /** Name of the field or collection that changed, e.g. `Licenses` */
    field: string;
    /** Value before the action; `null` when there was none */
    before: string | null;
    /** Value after the action; `null` when it was removed */
    after: string | null;
}

/** What a caller passes to {@link ActivityLoggerService.log}; the service stamps the rest. */
export interface ActivityLogInput {
    /** Module where the action happened */
    module: AppModule;
    /** What the user did */
    action: ActivityAction;
    /** The record the action was performed on */
    target: ActivityTarget;
    /** Fields the action changed, e.g. the licenses that were assigned */
    changes: ActivityChange[];
}

/** The user who performed the action, as recorded on a log entry. */
export interface ActivityActor {
    /** Id of the user */
    userId: string;
    /** Full name of the user */
    name: string;
    /** Role name of the user at the time of the action */
    role: string;
}

/** A complete activity log entry. */
export interface ActivityLogEntry extends ActivityLogInput {
    /** Unique id of this log entry */
    logId: string;
    /** The user who performed the action */
    actor: ActivityActor;
    /** When the action happened, as local ISO time with its UTC offset, e.g. `2026-11-19T11:14:57+08:00` */
    occurredAt: string;
    /** IANA timezone of the user's session, e.g. `Asia/Manila` */
    timezone: string;
    /** IP address of the user's session; `null` in the browser, since the server resolves it */
    ipAddress: string | null;
    /** Browser and operating system of the user's session, e.g. `Chrome 142 on Windows` */
    device: string;
}

/** Narrowing options for {@link ActivityLoggerService.getEntries}. */
export interface ActivityLogFilter {
    /** Only entries from this module */
    module?: AppModule;
    /** Only entries whose target has this id */
    targetId?: string;
}
