export interface UiTableUser {
    id: string;
    name: string;
    emailAddress: string;
    contactNumber?: string;
    role?: string;
    clientType?: string;
    businessName?: string;
    enableEmailNotification?: boolean;
    /** Email verification label — `Verified` or `Unverified` */
    status?: string;
    createdAt: Date | string;
    createdBy: string;
}
