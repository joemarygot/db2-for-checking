export interface AuthUser {
    data: {
        userId: string;
        clientTypeId: string;
        clientTypeName: string;
        contactNumber: string;
        emailAddress: string;
        firstName: string;
        lastLoginAt: string;
        lastName: string;
        message: string;
        organizationId: string;
        roleCode: string;
        roleId: string;
        roleName: string;
        userName: string;
    };
    meta: {
        timestamp: string;
        statusCode: number;
    };
}
