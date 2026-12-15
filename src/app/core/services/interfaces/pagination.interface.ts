/**
 * Paginated API response wrapper for list endpoints.
 */
export interface PaginatedResponse<T> {
    /** Array of items for the current page */
    data: T[];

    /** Total number of items across all pages */
    total: number;

    /** Current page number */
    page: number;

    /** Number of items per page */
    pageSize: number;
}

export interface ApiGetAllResponse<T> {
    data: T[];
    meta: ApiMeta;
}

export interface ApiMeta {
    timestamp: string;
    statusCode: number;
    pagination: ApiPagination;
}

export interface ApiPagination {
    totalCount: number;
    page: number;
    limit: number;
    totalPages: number;
    hasNextPage: boolean;
    hasPreviousPage: boolean;
}

export interface ApiSingleResponse<T> {
    data: T;
    meta: ApiMeta;
}
