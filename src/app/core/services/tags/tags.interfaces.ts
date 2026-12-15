/** Kinds of record a tag can be assigned to. */
export type TagAssigneeKind = 'Screen' | 'Host' | 'Advertiser' | 'License' | 'Dealer';

/** A tag as returned by `/api/tags`. */
export interface ApiTag {
    /** Tag id. */
    tagId: string;
    /** Tag name, unique regardless of case. */
    name: string;
    /** Pill colour as `#RRGGBB`. */
    color: string;
    /** System tags cannot be edited or deleted. */
    isSystem: boolean;
    /** Number of records using the tag. */
    total: number;
}

/** A record and the tags assigned to it, from `/api/tags/assignments`. */
export interface ApiTagAssignment {
    /** Assignment id. */
    assignmentId: string;
    /** Kind of the tagged record. */
    kind: TagAssigneeKind;
    /** Display name of the tagged record. */
    name: string;
    /** Assigned tag ids. */
    tagIds: string[];
}

/** Tagged-record counts of one kind, from `/api/tags/stats`. */
export interface ApiTagStat {
    /** Kind being counted. */
    kind: TagAssigneeKind;
    /** Records of this kind with at least one tag. */
    total: number;
    /** Percentage change of the current week. */
    thisWeekChange: number;
    /** Percentage change of the previous week. */
    lastWeekChange: number;
}

/** Body of `POST /api/tags` and `PUT /api/tags/:id`. */
export interface SaveTagDto {
    /** Tag name. */
    name: string;
    /** Pill colour as `#RRGGBB`. */
    color: string;
}

/** Body of `PUT /api/tags/assignments/:assignmentId`. */
export interface SetAssignmentTagsDto {
    /** Every tag the record should have afterwards. */
    tagIds: string[];
}

/** Body of `POST /api/tags/assignments/clear`. */
export interface ClearAssignmentsDto {
    /** Records to remove every non-system tag from. */
    assignmentIds: string[];
}

/** Reply of `POST /api/tags/assignments/clear`. */
export interface ClearAssignmentsResult {
    /** Number of records cleared. */
    cleared: number;
}

/** Reply of `DELETE /api/tags/:tagId`. */
export interface DeleteTagResult {
    /** Deleted tag. */
    tagId: string;
}
