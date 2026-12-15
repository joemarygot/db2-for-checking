export interface PlaylistDealerAssignment {
    ownerId?: string;
    user?: {
        userId?: string;
    };
    value?: string;
    businessName?: string;
    clientInformation?: {
        businessName?: string;
    } | null;
    userClientAssignments?: Array<{
        clientInformation?: { businessName?: string };
    }>;
}
