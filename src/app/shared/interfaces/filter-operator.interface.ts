import { MetadataValue } from '@core/services/licenses/licenses.interfaces';

/**
 * Standard operator structure for backend-compatible filtering.
 *
 * @description
 * Defines various filtering operations (Equality, Range, In-list, Pattern matching)
 * that correspond to Hasura-style or custom domain filters in the backend.
 */
export interface FilterOperator {
    /** Match any value in the provided list. */
    _in?: MetadataValue[];
    /** Match any value NOT in the provided list. */
    _nin?: MetadataValue[];
    /** Less than. */
    _lt?: MetadataValue;
    /** Less than or equal. */
    _lte?: MetadataValue;
    /** Greater than. */
    _gt?: MetadataValue;
    /** Greater than or equal. */
    _gte?: MetadataValue;
    /** Exactly equal. */
    _eq?: MetadataValue;
    /** Not equal. */
    _ne?: MetadataValue;
    /** Case-insensitive pattern match (e.g., %keyword%). */
    _ilike?: string;
    /** Case-sensitive pattern match. */
    _like?: string;
}

/**
 * Recursive filtering structure for complex queries.
 *
 * @description
 * Supports nested field filters and logical operators (_or, _and).
 * Can represent either a single object filter or a nested hierarchy.
 */
export type QueryFilter = {
    [field: string]: FilterOperator | QueryFilter | QueryFilter[] | undefined;
    /** Logical OR combination of nested filters. */
    _or?: QueryFilter[];
    /** Logical AND combination of nested filters. */
    _and?: QueryFilter[];
};
