/** Angular Imports */
import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { catchError, map, Observable, of, shareReplay, tap } from 'rxjs';

/** Shared Imports */
import { Logger } from '@shared/utils';

/** Local Imports */
import { ApiSingleResponse } from '../interfaces';
import { ApiSearchBusinessResponse, ApiSerpBusiness } from './serpapi.interfaces';

/**
 * Service for the SerpApi business lookup.
 *
 * @description
 * Wraps the `/api/serpapi/searchbusiness` endpoint that proxies Google search
 * results for a business name (used by the create-host place search). Results
 * are cached per search term to avoid refetching on repeated identical queries.
 *
 * @example
 * this.serpapiService.searchBusiness('Jollibee').subscribe((businesses) => ...);
 */
@Injectable({ providedIn: 'root' })
export class SerpapiService {
    /** Http client for api calls. */
    private readonly _http = inject(HttpClient);

    /**
     * Base endpoint for SerpApi lookups.
     *
     * @remarks
     * BFF proxy path — never hardcode the backend host here.
     */
    private readonly _baseUrl = '/api/serpapi';

    /** Fixed search location — host places are US-only. */
    private readonly _searchLocation = 'United States';

    /** Per-term cache of in-flight/settled business searches. */
    private readonly _cache = new Map<string, Observable<ApiSerpBusiness[]>>();

    /**
     * Searches Google business listings by name.
     *
     * @param business - The business name to search for.
     * @param forceRefresh - When `true`, bypasses the cache and re-fetches from the API.
     * @param excludeHostsFromDealer - Dealer id whose existing hosts are dropped from the
     * results, so a place already hosted by that dealer can't be picked again.
     * @returns Observable of the matched businesses (empty list on error or blank term).
     */
    public searchBusiness(
        business: string,
        forceRefresh = false,
        excludeHostsFromDealer?: string,
    ): Observable<ApiSerpBusiness[]> {
        const normalized = business.trim();
        if (!normalized) return of([]);

        const dealerId = excludeHostsFromDealer?.trim() ?? '';
        const key = `${normalized.toLowerCase()}-${dealerId}`;
        if (forceRefresh) this._cache.delete(key);
        const cached = this._cache.get(key);
        if (cached) return cached;

        const params: Record<string, string> = {
            business: normalized,
            location: this._searchLocation,
        };
        if (dealerId) params['excludeHostsFromDealer'] = dealerId;

        const request = this._http
            .get<ApiSingleResponse<ApiSearchBusinessResponse>>(`${this._baseUrl}/searchbusiness`, {
                params,
            })
            .pipe(
                map((response) => response.data?.google_search ?? []),
                catchError((error: unknown) => {
                    Logger.error('SerpapiService', 'Error searching businesses:', error);
                    return of([] as ApiSerpBusiness[]);
                }),
                tap({ error: () => this._cache.delete(key) }),
                shareReplay(1),
            );

        this._cache.set(key, request);
        return request;
    }

    /**
     * Clears the per-term search cache.
     *
     * @returns {void}
     */
    public clearCache(): void {
        this._cache.clear();
    }
}
