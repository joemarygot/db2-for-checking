/** Angular imports */
import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { map, Observable, tap } from 'rxjs';

/** Shared imports */
import { BaseQueryParams } from '@shared';
import { buildQueryParams } from '@shared/utils';

/** Interfaces */
import { ApiGetAllResponse, ApiSingleResponse } from '../interfaces';
import { SharedService } from '../shared/shared.service';
import { ApiTemplate, CreateTemplateDto, TemplateCacheType } from './templates.interface';

/**
 * Service responsible for managing reusable screen templates.
 *
 * @description
 * Handles API interactions for the `/api/templates` routes. Reads are cached;
 * use {@link clearCache} to force subsequent reads to re-fetch.
 *
 * @example
 * ```typescript
 * this.templatesService.getAll().subscribe((templates) => { ... });
 * ```
 */
@Injectable({ providedIn: 'root' })
export class TemplatesService {
    /** Inject http instance for api calls. */
    private readonly _http = inject(HttpClient);

    /** Shared service for cache utilities. */
    private readonly _sharedService = inject(SharedService);

    /** Base endpoint for the templates routes. */
    private readonly _baseUrl = '/api/templates';

    /** Internal cache for template queries. */
    private readonly _cache = new Map<string, Observable<TemplateCacheType>>();

    /**
     * Retrieves the paginated, filterable list of screen templates (cached).
     *
     * @param params - Optional query parameters (page, limit, sortBy, sortOrder, filters).
     * @returns Observable of the template list.
     */
    public getAll(params?: BaseQueryParams): Observable<ApiTemplate[]> {
        const queryParams = buildQueryParams(params);
        const cacheKey = `getAll-${JSON.stringify(params || {})}`;

        return this._sharedService.getCached(this._cache, cacheKey, () =>
            this._http
                .get<ApiGetAllResponse<ApiTemplate> | ApiTemplate[]>(this._baseUrl, {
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
     * Retrieves a single template (cached).
     *
     * @param id - The template id.
     * @returns Observable of the template.
     */
    public getById(id: string): Observable<ApiTemplate> {
        return this._sharedService.getCached(this._cache, `template-${id}`, () =>
            this._http
                .get<ApiSingleResponse<ApiTemplate>>(`${this._baseUrl}/${id}`)
                .pipe(map((res) => res.data)),
        );
    }

    /**
     * Creates a template with its zones.
     *
     * @param data - The template payload.
     * @returns Observable of the created template.
     */
    public create(data: CreateTemplateDto): Observable<ApiTemplate> {
        return this._http.post<ApiSingleResponse<ApiTemplate>>(this._baseUrl, data).pipe(
            map((res) => res.data),
            tap(() => this.clearCache()),
        );
    }

    /**
     * Deletes a template.
     *
     * @param id - The template id.
     * @returns Observable that completes once the template is deleted.
     */
    public delete(id: string): Observable<void> {
        return this._http.delete<void>(`${this._baseUrl}/${id}`).pipe(tap(() => this.clearCache()));
    }

    /**
     * Clears the templates cache.
     */
    public clearCache(): void {
        this._cache.clear();
    }
}
