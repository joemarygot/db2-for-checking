/** Angular Imports */
import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import {
    catchError,
    combineLatest,
    debounceTime,
    delay,
    distinctUntilChanged,
    EMPTY,
    map,
    Observable,
    of,
    switchMap,
    tap,
} from 'rxjs';

/** Shared Imports */
import { BaseQueryParams, FilterOperator } from '@shared';
import { buildQueryParams } from '@shared/utils';

/** Local Imports */
import { ChannelApiContent } from '../channels/channel-library.interfaces';
import { ApiGetAllResponse, ApiSingleResponse, PaginatedResponse } from '../interfaces';
import { ApiLicense } from '../licenses/licenses.interfaces';
import { SharedService } from '../shared/shared.service';
import {
    ApiHostAdvertiser,
    ApiHostAnalytics,
    ApiHostLicenseStats,
    ApiHostLocation,
    ApiHostStats,
    CreateHostDto,
    DealerHostsStreamConfig,
    HostAnalyticsParams,
    HostContentsQueryParams,
    HostContentsStreamConfig,
    HostFilterParams,
    HostListQueryParams,
    UpdateHostDto,
} from './hosts.interfaces';

/** Reads and writes host locations, their licenses, contents and stats, with cached lists */
@Injectable({
    providedIn: 'root',
})
export class HostsService {
    /** Http client for API calls */
    private readonly _http = inject(HttpClient);

    /** Shared service for cache utilities */
    private readonly _sharedService = inject(SharedService);

    /** Base endpoint of the hosts routes, proxied by the BFF */
    private readonly _baseUrl: string = '/api/hosts';

    /** Cache for host list queries */
    private readonly _cache = new Map<string, Observable<ApiGetAllResponse<ApiHostLocation>>>();

    /**
     * Retrieves a paginated list of hosts, narrowed by the hosts filter when given (cached).
     *
     * @param params - Optional paging, sort and search parameters; `limit` defaults to 15.
     * @param filters - Optional hosts filter selection, sent as the preset and dealer query params.
     * @returns Observable of paginated host response
     */
    public getAll(
        params?: BaseQueryParams,
        filters?: HostFilterParams,
    ): Observable<ApiGetAllResponse<ApiHostLocation>> {
        const query: HostListQueryParams = {
            ...params,
            limit: params?.limit ?? 15,
            ...(filters?.totalLicenses && { totalLicenses: filters.totalLicenses }),
            ...(filters?.monthAsHost && { monthAsHost: filters.monthAsHost }),
            ...(filters && filters.dealerIds.length > 0 && { dealerIds: filters.dealerIds }),
        };
        const cacheKey = `getAll-${JSON.stringify(query)}`;

        return this._sharedService.getCached(this._cache, cacheKey, () =>
            this._http.get<ApiGetAllResponse<ApiHostLocation>>(this._baseUrl, {
                params: buildQueryParams(query),
            }),
        );
    }

    /**
     * Retrieves a single host by its id.
     *
     * @param id - The UUID of the host location
     * @returns Observable of the host location details
     */
    public getHostById(id: string): Observable<ApiHostLocation> {
        return this._http
            .get<ApiSingleResponse<ApiHostLocation>>(`${this._baseUrl}/${id}`)
            .pipe(map((res) => res.data));
    }

    /**
     * Retrieves paginated hosts owned by a dealer.
     *
     * @param userId - The user id of the dealer
     * @param limit - Page size, overridden by callers that page through the dealer's hosts
     * @param page - 1-based page to fetch
     * @param searchKey - Optional partial match against the host location name
     * @returns Observable of the dealer's paginated hosts
     */
    public getHostsByDealer(
        userId: string,
        limit: number = 25,
        page: number = 1,
        searchKey?: string,
    ): Observable<ApiGetAllResponse<ApiHostLocation>> {
        const filters: Record<string, FilterOperator> = { ownerId: { _eq: userId } };
        if (searchKey) filters['hostLocationName'] = { _ilike: searchKey };

        const queryParams = buildQueryParams({ filters, limit, page });
        return this._http.get<ApiGetAllResponse<ApiHostLocation>>(this._baseUrl, {
            params: queryParams,
        });
    }

    /**
     * Retrieves a dealer's host locations through `dealerId`; uncached so new hosts show.
     *
     * @param dealerId - Owner id of the dealer, sent as the `dealerId` query param
     * @param params - Optional pagination and search parameters
     * @returns Observable of the dealer's paginated host locations
     */
    public getHostsByDealerId(
        dealerId: string,
        params?: BaseQueryParams,
    ): Observable<ApiGetAllResponse<ApiHostLocation>> {
        const queryParams = buildQueryParams(params).set('dealerId', dealerId);

        return this._http.get<ApiGetAllResponse<ApiHostLocation>>(this._baseUrl, {
            params: queryParams,
        });
    }

    /**
     * Creates the stream that feeds a dealer's hosts table, refetching on any input change.
     *
     * @param config - Dealer, search, refresh, filter, paging and sort streams
     * @returns Observable of the dealer's hosts page with the pagination totals
     */
    public getDealerHostsStream(
        config: DealerHostsStreamConfig,
    ): Observable<PaginatedResponse<ApiHostLocation>> {
        const debouncedSearch$ = config.searchTerm$.pipe(
            debounceTime(config.searchDebounceMs ?? 300),
            distinctUntilChanged(),
        );

        return combineLatest([
            config.dealerId$,
            debouncedSearch$,
            config.refreshTrigger$,
            config.filters$,
            config.page$,
            config.limit$,
            config.sort$,
        ]).pipe(
            // Defer emissions to the next tick to avoid NG0100
            delay(0),
            switchMap(([dealerId, searchTerm, , filters, page, limit, sort]) => {
                if (!dealerId) return EMPTY;

                return this.getHostsByDealerId(dealerId, {
                    ...sort,
                    filters,
                    page,
                    limit,
                    fields: config.fields ? [...config.fields] : undefined,
                    search: searchTerm || undefined,
                    searchFields: searchTerm ? config.searchFields.join(',') : undefined,
                } as BaseQueryParams).pipe(
                    map((res): PaginatedResponse<ApiHostLocation> => ({
                        data: res.data,
                        total: res.meta?.pagination?.totalCount ?? res.data.length,
                        page: res.meta?.pagination?.page ?? 1,
                        pageSize: res.meta?.pagination?.limit ?? res.data.length,
                    })),
                    catchError(() =>
                        of<PaginatedResponse<ApiHostLocation>>({
                            data: [],
                            total: 0,
                            page: 1,
                            pageSize: 0,
                        }),
                    ),
                );
            }),
        );
    }

    /**
     * Retrieves the licenses assigned to a host; uncached so Create Screen reloads it on demand.
     *
     * @param hostId - The host location id
     * @param params - Optional pagination, sort and search parameters
     * @returns Observable of the host's paginated licenses
     */
    public getHostLicenses(
        hostId: string,
        params?: BaseQueryParams,
    ): Observable<ApiGetAllResponse<ApiLicense>> {
        return this._http.get<ApiGetAllResponse<ApiLicense>>(
            `${this._baseUrl}/${hostId}/licenses`,
            { params: buildQueryParams(params) },
        );
    }

    /**
     * Proposed. Retrieves the advertisers placed at a host from `GET /api/hosts/:id/advertisers`.
     *
     * @param hostId - The host location id
     * @param params - Optional pagination, sort and search parameters
     * @returns Observable of the host's paginated advertisers
     */
    public getHostAdvertisers(
        hostId: string,
        params?: BaseQueryParams,
    ): Observable<ApiGetAllResponse<ApiHostAdvertiser>> {
        return this._http.get<ApiGetAllResponse<ApiHostAdvertiser>>(
            `${this._baseUrl}/${encodeURIComponent(hostId)}/advertisers`,
            { params: buildQueryParams(params) },
        );
    }

    /**
     * Retrieves the contents assigned to a host; uncached so newly assigned content shows.
     *
     * @param hostId - The host location id
     * @param params - Optional pagination, search and media type parameters
     * @returns Observable of the host's paginated contents
     */
    public getHostContents(
        hostId: string,
        params?: HostContentsQueryParams,
    ): Observable<ApiGetAllResponse<ChannelApiContent>> {
        return this._http.get<ApiGetAllResponse<ChannelApiContent>>(
            `${this._baseUrl}/${encodeURIComponent(hostId)}/contents`,
            { params: buildQueryParams(params) },
        );
    }

    /**
     * Creates the stream that feeds the host Contents grid, refetching on any input change.
     *
     * @param config - Host, search, media type and page streams, page size and search fields
     * @returns Observable of the host's contents page, an empty page when a request fails
     */
    public getHostContentsStream(
        config: HostContentsStreamConfig,
    ): Observable<PaginatedResponse<ChannelApiContent>> {
        return combineLatest([
            config.hostId$,
            config.searchTerm$,
            config.mediaType$,
            config.page$,
        ]).pipe(
            // Defer to the next tick (avoids NG0100); merges a filter change and page reset
            debounceTime(0),
            switchMap(([hostId, searchTerm, mediaType, page]) =>
                this.getHostContents(hostId, {
                    page,
                    limit: config.limit,
                    mediaType: mediaType ?? undefined,
                    search: searchTerm || undefined,
                    searchFields: searchTerm ? [...config.searchFields] : undefined,
                }).pipe(
                    map((res): PaginatedResponse<ChannelApiContent> => ({
                        data: res.data,
                        total: res.meta?.pagination?.totalCount ?? res.data.length,
                        page: res.meta?.pagination?.page ?? page,
                        pageSize: res.meta?.pagination?.limit ?? config.limit,
                    })),
                    catchError(() =>
                        of<PaginatedResponse<ChannelApiContent>>({
                            data: [],
                            total: 0,
                            page,
                            pageSize: config.limit,
                        }),
                    ),
                ),
            ),
        );
    }

    /**
     * Retrieves host statistics (total, active, inactive) grouped by weekly buckets.
     *
     * @returns Observable of host statistics
     */
    public getStats(): Observable<ApiSingleResponse<ApiHostStats>> {
        return this._http.get<ApiSingleResponse<ApiHostStats>>(`${this._baseUrl}/stats`);
    }

    /**
     * Retrieves host growth per month of `year`, plus a weekly breakdown when `month` is given.
     *
     * @param params - `year`, and optionally `month` (1 = January)
     * @returns Observable of the analytics data points
     */
    public getAnalytics(params: HostAnalyticsParams): Observable<ApiHostAnalytics> {
        return this._http
            .get<ApiSingleResponse<ApiHostAnalytics>>(`${this._baseUrl}/analytics`, {
                params: { ...params },
            })
            .pipe(map((res) => res.data));
    }

    /**
     * Retrieves the hosts with the most licenses, highest first (cached).
     *
     * @param limit - How many hosts to return
     * @returns Observable of the top hosts page
     */
    public getTopHosts(limit: number): Observable<ApiGetAllResponse<ApiHostLocation>> {
        const params: BaseQueryParams = {
            sortBy: 'totalLicenses',
            sortOrder: 'DESC',
            page: 1,
            limit,
        };

        return this._sharedService.getCached(this._cache, `getTopHosts-${limit}`, () =>
            this._http.get<ApiGetAllResponse<ApiHostLocation>>(this._baseUrl, {
                params: buildQueryParams(params),
            }),
        );
    }

    /**
     * Retrieves one host's license stats (status counts, usage trend, newly activated).
     *
     * @param id - The host location id
     * @returns Observable of the host's license stats
     */
    public getStatsById(id: string): Observable<ApiHostLicenseStats> {
        return this._http
            .get<ApiSingleResponse<ApiHostLicenseStats>>(`${this._baseUrl}/${id}/stats`)
            .pipe(map((res) => res.data));
    }

    /**
     * Creates a host together with its licenses and screen in a single call.
     *
     * @param data - The combined host, licenses and screen payload
     * @returns Observable of the created host location
     */
    public createHost(data: CreateHostDto): Observable<ApiHostLocation> {
        return this._http.post<ApiSingleResponse<ApiHostLocation>>(this._baseUrl, data).pipe(
            map((res) => res.data),
            tap(() => this.clearCache()),
        );
    }

    /**
     * Partially updates a host location.
     *
     * @param id - The host location id
     * @param data - The fields to change
     * @returns Observable of the updated host location
     */
    public update(id: string, data: UpdateHostDto): Observable<ApiHostLocation> {
        return this._http
            .patch<ApiSingleResponse<ApiHostLocation>>(`${this._baseUrl}/${id}`, data)
            .pipe(
                map((res) => res.data),
                tap(() => this.clearCache()),
            );
    }

    /**
     * Deletes a host location together with its contents.
     *
     * @param id - The host location id
     * @returns Observable that completes once the host is deleted
     */
    public delete(id: string): Observable<void> {
        return this._http.delete<void>(`${this._baseUrl}/${id}`).pipe(tap(() => this.clearCache()));
    }

    /** Clears the host locations cache */
    public clearCache(): void {
        this._cache.clear();
    }
}
