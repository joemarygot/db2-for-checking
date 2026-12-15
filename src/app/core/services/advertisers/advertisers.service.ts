/** Angular Imports */
import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { map, Observable } from 'rxjs';

/** Shared Imports */
import { BaseQueryParams, FilterOperator } from '@shared';
import { buildQueryParams } from '@shared/utils';

/** Core Imports */
import { ApiGetAllResponse, ApiSingleResponse } from '../interfaces';
import {
    AdvertiserAnalyticsQueryParams,
    AdvertiserProfileParams,
    AdvertiserProofReportDto,
    AdvertiserProspectRequestDto,
    ApiAdvertiser,
    ApiAdvertiserAnalytics,
    ApiAdvertiserDetail,
    ApiAdvertiserLocation,
    ApiAdvertiserProfile,
    ApiAdvertiserProofReport,
    CreateAdvertiserDto,
    UpdateAdvertiserDto,
} from './advertisers.interface';

/**
 * Service for looking up advertisers.
 *
 * @description
 * Wraps the `/api/advertisers` routes behind the BFF proxy.
 *
 * @example
 * ```typescript
 * this.advertisersService.getByDealerId(dealerId, { limit: 30 }).subscribe((res) => {
 *  const advertisers = res.data;
 * });
 * ```
 */

/**
 * Service for managing advertiser locations.
 *
 * @description
 * Provides methods for fetching advertiser locations, routed through the BFF proxy.
 */
@Injectable({
    providedIn: 'root',
})
export class AdvertisersService {
    /**
     * Angular HTTP client for API communication.
     */
    private readonly _http = inject(HttpClient);

    /**
     * Base URL for the advertisers API endpoints.
     * Routed through the BFF proxy in `server.ts`.
     */
    private readonly _baseUrl: string = '/api/advertisers';

    /** Base URL for the dealer-scoped routes, e.g. a dealer's advertisers (BFF proxy) */
    private readonly _dealersUrl: string = '/api/dealers';

    /**
     * Retrieves expected vs actual ad plays and the category shares of the advertisers.
     *
     * @param params - Year, optional month and optional dealer.
     * @returns Observable of the analytics.
     */
    public getAnalytics(
        params: AdvertiserAnalyticsQueryParams,
    ): Observable<ApiAdvertiserAnalytics> {
        return this._http
            .get<ApiSingleResponse<ApiAdvertiserAnalytics>>(`${this._baseUrl}/analytics`, {
                params: buildQueryParams(params),
            })
            .pipe(map((res) => res.data));
    }

    /**
     * Retrieves advertiser locations placed under a specific host location.
     *
     * @param hostLocationId - The host location id the advertisers belong to
     * @param limit - Page size
     * @param page - 1-based page to fetch
     * @param searchKey - Optional partial match against the advertiser location name
     */
    public getAdvertisersByHost(
        hostLocationId: string,
        limit = 25,
        page = 1,
        searchKey?: string,
    ): Observable<ApiGetAllResponse<ApiAdvertiserLocation>> {
        const filters: Record<string, FilterOperator> = {
            hostLocationId: { _eq: hostLocationId },
        };
        if (searchKey) filters['advertiserLocationName'] = { _ilike: searchKey };

        const queryParams = buildQueryParams({ filters, limit, page });
        return this._http.get<ApiGetAllResponse<ApiAdvertiserLocation>>(this._baseUrl, {
            params: queryParams,
        });
    }

    /**
     * Retrieves a single advertiser from `GET /api/advertisers/:id`.
     *
     * @param advertiserId - The advertiser id, e.g. the `advertiserId` a folder stores
     * @returns Observable of the advertiser, its business details under `clientInformation`
     */
    public getById(advertiserId: string): Observable<ApiAdvertiserDetail> {
        return this._http
            .get<ApiSingleResponse<ApiAdvertiserDetail>>(`${this._baseUrl}/${advertiserId}`)
            .pipe(map((res) => res.data));
    }

    /**
     * Retrieves the advertisers belonging to a dealer.
     *
     * @remarks
     * Deliberately uncached — the dealer selection dropdowns re-query on every
     * keystroke and have to reflect advertisers added during the session.
     *
     * @param dealerId - Owner id of the dealer, sent as the `dealerId` query param
     * @param params - Optional pagination and search parameters
     * @returns Observable of the dealer's paginated advertisers
     */
    public getByDealerId(
        dealerId: string,
        params?: BaseQueryParams,
    ): Observable<ApiGetAllResponse<ApiAdvertiser>> {
        const queryParams = buildQueryParams(params).set('dealerId', dealerId);

        return this._http.get<ApiGetAllResponse<ApiAdvertiser>>(this._baseUrl, {
            params: queryParams,
        });
    }

    /**
     * Retrieves the advertiser clients of a dealer from `GET /api/dealers/:id/advertisers` —
     * paginated, sortable, and searchable via `search` / `searchFields`.
     *
     * @remarks
     * Uncached for the same reason as {@link getByDealerId}: autocompletes re-query per
     * keystroke and must see advertisers added during the session. Newest first unless the
     * caller sorts otherwise.
     *
     * @param dealerId - UUID of the dealer user
     * @param params - Optional pagination, sorting, filtering and search parameters
     * @returns Observable of the dealer's paginated advertisers
     */
    public getDealerAdvertisers(
        dealerId: string,
        params?: BaseQueryParams,
    ): Observable<ApiGetAllResponse<ApiAdvertiser>> {
        const queryParams = buildQueryParams({
            sortBy: 'createdAt',
            sortOrder: 'DESC',
            ...params,
        });

        return this._http.get<ApiGetAllResponse<ApiAdvertiser>>(
            `${this._dealersUrl}/${dealerId}/advertisers`,
            { params: queryParams },
        );
    }

    /**
     * Lists advertisers with their book-of-business fields, uncached.
     *
     * @param params - Pagination, sorting and search parameters.
     * @returns The paginated advertisers.
     */
    public getAll(params?: BaseQueryParams): Observable<ApiGetAllResponse<ApiAdvertiser>> {
        return this._http.get<ApiGetAllResponse<ApiAdvertiser>>(this._baseUrl, {
            params: buildQueryParams(params),
        });
    }

    /**
     * Loads everything the advertiser profile page shows.
     *
     * @param advertiserId - Advertiser id.
     * @param params - Plays period; month to date when omitted.
     * @returns The profile.
     */
    public getProfile(
        advertiserId: string,
        params: AdvertiserProfileParams = {},
    ): Observable<ApiAdvertiserProfile> {
        return this._http
            .get<ApiSingleResponse<ApiAdvertiserProfile>>(
                `${this._baseUrl}/${advertiserId}/profile`,
                { params: { ...params } },
            )
            .pipe(map((res) => res.data));
    }

    /**
     * Creates an advertiser.
     *
     * @param body - New advertiser details.
     * @returns The created advertiser.
     */
    public create(body: CreateAdvertiserDto): Observable<ApiAdvertiser> {
        return this._http
            .post<ApiSingleResponse<ApiAdvertiser>>(this._baseUrl, body)
            .pipe(map((res) => res.data));
    }

    /**
     * Updates an advertiser.
     *
     * @param advertiserId - Advertiser id.
     * @param body - Changed fields.
     * @returns The updated advertiser.
     */
    public update(advertiserId: string, body: UpdateAdvertiserDto): Observable<ApiAdvertiser> {
        return this._http
            .patch<ApiSingleResponse<ApiAdvertiser>>(`${this._baseUrl}/${advertiserId}`, body)
            .pipe(map((res) => res.data));
    }

    /**
     * Deletes an advertiser.
     *
     * @param advertiserId - Advertiser id.
     * @returns Completion.
     */
    public delete(advertiserId: string): Observable<void> {
        return this._http.delete<void>(`${this._baseUrl}/${advertiserId}`);
    }

    /**
     * Restores the value an ad replaced.
     *
     * @param advertiserId - Advertiser id.
     * @param changeId - History entry to undo.
     * @returns Completion.
     */
    public restoreChange(advertiserId: string, changeId: string): Observable<void> {
        return this._http.post<void>(
            `${this._baseUrl}/${advertiserId}/history/${changeId}/restore`,
            {},
        );
    }

    /**
     * Generates the proof-of-play report of an advertiser.
     *
     * @param advertiserId - Advertiser id.
     * @param body - Days the report covers.
     * @returns Everything the report shows.
     */
    public generateProofReport(
        advertiserId: string,
        body: AdvertiserProofReportDto,
    ): Observable<ApiAdvertiserProofReport> {
        return this._http
            .post<ApiSingleResponse<ApiAdvertiserProofReport>>(
                `${this._baseUrl}/${advertiserId}/proof-report`,
                body,
            )
            .pipe(map((res) => res.data));
    }

    /**
     * Asks the marketing team to run an advertiser through the Prospect Analyzer.
     *
     * @param advertiserId - Advertiser id.
     * @param body - Note for marketing.
     * @returns Completion.
     */
    public requestProspectAnalysis(
        advertiserId: string,
        body: AdvertiserProspectRequestDto,
    ): Observable<void> {
        return this._http.post<void>(`${this._baseUrl}/${advertiserId}/prospect-requests`, body);
    }
}
