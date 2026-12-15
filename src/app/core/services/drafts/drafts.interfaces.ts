/**
 * Raw draft record as returned by the `/api/drafts` endpoints.
 */
export interface ApiDraft {
    /** Unique draft identifier (uuid). */
    draftId: string;
    /** Human-readable name for the draft. */
    name: string;
    /** UUID of the draft type. */
    draftTypeId: string;
    /** Dynamic JSON data payload for the draft. */
    data: Record<string, unknown>;
    /** UUID of the user who owns this draft. */
    ownerId: string;
    /** ISO timestamp the record was created. */
    createdAt: string;
    /** UUID of the user that created the record, or null. */
    createdBy: string | null;
    /** ISO timestamp the record was last updated, or null. */
    updatedAt: string | null;
    /** UUID of the user that last updated the record, or null. */
    updatedBy: string | null;
}

/**
 * Request body for creating a draft (`POST /api/drafts`).
 */
export interface CreateDraftsDto {
    /** Dynamic JSON data payload for the draft. */
    data: Record<string, unknown>;
    /** UUID of the draft type. */
    draftTypeId: string;
    /** Human-readable name for the draft. */
    name: string;
    /** UUID of the user who owns this draft. */
    ownerId: string;
    /** Optional UUID of the user creating this record. */
    createdBy?: string | null;
}

/**
 * Request body for updating a draft (`PATCH /api/drafts/:id`). All fields optional.
 */
export type UpdateDraftsDto = Partial<CreateDraftsDto>;

/**
 * Raw draft-type record as returned by the `/api/draft-types` endpoint.
 */
export interface ApiDraftType {
    /** Unique draft-type identifier (uuid). */
    draftTypeId: string;
    /** Machine-readable code, e.g. `playlist`. */
    code: string;
    /** Human-readable name, e.g. `Playlist`. */
    name: string;
    /** ISO timestamp the record was created. */
    createdAt: string;
    /** UUID of the user that created the record, or null. */
    createdBy: string | null;
    /** ISO timestamp the record was last updated, or null. */
    updatedAt: string | null;
    /** UUID of the user that last updated the record, or null. */
    updatedBy: string | null;
    /** ISO timestamp the record was soft-deleted, or null. */
    deletedAt: string | null;
    /** UUID of the user that soft-deleted the record, or null. */
    deletedBy: string | null;
}

/**
 * Cache value union for {@link DraftsService}.
 */
export type DraftCacheType = ApiDraft | ApiDraft[] | ApiDraftType[];
