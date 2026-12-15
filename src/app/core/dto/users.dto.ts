import { ApiUser } from '@core/services/users/users.interface';
import { UserRoles } from '@features/users/interfaces';

/**
 * Client/role association sent with a user PATCH.
 *
 * @remarks Singular on write. The same association reads back from `GET /api/users/:id` as
 * `ApiUser.userClientAssignments` — an array — so do not reuse that type for the request body.
 * Every field is optional because `PATCH /api/users/:id` is partial.
 */
export interface UpdateUserClientAssignmentDto {
    clientTypeId?: string;
    clientInformationId?: string;
    userId?: string;
    organizationId?: string;
    roleId?: string;
    updatedBy?: string;
}

/**
 * Body for `PATCH /api/users/:id`. Send only the fields that changed.
 */
export interface UpdateUserDto extends Partial<
    Pick<
        ApiUser,
        | 'username'
        | 'emailAddress'
        | 'firstName'
        | 'middleName'
        | 'lastName'
        | 'contactNumber'
        | 'profilePicture'
        | 'auth0UserId'
        | 'statusId'
        | 'organizationIdSignin'
    >
> {
    /**
     * JSON-encoded **string**, not an object — e.g. `'{"theme":"dark","language":"en"}'`.
     * Matches `CreateUserDTO.userDetails.metadata`; note it reads back from `ApiUser` as a
     * parsed `MetadataRecord`, so serialize on the way out.
     */
    metadata?: string;

    /** Client/role association to update alongside the account. */
    userClientAssignment?: UpdateUserClientAssignmentDto;

    password?: string;
    passwordConfirmation?: string;
    dealers?: string[];
}

/**
 * Create user API payload DTO.
 *
 * This interface defines the shape of the payload sent to the backend when creating a user,
 * as per the backend's new expected structure.
 */
export interface CreateUserDTO {
    clientType: Exclude<UserRoles, 'none'>;
    userDetails: {
        username?: string;
        emailAddress: string;
        firstName: string;
        lastName: string;
        contactNumber: string;
        profilePicture?: string;
        statusId: number;
        password?: string;
        passwordConfirmation?: string;
        metadata?: string;
    };
    clientInformation?: {
        businessName: string;
        region?: string;
        state?: string;
        city?: string;
        address?: string;
        zip?: string;
        alias?: string;
        dateActivated?: string;
        logoUrl?: string;
        metadata?: string;
    };
    territory?: {
        territoryName: string;
        region?: string;
        state?: string;
        country?: string;
        /** JSON string, e.g. `{"mapColor":"#FFEECC"}`; the API rejects an object here */
        metadata?: string;
        statusId: number;
        coordinates?: number[][];
    };
    assignedDealers?: string[];
}

/**
 * Body of `POST /api/users/:id/dealers`. Proposed.
 */
export interface AssignUserDealersDto {
    /** Dealer owner user ids to assign to the Dealer Admin. */
    dealerIds: string[];
}

/**
 * Body of `PATCH /api/users/:id/account-status`. Proposed.
 */
export interface UpdateUserAccountStatusDto {
    /** True to block the user from signing in, false to let them sign in again. */
    disabled: boolean;
}
