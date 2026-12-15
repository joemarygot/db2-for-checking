import { ApiCity } from '@shared';

/** Raw city/state/region record returned by `/api/cities-state-data`. */
export interface ApiCitiesStateData {
    id: number;
    city: string;
    state: string;
    abbreviation: string;
    region: string;
    country: string;
    isManuallyAdded: boolean;
    createdAt: string;
    createdBy: Record<string, unknown> | null;
    updatedAt: string | null;
    updatedBy: Record<string, unknown> | null;
    deletedAt: string | null;
    deletedBy: Record<string, unknown> | null;
    statusId: number;
}

/** One page of the city autocomplete dataset, plus whether another page follows. */
export interface CitiesPage {
    cities: (ApiCity & { id: number })[];
    hasNextPage: boolean;
}

/** Paginated `/api/cities-state-data` list response. */
export interface ApiCitiesStateDataResponse {
    data: ApiCitiesStateData[];
    meta: {
        timestamp: string;
        statusCode: number;
        pagination: {
            totalCount: number;
            page: number;
            limit: number;
            totalPages: number;
            hasNextPage: boolean;
            hasPreviousPage: boolean;
        };
    };
}
