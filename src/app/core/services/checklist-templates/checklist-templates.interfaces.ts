/** Who can use a checklist template. */
export type ChecklistTemplateAccess = 'Shared' | 'Only you';

/** One section of a checklist template. */
export interface ApiChecklistTemplateSection {
    /** Section title. */
    title: string;
    /** Task labels in the section. */
    tasks: string[];
}

/** A saved set of installation sections and tasks. */
export interface ApiChecklistTemplate {
    /** Template id. */
    templateId: string;
    /** Template name. */
    name: string;
    /** Who can use the template. */
    access: ChecklistTemplateAccess;
    /** Whether new licenses start from this template. */
    isDefault: boolean;
    /** Display name of the creator. */
    createdByName: string;
    /** Whether the signed-in user created the template. */
    createdByMe: boolean;
    /** Sections and tasks in the template. */
    sections: ApiChecklistTemplateSection[];
    /** Number of licenses that used the template. */
    usedOnCount: number;
    /** ISO date the template was last used, or null when never used. */
    lastUsedAt: string | null;
    /** ISO date the template was created. */
    createdAt: string;
}

/** Request body for saving a new template. */
export interface CreateChecklistTemplateDto {
    /** Template name. */
    name: string;
    /** Sections and tasks to save. */
    sections: ApiChecklistTemplateSection[];
}

/** Request body for changing a template. */
export interface UpdateChecklistTemplateDto {
    /** New name. */
    name?: string;
    /** Makes the template the default when true. */
    isDefault?: boolean;
    /** Stamps the template as just used when true. */
    markUsed?: boolean;
}

/** Request body for deleting several templates. */
export interface BulkDeleteChecklistTemplatesDto {
    /** Ids of the templates to delete. */
    ids: string[];
}
