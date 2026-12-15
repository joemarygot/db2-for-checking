/** Core Imports */
import { ApiTag, TagAssigneeKind } from '@core/services/tags/tags.interfaces';

/** A tag with the text colour of its pill. */
export type UiTagPill = ApiTag & { textColor: string };

/** One row of the Tags Data table. */
export interface UiTagAssignmentRow {
    /** Assignment id. */
    id: string;
    /** Name of the tagged record. */
    name: string;
    /** Kind of the tagged record. */
    kind: TagAssigneeKind;
    /** Assigned tags. */
    tags: UiTagPill[];
}

/** One row of the Tags Management table. */
export type UiTagRow = UiTagPill & {
    /** Row id used by the table. */
    id: string;
};
