/** Subscribe message registering a license's events on the Redis-backed dashboard registry */
export interface PlayerEventsSubscribeMessage {
    action: 'view-page';
    page: 'dashboard';
    uuid: string;
}

/** One progress/outcome event for a triggered (or self-reported) device action */
export interface PlayerEventMessage {
    /** Which device-control action this event is about (matches the triggering `eventKey`) */
    eventKey: string;
    /** Serial of the physical player that emitted this event */
    piSerial: string;
    metadata: {
        /** Correlates this event back to the `reqId` returned when the action was triggered */
        reqId: string;
        /** `pending` -> a command-specific intermediate status -> exactly one of `done`/`failed` */
        status: string;
        dispatchedAt?: string;
        finishedAt?: string;
        /** Underlying error detail, present on `failed` */
        resultMessage?: string;
    };
}

/** State of the player-events socket connection */
export type PlayerEventsConnectionState = 'disconnected' | 'connecting' | 'connected' | 'error';

/** Terminal status a device reports for a triggered action */
export type PlayerEventTerminalStatus = 'done' | 'failed';

/** Tally of device outcomes for one triggered action, from `waitForOutcome` */
export interface PlayerEventOutcome {
    /** Devices that reported `done` */
    successCount: number;
    /** Devices that reported `failed` */
    failedCount: number;
    /** Whether the wait timed out before every device reported back */
    timedOut: boolean;
}
