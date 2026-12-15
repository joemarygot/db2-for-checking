/** Angular imports */
import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { catchError, map, Observable, of } from 'rxjs';

/** Shared imports */
import { BaseQueryParams } from '@shared';
import { buildQueryParams, Logger } from '@shared/utils';

/** Interfaces */
import { ApiGetAllResponse, ApiSingleResponse } from '../interfaces/pagination.interface';
import { SharedService } from '../shared/shared.service';
import { ApiBusinessCategory, BusinessCategoryCacheType } from './business-categories.interfaces';

/**
 * Service responsible for managing business categories.
 *
 * @description
 * Handles API interactions for the `/api/business-categories` routes. Reads are cached;
 * use {@link clearCache} to force subsequent reads to re-fetch.
 *
 * @example
 * ```typescript
 * this.businessCategoriesService.getAll().subscribe((categories) => { ... });
 * ```
 */
@Injectable({ providedIn: 'root' })
export class BusinessCategoriesService {
    /** Inject http instance for api calls. */
    private readonly _http = inject(HttpClient);

    /** Shared service for cache utilities. */
    private readonly _sharedService = inject(SharedService);

    /** Base endpoint for the business categories routes. */
    private readonly _baseUrl = '/api/business-categories';

    /** Internal cache for business category queries. */
    private readonly _cache = new Map<string, Observable<BusinessCategoryCacheType>>();

    /**
     * Retrieves the paginated, filterable list of business categories (cached).
     *
     * @param params - Optional query parameters (page, limit, sortBy, sortOrder, filters).
     * @returns Observable of the business category list.
     */
    public getAll(params?: BaseQueryParams): Observable<ApiBusinessCategory[]> {
        const queryParams = buildQueryParams(params);
        const cacheKey = `getAll-${JSON.stringify(params || {})}`;

        return this._sharedService.getCached(this._cache, cacheKey, () =>
            this._http
                .get<
                    ApiGetAllResponse<ApiBusinessCategory> | ApiBusinessCategory[]
                >(this._baseUrl, { params: queryParams })
                .pipe(
                    map((response) =>
                        Array.isArray(response) ? response : (response?.data ?? []),
                    ),
                ),
        );
    }

    /**
     * Retrieves a single page of business categories with its next-page flag.
     *
     * @param page - 1-based page number.
     * @param limit - Page size.
     * @returns Observable of the page's categories and whether more pages exist.
     */
    public getCategoriesPage(
        page: number,
        limit: number,
    ): Observable<{ categories: ApiBusinessCategory[]; hasNextPage: boolean }> {
        const params = buildQueryParams({ sortBy: 'categoryName', sortOrder: 'asc', page, limit });

        return this._http
            .get<ApiGetAllResponse<ApiBusinessCategory> | ApiBusinessCategory[]>(this._baseUrl, {
                params,
            })
            .pipe(
                map((response) => ({
                    categories: Array.isArray(response) ? response : (response?.data ?? []),
                    hasNextPage: Array.isArray(response)
                        ? false
                        : (response?.meta?.pagination?.hasNextPage ?? false),
                })),
                catchError((error: unknown) => {
                    Logger.error(
                        'BusinessCategoriesService',
                        'Error fetching categories page:',
                        error,
                    );
                    return of({ categories: [] as ApiBusinessCategory[], hasNextPage: false });
                }),
            );
    }

    /**
     * Retrieves a single business category by id (cached).
     *
     * @param id - Business category id.
     * @returns Observable of the business category.
     */
    public getCategoryById(id: string): Observable<ApiBusinessCategory> {
        return this._sharedService.getCached(this._cache, `business-category-${id}`, () =>
            this._http
                .get<ApiSingleResponse<ApiBusinessCategory>>(`${this._baseUrl}/${id}`)
                .pipe(map((res) => res.data)),
        );
    }

    /**
     * Clears the business category cache.
     *
     * @param id - When provided, clears only the entry for that business category id.
     */
    public clearCache(id?: string): void {
        if (!id) {
            this._cache.clear();
            return;
        }
        for (const key of this._cache.keys()) {
            if (key.endsWith(`-${id}`)) {
                this._cache.delete(key);
            }
        }
    }
}
