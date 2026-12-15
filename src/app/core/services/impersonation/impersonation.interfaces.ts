/**
 * Context describing the currently active dealer impersonation session.
 */
export interface ImpersonationContext {
    /** Backend identifier of the dealer being impersonated. */
    dealerId: string;

    /** Display name shown in the banner. */
    dealerName: string;

    /** Optional alias shown in the banner. */
    dealerAlias?: string;

    /** Epoch millis when the session was started. */
    startedAt: number;

    /** Session identifier returned by the backend audit endpoint. */
    sessionId: string;
}

/** A step recorded during an impersonation session. */
export interface ImpersonationAction {
    /** When it happened, as an ISO timestamp. */
    occurredAt: string;

    /** What happened, e.g. `Opened Dashboard`. */
    description: string;

    /** `note` when the step is a session note the admin typed. */
    kind?: 'note';
}

/**
 * Reason the impersonation session ended. Forwarded to the backend audit endpoint.
 */
export type ImpersonationEndReason = 'manual' | 'timeout' | 'error';
