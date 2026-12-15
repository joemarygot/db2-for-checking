import { FilterOperator, QueryFilter } from './filter-operator.interface';

/**
 * Base request paramaters for fetching a paginated list of resources
 */
export interface BaseQueryParams {
    /** Page number (1-indexed) */
    page?: number;

    /** Number of items per page */
    limit?: number;

    /** Field to sort by */
    sortBy?: string;

    /**
     * Sort direction.
     *
     * @remarks
     * Uppercase variants are accepted because the channels/collections endpoints
     * expect `ASC` / `DESC` rather than the lowercase form used elsewhere.
     */
    sortOrder?: 'asc' | 'desc' | 'ASC' | 'DESC';

    /** Search/filter keyword */
    search?: string;

    /** Fields to include in search (e.g., ['alias', 'hostLocation.businessName']) */
    searchFields?: string | string[];

    /**
     * For filtering.
     *
     * @remarks
     * Kept in step with `QueryParams.filters` so the two stay mutually assignable.
     */
    filters?:
        | Record<string, FilterOperator>
        | QueryFilter
        | Record<string, string>
        | Record<string, unknown>;

    /** Specific fields to retrieve from the API */
    fields?: string | string[];
}
