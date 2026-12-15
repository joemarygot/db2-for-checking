/** Angular imports */
import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { map, Observable } from 'rxjs';

/** Shared imports */
import { BaseQueryParams } from '@shared';
import { buildQueryParams } from '@shared/utils';

/** Interfaces */
import { ApiGetAllResponse } from '../interfaces/pagination.interface';
import { SharedService } from '../shared/shared.service';
import { ApiTemplateZone, TemplateZoneCacheType } from './template-zones.interface';

/**
 * Service responsible for managing template zones.
 *
 * @description
 * Handles API interactions for the `/api/template-zones` routes. Reads are
 * cached; use {@link clearCache} to force subsequent reads to re-fetch.
 *
 * @example
 * ```typescript
 * this.templateZonesService.getAll({ filters: { templateId: { _eq: id } } }).subscribe((zones) => { ... });
 * this.templateZonesService.getTemplateById(zoneId).subscribe((zone) => { ... });
 * ```
 */
@Injectable({ providedIn: 'root' })
export class TemplateZonesService {
    /** Inject http instance for api calls. */
    private readonly _http = inject(HttpClient);

    /** Shared service for cache utilities. */
    private readonly _sharedService = inject(SharedService);

    /** Base endpoint for the template zones routes. */
    private readonly _baseUrl = '/api/template-zones';

    /** Internal cache for template zone queries. */
    private readonly _cache = new Map<string, Observable<TemplateZoneCacheType>>();

    /**
     * Retrieves the list of template zones (cached).
     *
     * @param params - Optional query parameters (page, limit, sortBy, sortOrder, filters).
     * @returns Observable of the template zone list.
     */
    public getAll(params?: BaseQueryParams): Observable<ApiTemplateZone[]> {
        const queryParams = buildQueryParams(params);
        const cacheKey = `getAll-${JSON.stringify(params || {})}`;

        return this._sharedService.getCached(this._cache, cacheKey, () =>
            this._http
                .get<ApiGetAllResponse<ApiTemplateZone> | ApiTemplateZone[]>(this._baseUrl, {
                    params: queryParams,
                })
                .pipe(
                    map((response) =>
                        Array.isArray(response) ? response : (response?.data ?? []),
                    ),
                ),
        );
    }

    /**
     * Retrieves a single template zone by its id (cached).
     *
     * @param id - The template zone id.
     * @returns Observable of the template zone.
     */
    public getTemplateById(id: string): Observable<ApiTemplateZone> {
        const cacheKey = `getById-${id}`;

        return this._sharedService.getCached(this._cache, cacheKey, () =>
            this._http.get<ApiTemplateZone>(`${this._baseUrl}/${id}`),
        );
    }

    /** Clears the template zones cache. */
    public clearCache(): void {
        this._cache.clear();
    }
}
