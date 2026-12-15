/** Shared Imports */
import { BaseQueryParams } from '@shared';

/** Local Imports */
import { ApiGetAllResponse } from '../interfaces/pagination.interface';

/** What the impersonator did last in an impersonation session. */
export type DealerImpersonationActivity = 'Login' | 'Logout';

/** One step recorded during an impersonation session. */
export interface ApiDealerImpersonationAction {
    /** When the step happened, as an ISO timestamp. */
    occurredAt: string;

    /** What happened, e.g. `Opened Dashboard`. */
    description: string;
}

/** One impersonation session of a dealer account. */
export interface ApiDealerImpersonationLog {
    /** Id of the session log. */
    impersonationLogId: string;

    /** Id of the impersonated dealer. */
    dealerId: string;

    /** Name of the user who impersonated the dealer. */
    impersonatorName: string;

    /** Note written for the session. */
    note: string;

    /** What the impersonator did last. */
    activity: DealerImpersonationActivity;

    /** Session start, as an ISO timestamp. */
    startedAt: string;

    /** Session end, as an ISO timestamp. */
    endedAt: string;

    /** Session length in seconds. */
    durationSeconds: number;

    /** Address of the screen recording, or null when none was kept. */
    recordingUrl: string | null;

    /** Steps recorded during the session, oldest first. */
    actions: ApiDealerImpersonationAction[];
}

/** Query of `GET /api/dealers/:id/impersonation-logs`. */
export interface DealerImpersonationLogQueryParams extends BaseQueryParams {
    /** First day to include, `YYYY-MM-DD`. */
    startDate?: string;

    /** Last day to include, `YYYY-MM-DD`. */
    endDate?: string;
}

/** Body of `POST /api/dealers/:id/impersonation-logs`, sent when a session ends. */
export type CreateDealerImpersonationLogDto = Omit<
    ApiDealerImpersonationLog,
    'impersonationLogId' | 'dealerId'
>;

/** Body of `POST /api/dealers/:id/impersonation-logs/bulk-delete`. */
export interface BulkDeleteDealerImpersonationLogsDto {
    /** Ids of the session logs to delete. */
    impersonationLogIds: string[];
}

/** A host a programmatic provider can play content on. */
export interface ApiDealerProgrammaticHost {
    /** Host id. */
    hostId: string;

    /** Host name as listed, e.g. `312-Aurora Collision Center`. */
    hostName: string;

    /** Whether the provider plays on this host. */
    enabled: boolean;
}

/** A programmatic content provider and the dealer's hosts it can play on. */
export interface ApiDealerProgrammaticProvider {
    /** Provider id. */
    providerId: string;

    /** Provider name, e.g. `Pixabay`. */
    providerName: string;

    /** Whether the provider is on for the dealer. */
    enabled: boolean;

    /** The dealer's hosts. */
    hosts: ApiDealerProgrammaticHost[];
}

/** Cached reply types of `DealerAdminTabsService`. */
export type DealerAdminTabsCacheType =
    ApiGetAllResponse<ApiDealerImpersonationLog> | ApiDealerProgrammaticProvider[];

/**
 * Body of `PATCH /api/dealers/:id/programmatic`. Without ids it switches every provider and
 * host; with `providerId` only that provider and its hosts; with both only that host.
 */
export interface UpdateDealerProgrammaticDto {
    /** The new state. */
    enabled: boolean;

    /** Provider to change. */
    providerId?: string;

    /** Host of {@link providerId} to change. */
    hostId?: string;
}
