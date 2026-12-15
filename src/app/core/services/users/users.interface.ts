/**
 * This file contains all interfaces used in the users module
 */

import { FilterOperator, QueryFilter } from '@shared/interfaces';
import { ApiClientInformation } from '../dealer/dealer.interface';
import { ApiGetAllResponse, ApiSingleResponse } from '../interfaces';
import { MetadataRecord } from '../licenses/licenses.interfaces';
import { ApiStats } from '../shared/shared.interface';

export type { MetadataRecord };

/** ---------------------- API Interfaces ---------------------- */

/**
 * Users stats for the stats card.
 */
export interface ApiUsersStatsBucket extends ApiStats {}

/**
 * Users stats grouped by user type.
 */
export interface ApiUsersStats {
    all?: ApiUsersStatsBucket;
    superAdmin?: ApiUsersStatsBucket;
    dealerAdmin?: ApiUsersStatsBucket;
    dealer?: ApiUsersStatsBucket;
    [key: string]: ApiUsersStatsBucket | undefined;
}

/**
 * Role details response from `/api/roles/:id`.
 */
export interface ApiRole {
    roleId: string;
    roleCode: string;
    roleName: string;
    description?: string;
}

/**
 * Single client type and role association for a user.
 *
 * @remarks `clientInformation` is the expanded client record and is only present when the
 * API embeds it — list endpoints that narrow with `fields` return the ids alone.
 */
export interface ApiUserClientAssignment {
    userClientAssignmentId?: string;
    userId?: string;
    clientTypeId: string;
    clientTypeName?: string;
    clientInformationId?: string;
    organizationId?: string;
    roleName?: string;
    roleId:
        | string
        | {
              metadata?: MetadataRecord;
              clientTypeCode?: string;
          };
    createdBy?: string;
    updatedBy?: string;
    createdAt?: string;
    updatedAt?: string;
    clientInformation?: ApiClientInformation;
}

/**
 * Per-user notification and permission toggles returned alongside the user record.
 */
export interface ApiUserSettings {
    userId: string;
    allowEmail: boolean;
    allowTargetReleasePermission: boolean;
}

/**
 * Detailed user information and client-specific role associations.
 */
export interface ApiUser {
    userId: string;
    username: string;
    emailAddress: string;
    firstName: string;
    /** Middle name, shown in Basic Information. Proposed field. */
    middleName?: string;
    lastName: string;
    contactNumber?: string;
    profilePicture?: string;
    auth0UserId: string;
    statusId: number;
    /** True when an admin has blocked the account from signing in. Proposed field. */
    disabled?: boolean;
    lastLoginAt?: string;
    metadata?: MetadataRecord;
    createdAt?: string;
    updatedAt?: string;
    createdBy?: string;
    updatedBy?: string;
    deletedAt?: string;
    deletedBy?: string;
    organizationIdSignin: string;
    /**
     * Optional array of client type and role associations for the user.
     * Contains expanded role metadata if requested by API fields.
     */
    userClientAssignments?: ApiUserClientAssignment[];
    /**
     * Client record the user belongs to, hoisted out of `userClientAssignments`.
     *
     * @remarks The API serializes `metadata` here as the string `'[Circular]'` when it
     * repeats the object already emitted under `userClientAssignments`.
     */
    clientInformation?: ApiClientInformation;
    userSettings?: ApiUserSettings;
    /** ISO timestamp of the last Auth0 password reset, absent if never reset. */
    lastPasswordReset?: string;
    /** Auth0 email verification state; `null` for an account that was never verified. */
    emailVerified?: boolean | null;
}

/**
 * Devices a user is signed in on, from `GET /api/users/:id/sessions`. Proposed.
 */
export interface ApiUserSessions {
    /** User the sessions belong to. */
    userId: string;
    /** Number of devices currently signed in. */
    deviceCount: number;
    /** Place of the most recent sign in, when known. */
    lastLocation?: string;
}

/**
 * One row of a user's activity log, from `GET /api/users/:id/activities`. Proposed.
 */
export interface ApiUserActivity {
    /** Activity id. */
    activityId: string;
    /** User the action was done by. */
    userId: string;
    /** What the user did, for example `Signed in`. */
    action: string;
    /** Part of the product the action belongs to, for example `Playlists`. */
    module: string;
    /** One-line description of the action. */
    details: string;
    /** ISO timestamp of the action. */
    createdAt: string;
}

/**
 * A dealer assigned to a Dealer Admin, from `GET /api/users/:id/dealers`. Proposed.
 */
export interface ApiUserAssignedDealer {
    /** Dealer owner user id. */
    dealerId: string;
    /** Dealer business name. */
    businessName: string;
    /** Dealer alias. */
    alias?: string;
    /** Number of hosts the dealer has. */
    hostCount: number;
    /** Number of licenses the dealer has. */
    licenseCount: number;
    /** ISO timestamp of when the dealer was assigned to the admin. */
    dateAdded: string;
}

/**
 * Users aggregated response
 *
 * @description
 * Aggregated results for users page forkJoined API calls
 */
export interface ApiUsersAggregatedResponse {
    users: ApiGetAllResponse<ApiUser>;
}

/**
 * Request parameters for fetching a paginated list of users.
 */
export interface UsersQueryParams {
    /** Page number (1-indexed) */
    page?: number;

    /** Number of items per page */
    pageSize?: number;

    /** Alias for page size used by list endpoints */
    limit?: number;

    /** Field to sort by */
    sortBy?: string;

    /** Sort direction */
    sortOrder?: 'asc' | 'desc';

    /** Search/filter keyword */
    search?: string;

    /** Fields that will be used for search matching */
    searchFields?: string | string[];

    /** For filtering */
    filters?: Record<string, FilterOperator> | QueryFilter;

    /** Fields to retrieve from the API */
    fields?: string | string[];
}

// This interface may be moved to dealers module later, for now temp only
export interface ApiDealers {
    dealerId: string;
    dealerName: string;
}

/**
 * Type alias for all possible response types stored in the Users cache.
 */
export type UsersCacheType =
    | ApiGetAllResponse<ApiUser>
    | ApiSingleResponse<ApiUser>
    | ApiSingleResponse<ApiRole>
    | ApiSingleResponse<ApiUsersStats>;
