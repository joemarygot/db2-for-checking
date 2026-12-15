import { ApiChecklistItem } from '../services/licenses/licenses.interfaces';

/**
 * Data transfer object for creating a new checklist.
 */
export interface CreateChecklistDto {
    title: string;
    description: string;
    entityId: number;
    items: any; // Using any because backend expects stringified JSON but it can also be an array
    createdBy?: string;
    updatedBy?: string;
}

export interface CreateEntityChecklistDto {
    targetId: string;
    checklistId: string;
    items: any; // Using any to support stringified JSON payload
    createdBy?: string;
    updatedBy?: string;
}

/**
 * Body shared by the license assign / unassign endpoints:
 * `POST /api/playlists/:id/license`, `POST /api/screens/:id/licenses/assign` and
 * `POST /api/screens/:id/licenses/unassign`.
 */
export interface LicenseAssignmentDto {
    /** Licenses to assign to, or unassign from, the target entity */
    licenseIds: string[];
}
