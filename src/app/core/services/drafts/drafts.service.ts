/** Angular imports */
import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { map, Observable, tap } from 'rxjs';

/** Shared imports */
import { BaseQueryParams } from '@shared';
import { buildQueryParams } from '@shared/utils';

/** Interfaces */
import { ApiGetAllResponse, ApiSingleResponse } from '../interfaces/pagination.interface';
import { SharedService } from '../shared/shared.service';
import {
    ApiDraft,
    ApiDraftType,
    CreateDraftsDto,
    DraftCacheType,
    UpdateDraftsDto,
} from './drafts.interfaces';

/**
 * Service responsible for managing drafts.
 *
 * @description
 * Handles CRUD for the `/api/drafts` routes. Reads are cached; mutations clear the cache.
 *
 * @example
 * ```typescript
 * this.draftsService.create({ name, draftTypeId, data, ownerId }).subscribe((draft) => { ... });
 * ```
 */
@Injectable({ providedIn: 'root' })
export class DraftsService {
    /** Http client for api calls. */
    private readonly _http = inject(HttpClient);

    /** Shared service for cache utilities. */
    private readonly _sharedService = inject(SharedService);

    /** Base endpoint for the drafts routes. */
    private readonly _baseUrl = '/api/drafts';

    /** Base endpoint for the draft-types route. */
    private readonly _draftTypesUrl = '/api/draft-types';

    /** Internal cache for draft queries. */
    private readonly _cache = new Map<string, Observable<DraftCacheType>>();

    /**
     * Retrieves the list of draft types (cached).
     *
     * @param params - Optional query parameters (page, limit, sortBy, sortOrder, filters).
     * @returns Observable of the draft-type list.
     */
    public getDraftTypes(params?: BaseQueryParams): Observable<ApiDraftType[]> {
        const queryParams = buildQueryParams(params);
        const cacheKey = `draft-types-${JSON.stringify(params || {})}`;

        return this._sharedService.getCached(this._cache, cacheKey, () =>
            this._http
                .get<
                    ApiGetAllResponse<ApiDraftType> | ApiDraftType[]
                >(this._draftTypesUrl, { params: queryParams })
                .pipe(map((response) => (Array.isArray(response) ? response : (response?.data ?? [])))),
        );
    }

    /**
     * Retrieves the paginated, filterable list of drafts (cached).
     *
     * @param params - Optional query parameters (page, limit, sortBy, sortOrder, filters).
     * @returns Observable of the draft list.
     */
    public getAll(params?: BaseQueryParams): Observable<ApiDraft[]> {
        const queryParams = buildQueryParams(params);
        const cacheKey = `getAll-${JSON.stringify(params || {})}`;

        return this._sharedService.getCached(this._cache, cacheKey, () =>
            this._http
                .get<ApiGetAllResponse<ApiDraft> | ApiDraft[]>(this._baseUrl, { params: queryParams })
                .pipe(map((response) => (Array.isArray(response) ? response : (response?.data ?? [])))),
        );
    }

    /**
     * Retrieves a single draft by id (cached).
     *
     * @param id - Draft id.
     * @returns Observable of the draft.
     */
    public getById(id: string): Observable<ApiDraft> {
        return this._sharedService.getCached(this._cache, `draft-${id}`, () =>
            this._http
                .get<ApiSingleResponse<ApiDraft> | ApiDraft>(`${this._baseUrl}/${id}`)
                .pipe(map((response) => this.unwrap(response))),
        );
    }

    /**
     * Creates a new draft.
     *
     * @param dto - The draft to create.
     * @returns Observable of the created draft.
     */
    public create(dto: CreateDraftsDto): Observable<ApiDraft> {
        return this._http
            .post<ApiSingleResponse<ApiDraft> | ApiDraft>(this._baseUrl, dto)
            .pipe(
                map((response) => this.unwrap(response)),
                tap(() => this.clearCache()),
            );
    }

    /**
     * Updates an existing draft.
     *
     * @param id - Draft id.
     * @param dto - Fields to update.
     * @returns Observable of the updated draft.
     */
    public update(id: string, dto: UpdateDraftsDto): Observable<ApiDraft> {
        return this._http
            .patch<ApiSingleResponse<ApiDraft> | ApiDraft>(`${this._baseUrl}/${id}`, dto)
            .pipe(
                map((response) => this.unwrap(response)),
                tap(() => this.clearCache(id)),
            );
    }

    /**
     * Deletes a draft by id.
     *
     * @param id - Draft id.
     * @returns Observable of the delete response.
     */
    public delete(id: string): Observable<unknown> {
        return this._http
            .delete<unknown>(`${this._baseUrl}/${id}`)
            .pipe(tap(() => this.clearCache(id)));
    }

    /**
     * Clears the draft cache.
     *
     * @param id - When provided, clears only the entry for that draft id (and list caches).
     * @returns {void}
     */
    public clearCache(id?: string): void {
        if (!id) {
            this._cache.clear();
            return;
        }
        for (const key of this._cache.keys()) {
            if (key.endsWith(`-${id}`) || key.startsWith('getAll-')) {
                this._cache.delete(key);
            }
        }
    }

    /**
     * Unwraps a single-draft response, tolerating both the `{ data }` wrapper and a bare object.
     *
     * @remarks
     * Discriminates on `draftId` (present only on the bare record) since `ApiDraft` also has
     * its own `data` field, which would defeat a `'data' in response` check.
     *
     * @param response - The raw single response.
     * @returns The draft record.
     */
    private unwrap(response: ApiSingleResponse<ApiDraft> | ApiDraft): ApiDraft {
        return 'draftId' in response ? response : response.data;
    }
}
