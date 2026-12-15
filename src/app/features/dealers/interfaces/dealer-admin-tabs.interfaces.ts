/** Core Imports */
import { ApiDealerImpersonationLog } from '@core/services/dealer/dealer-admin-tabs.interfaces';

/** A row of the Impersonate Log table. */
export interface UiImpersonationLogRow {
    /** Id of the session log. */
    id: string;

    /** Name of the impersonator. */
    impersonator: string;

    /** Note written for the session. */
    note: string;

    /** What the impersonator did last. */
    activity: string;

    /** Session start, e.g. `12/02/26 01:00 PM`. */
    startSession: string;

    /** Session end, e.g. `12/02/26 01:01 PM`. */
    endSession: string;

    /** Session length, e.g. `0h 00m 35s`. */
    duration: string;

    /** The session as the API sent it. */
    log: ApiDealerImpersonationLog;
}

/** A recorded step listed under Recent Actions. */
export interface UiImpersonationAction {
    /** When it happened, e.g. `01:00 PM`. */
    time: string;

    /** What happened. */
    description: string;
}

/** The session shown in the replay modal. */
export interface UiImpersonationSession {
    /** Modal title, e.g. `001-IBNLI_Session_1796187690438_12/02/26`. */
    title: string;

    /** Session day, e.g. `12/02/26`. */
    date: string;

    /** Session length, e.g. `0h 00m 35s`. */
    duration: string;

    /** Start time, e.g. `01:00 PM`. */
    startTime: string;

    /** End time, e.g. `01:01 PM`. */
    endTime: string;

    /** Note written for the session, or the em-dash placeholder. */
    notes: string;

    /** Steps recorded during the session. */
    actions: UiImpersonationAction[];

    /** Session length in seconds, which the replay runs for. */
    durationSeconds: number;
}

/** A host row under a programmatic provider. */
export interface UiProgrammaticHost {
    /** Host id. */
    id: string;

    /** Host name. */
    name: string;

    /** Whether the provider plays on this host. */
    enabled: boolean;
}

/** A provider row of the Programmatic list. */
export interface UiProgrammaticProvider {
    /** Provider id. */
    id: string;

    /** Provider name. */
    name: string;

    /** Whether the provider is on. */
    enabled: boolean;

    /** The dealer's hosts, narrowed by the search. */
    hosts: UiProgrammaticHost[];
}
