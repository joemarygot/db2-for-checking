/** Core Imports */
import { AuthUser } from '@core/services/auth/auth.interface';

/** Role keys selectable on the mock sign-in screen. */
export type MockRoleKey = 'superAdmin' | 'dealer' | 'dealerAdmin';

/** Sign-in option shown on the login screen. */
export interface MockRoleOption {
    /** Role key passed to `AuthService.login`. */
    key: MockRoleKey;
    /** Button label. */
    label: string;
    /** Short description under the label. */
    description: string;
}

/** Role options rendered on the login screen. */
export const MOCK_ROLE_OPTIONS: MockRoleOption[] = [
    { key: 'superAdmin', label: 'Super Admin', description: 'Full access to every module' },
    { key: 'dealer', label: 'Dealer', description: 'Dealer-scoped view' },
    { key: 'dealerAdmin', label: 'Dealer Admin', description: 'Dealer-scoped with admin rights' },
];

/**
 * Builds a mock authenticated user payload.
 *
 * @param roleName - Display role name.
 * @param clientTypeName - Client type name.
 * @param firstName - User first name.
 * @param lastName - User last name.
 * @param userId - User id.
 * @returns The auth payload.
 */
function buildMockUser(
    roleName: string,
    clientTypeName: string,
    firstName: string,
    lastName: string,
    userId: string,
): AuthUser {
    return {
        data: {
            userId,
            clientTypeId: `client-type-${clientTypeName.toLowerCase().replace(/\s+/g, '-')}`,
            clientTypeName,
            contactNumber: '+1 555 010 0100',
            emailAddress: `${firstName}.${lastName}@example.com`.toLowerCase(),
            firstName,
            lastLoginAt: '2026-11-27T08:00:00.000Z',
            lastName,
            message: 'Session validated',
            organizationId: 'org-mock-0001',
            roleCode: roleName.toLowerCase().replace(/\s+/g, '-'),
            roleId: `role-${roleName.toLowerCase().replace(/\s+/g, '-')}`,
            roleName,
            userName: `${firstName}.${lastName}`.toLowerCase(),
        },
        meta: { timestamp: '2026-11-27T08:00:00.000Z', statusCode: 200 },
    };
}

/** Mock authenticated user per role key. */
export const MOCK_AUTH_USERS: Record<MockRoleKey, AuthUser> = {
    superAdmin: buildMockUser(
        'Super Admin',
        'Super Admin',
        'Alex',
        'Morgan',
        '00000000-0000-4000-8000-000000000001',
    ),
    dealer: buildMockUser(
        'Dealer',
        'Dealer',
        'Jordan',
        'Blake',
        '00000001-0000-4000-8000-000000000001',
    ),
    dealerAdmin: buildMockUser(
        'Dealer Admin',
        'Dealer',
        'Taylor',
        'Quinn',
        '00000001-0000-4000-8000-000000000002',
    ),
};
