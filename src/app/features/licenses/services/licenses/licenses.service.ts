/** Angular Imports */
import { HttpClient, HttpParams } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { Observable } from 'rxjs';

/** Local Imports */
import { ApiLicense } from '@core';

/**
 * Request parameters for fetching a paginated list of licenses.
 */
export interface LicenseQueryParams {
    /** Page number (1-indexed) */
    page?: number;

    /** Number of items per page */
    pageSize?: number;

    /** Field to sort by */
    sortBy?: string;

    /** Sort direction */
    sortOrder?: 'asc' | 'desc';

    /** Search/filter keyword */
    search?: string;
}

/**
 * Paginated API response wrapper for license list endpoints.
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

/**
 * Data transfer object for creating a new license.
 * Omits server-generated fields like `id` and `screenshot`.
 */
export type CreateLicenseDto = Omit<ApiLicense, 'id' | 'screenshot'>;

/**
 * Data transfer object for updating an existing license.
 * All fields are optional to support partial updates.
 */
export type UpdateLicenseDto = Partial<CreateLicenseDto>;

/**
 * Service for managing license API operations.
 *
 * @remarks
 * All requests go through the BFF proxy (`/api/...`) which forwards
 * them to the AWS backend. Never hardcode the backend URL directly.
 *
 * @example
 * ```typescript
 * private readonly _licensesService = inject(LicensesService);
 *
 * // Fetch all licenses
 * this._licensesService.getAll().subscribe(licenses => { ... });
 *
 * // Fetch a single license
 * this._licensesService.getById('123').subscribe(license => { ... });
 * ```
 */
@Injectable({ providedIn: 'root' })
export class LicensesService {
    /**
     * Angular HTTP client for API communication.
     * @type {HttpClient}
     */
    private readonly _http = inject(HttpClient);

    /**
     * Base URL for the licenses API endpoints.
     * Routed through the BFF proxy in `server.ts`.
     */
    private readonly _baseUrl = '/api/licenses';

    /**
     * Retrieves a paginated list of licenses.
     *
     * PARAMS ARE EXPERIMENTAL FOR NOW
     *
     * @param params - Optional query parameters for pagination, sorting, and filtering
     * @returns Observable of paginated license response
     */
    public getAll(params?: LicenseQueryParams): Observable<PaginatedResponse<ApiLicense>> {
        let httpParams = new HttpParams();

        if (params?.page) {
            httpParams = httpParams.set('page', params.page.toString());
        }
        if (params?.pageSize) {
            httpParams = httpParams.set('pageSize', params.pageSize.toString());
        }
        if (params?.sortBy) {
            httpParams = httpParams.set('sortBy', params.sortBy);
        }
        if (params?.sortOrder) {
            httpParams = httpParams.set('sortOrder', params.sortOrder);
        }
        if (params?.search) {
            httpParams = httpParams.set('search', params.search);
        }

        return this._http.get<PaginatedResponse<ApiLicense>>(this._baseUrl, { params: httpParams });
    }

    /**
     * Retrieves a single license by its ID.
     *
     * @param id - Unique identifier of the license
     * @returns Observable of the license data
     */
    public getById(id: string): Observable<ApiLicense> {
        return this._http.get<ApiLicense>(`${this._baseUrl}/${id}`);
    }

    /**
     * Creates a new license.
     *
     * @param data - License data to create
     * @returns Observable of the created license (includes server-generated fields)
     */
    public create(data: CreateLicenseDto): Observable<ApiLicense> {
        return this._http.post<ApiLicense>(this._baseUrl, data);
    }

    /**
     * Updates an existing license.
     *
     * @param id - Unique identifier of the license to update
     * @param data - Partial license data to update
     * @returns Observable of the updated license
     */
    public update(id: string, data: UpdateLicenseDto): Observable<ApiLicense> {
        return this._http.put<ApiLicense>(`${this._baseUrl}/${id}`, data);
    }

    /**
     * Deletes a license by its ID.
     *
     * @param id - Unique identifier of the license to delete
     * @returns Observable of the deletion response
     */
    public delete(id: string): Observable<void> {
        return this._http.delete<void>(`${this._baseUrl}/${id}`);
    }

    /**
     * Deletes multiple licenses in a single request.
     *
     * @param ids - Array of license IDs to delete
     * @returns Observable of the bulk deletion response
     */
    public bulkDelete(ids: string[]): Observable<void> {
        return this._http.post<void>(`${this._baseUrl}/bulk-delete`, { ids });
    }
}
