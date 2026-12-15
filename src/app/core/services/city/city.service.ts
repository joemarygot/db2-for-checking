/** Angular Imports */
import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { catchError, map, Observable, of, shareReplay, tap } from 'rxjs';

/** Shared Imports */
import { ApiCity } from '@shared';
import { buildQueryParams, Logger } from '@shared/utils';

/** Core Imports */
import { ApiSingleResponse } from '../interfaces/pagination.interface';
import { ApiCitiesStateData, ApiCitiesStateDataResponse, CitiesPage } from './city.interface';

/**
 * Service for the city/state/region lookup dataset.
 *
 * @description
 * Wraps the `/api/cities-state-data` endpoints used by the city autocompletes
 * (create-user, create-host, edit-dealer). The full list is cached client-side
 * to avoid refetching on every autocomplete open/search.
 *
 * @example
 * this.cityService.searchCity('den').subscribe((cities) => ...);
 */
@Injectable({ providedIn: 'root' })
export class CityService {
    /** Http client for api calls. */
    private readonly _http = inject(HttpClient);

    /**
     * Base endpoint for cities/state lookups.
     *
     * @remarks
     * The backend uses `/api/cities-state-data` for the city/state/region dataset.
     */
    private readonly _baseEndpoint = '/api/cities-state-data';

    /** Cached full dataset, shared across autocomplete searches/clicks. */
    private _citiesCache$?: Observable<ApiCity[]>;

    /**
     * Cached unfiltered first pages, keyed by page size.
     *
     * @remarks Every city autocomplete fetches this same page when it opens, so caching it keeps
     * reopening a modal free. Keyed by `limit` because callers use different page sizes.
     */
    private readonly _firstPageCache = new Map<number, Observable<CitiesPage>>();

    /**
     * Retrieves the full, alphabetically-sorted city list (cached).
     *
     * @returns Observable of the mapped city list.
     */
    public getCities(): Observable<ApiCity[]> {
        if (!this._citiesCache$) {
            const params = buildQueryParams({ sortBy: 'city', sortOrder: 'asc', limit: 10000 });

            this._citiesCache$ = this._http
                .get<ApiCitiesStateDataResponse | ApiCitiesStateData[]>(this._baseEndpoint, {
                    params,
                })
                .pipe(
                    map((response) => this.extractRows(response).map((r) => this.mapToApiCity(r))),
                    catchError((error: unknown) => {
                        Logger.error(
                            'CityService',
                            'Error fetching /api/cities-state-data:',
                            error,
                        );
                        return of([] as ApiCity[]);
                    }),
                    shareReplay(1),
                );
        }

        return this._citiesCache$;
    }

    /**
     * Retrieves a single page of cities along with whether more pages follow.
     *
     * @remarks
     * Backs the infinite-scroll City autocomplete. The unfiltered first page is cached per page
     * size, since every autocomplete requests exactly that page on open and the city/state/region
     * dataset is static reference data — the same rationale as {@link getCities}. Searches and
     * pages 2+ stay uncached: search keys are unbounded, and later pages are only ever fetched
     * once per scroll session anyway.
     *
     * @param page - 1-based page number.
     * @param limit - Page size.
     * @param search - Optional partial city name; bypasses the cache when present.
     * @returns Observable of the page's cities plus the `hasNextPage` flag.
     */
    public getCitiesPage(page: number, limit: number, search?: string): Observable<CitiesPage> {
        const term = search?.trim();

        if (!term && page === 1) {
            const cached = this._firstPageCache.get(limit);
            if (cached) {
                return cached;
            }
            const request$ = this.fetchCitiesPage(page, limit, term).pipe(
                // A failed fetch resolves to an empty page; evict it so the next open retries
                // rather than replaying "no cities" for the rest of the session.
                tap((result) => {
                    if (result.cities.length === 0) {
                        this._firstPageCache.delete(limit);
                    }
                }),
                shareReplay(1),
            );
            this._firstPageCache.set(limit, request$);
            return request$;
        }

        return this.fetchCitiesPage(page, limit, term);
    }

    /**
     * Fetches one page of cities from the API.
     *
     * @param page - 1-based page number.
     * @param limit - Page size.
     * @param term - Trimmed search term, or falsy for the unfiltered list.
     * @returns Observable of the page's cities plus the `hasNextPage` flag.
     */
    private fetchCitiesPage(page: number, limit: number, term?: string): Observable<CitiesPage> {
        const params = buildQueryParams({
            sortBy: 'city',
            sortOrder: 'asc',
            page,
            limit,
            ...(term ? { filters: { city: { _ilike: term } } } : {}),
        });

        return this._http
            .get<ApiCitiesStateDataResponse | ApiCitiesStateData[]>(this._baseEndpoint, { params })
            .pipe(
                map((response) => ({
                    cities: this.extractRows(response).map((r) => ({
                        ...this.mapToApiCity(r),
                        id: r.id,
                    })),
                    hasNextPage: Array.isArray(response)
                        ? false
                        : (response?.meta?.pagination?.hasNextPage ?? false),
                })),
                catchError((error: unknown) => {
                    Logger.error('CityService', 'Error fetching cities page:', error);
                    return of({ cities: [] as (ApiCity & { id: number })[], hasNextPage: false });
                }),
            );
    }

    /**
     * Searches cities by name, falling back to the full list when the term is empty.
     *
     * @param search - Partial city name to match.
     * @returns Observable of the matched cities.
     */
    public searchCity(search: string): Observable<ApiCity[]> {
        const normalizedSearch = search.trim().toLowerCase();
        if (!normalizedSearch) return this.getCities();

        const params = buildQueryParams({
            filters: { city: { _ilike: normalizedSearch } },
            sortBy: 'city',
            sortOrder: 'asc',
            limit: 10000,
        });

        return this._http
            .get<ApiCitiesStateDataResponse | ApiCitiesStateData[]>(this._baseEndpoint, { params })
            .pipe(
                map((response) => this.extractRows(response).map((r) => this.mapToApiCity(r))),
                catchError((error: unknown) => {
                    Logger.error('CityService', 'Error searching /api/cities-state-data:', error);
                    return of([] as ApiCity[]);
                }),
            );
    }

    /**
     * Finds the dataset record for a city given its name and 2-letter state code.
     *
     * @remarks
     * Backs the location auto-fill: a Places address (`"…, Oxnard, CA 93036"`) yields a
     * city name + state code, which are matched here (case-insensitively) against the
     * dataset's `city` and `abbreviation` to recover the canonical state name and region.
     *
     * @param city - The city name parsed from the address (e.g. `Oxnard`).
     * @param state - The 2-letter state code parsed from the address (e.g. `CA`).
     * @returns Observable of the first matching city, or `null` when none matches.
     */
    public findCityByNameAndState(city: string, state: string): Observable<ApiCity | null> {
        const cityName = city.trim();
        const stateCode = state.trim();
        if (!cityName || !stateCode) return of(null);

        const params = buildQueryParams({
            filters: { city: { _ilike: cityName }, abbreviation: { _ilike: stateCode } },
            limit: 1,
        });

        return this._http
            .get<ApiCitiesStateDataResponse | ApiCitiesStateData[]>(this._baseEndpoint, { params })
            .pipe(
                map((response) => {
                    const row = this.extractRows(response)[0];
                    return row ? this.mapToApiCity(row) : null;
                }),
                catchError((error: unknown) => {
                    Logger.error('CityService', 'Error finding city by name/state:', error);
                    return of(null);
                }),
            );
    }

    /**
     * Retrieves a single city/state record by id.
     *
     * @param id - The dataset record id.
     * @returns Observable of the mapped city.
     */
    public getCityById(id: number | string): Observable<ApiCity> {
        return this._http
            .get<ApiSingleResponse<ApiCitiesStateData>>(`${this._baseEndpoint}/${id}`)
            .pipe(map((response) => this.mapToApiCity(response.data)));
    }

    /**
     * Normalizes the list response to a row array, tolerating both a bare array
     * and the `{ data: [...] }` pagination wrapper.
     *
     * @param response - The raw list response.
     * @returns The dataset rows.
     */
    private extractRows(
        response: ApiCitiesStateDataResponse | ApiCitiesStateData[],
    ): ApiCitiesStateData[] {
        return Array.isArray(response) ? response : (response?.data ?? []);
    }

    /**
     * Maps a raw dataset record to the UI city shape.
     *
     * @param record - The raw cities-state-data record.
     * @returns The mapped {@link ApiCity}.
     */
    private mapToApiCity(record: ApiCitiesStateData): ApiCity {
        return {
            city: record.city,
            country: record.country,
            state: record.state,
            abbreviation: record.abbreviation,
            // The dataset endpoint example doesn't include `zipCode`; keep it empty for now.
            zipCode: '',
            region: record.region,
        };
    }
}
