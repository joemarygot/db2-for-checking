/** Angular imports */
import { HttpClient, HttpResponse } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { catchError, delay, map, Observable, of, switchMap, tap } from 'rxjs';

/** Local imports */

import { BaseQueryParams, ClientTypeCode } from '@shared';
import { buildQueryParams, Logger } from '@shared/utils';

/** Interfaces */
import { UiDealersAutocomplete } from '@features/users/interfaces';
import { ExportParams } from '../export/export.interface';
import { ApiClientType } from '../interfaces';
import { ApiGetAllResponse, ApiSingleResponse } from '../interfaces/pagination.interface';
import { ApiPlaylist } from '../playlists/playlists.interface';
import { SharedService } from '../shared/shared.service';
import {
    ApiDealer,
    ApiDealerHost,
    ApiDealerInformation,
    ApiDealerLicense,
    ApiDealerListResponse,
    ApiDealerNew,
    ApiDealerRiskStat,
    ApiDealerSetupProgressStat,
    ApiDealerStats,
    DealerCacheType,
    DealerLicenseQueryParams,
    DealerPatchBody,
    DealerPatchClientInformationBody,
    DealerStats,
} from './dealer.interface';

/**
 * Service responsible for managing dealer and advertiser information.
 *
 * @description
 * Handles API interactions for client information, host-dealer ownerships,
 * and client type resolutions. Implements caching for expensive paginated queries.
 */
@Injectable({
    providedIn: 'root',
})
export class DealerService {
    /**
     * Inject http instance for api calls
     */
    private _http = inject(HttpClient);
    /**
     * Shared service for common utilities.
     */
    private readonly _sharedService = inject(SharedService);

    /** Base endpoint for the dealers routes */
    private _baseDealerEndpoint = '/api/dealers';

    /** Base endpoint for users routes */
    private _baseUersEndpont = '/api/users';

    /**
     * Base endpoint for dealer host routes
     */
    private _baseDealerHostEndpoint = '/api/host-dealer-ownerships';

    /**
     * Base endpoint for the client-types routes
     */
    private _baseClientTypeEndpoint = '/api/client-types';

    /**
     * Base endpoint for the user-client-assignments routes
     */
    private _baseClientAssignmentsEndpoint = '/api/user-client-assignments';

    /**
     * Base endpoint for the advertisers routes
     */
    private _baseAdvertisersEndpoint = '/api/advertisers';

    /** Endpoint for getting dealer statistics */
    private _baseDealerStatsEndpoint = '/api/dealers/stats';

    /** Endpoint for getting dealer setup progress statistics */
    private _baseDealerSetupProgressStatsEndpoint = '/api/dealers/setup-progress-stats';

    /** Endpoint for getting dealer license risk statistics */
    private _baseDealerRiskStatsEndpoint = '/api/dealers/risk-stats';

    /** Endpoint for getting dealer information */
    private _baseDealerInformationEndpoint = '/api/dealers';

    /**
     * Internal cache for dealer queries.
     */
    private readonly _cache = new Map<string, Observable<DealerCacheType>>();

    /**
     * Retrieves the clientType data for the provided client type.
     * Used to retrieve client-information records for dealers ONLY
     *
     * @param clientType - The client type to retrieve the clientType data for
     *
     * @returns The clientType data which contains the clientTypeId which you can use to filter users based on this id
     *
     * @example
     * ```typescript
     * this.dealerService.getClientType(ClientTypeCode.DEALER).subscribe((res) => {
     *  const clientTypeId = res.data[0].clientTypeId;
     * });
     * ```
     */
    public getClientType(clientType: ClientTypeCode): Observable<ApiGetAllResponse<ApiClientType>> {
        return this._http.get<ApiGetAllResponse<ApiClientType>>(
            `${this._baseClientTypeEndpoint}?filters={"clientTypeCode": {"_eq": "${clientType}"}}`,
        );
    }

    /**
     * Retrieves paginated list of dealers
     *
     * @param params Query parameters for pagination and filtering
     *
     * @returns Observable of paginated list of dealers
     */
    public getAll(params?: BaseQueryParams): Observable<ApiGetAllResponse<ApiDealerInformation>> {
        const queryParams = buildQueryParams(params);
        const cacheKey = `getAll-${JSON.stringify(params || {})}`;

        return this._sharedService.getCached(this._cache, cacheKey, () =>
            this._http.get<ApiGetAllResponse<ApiDealerInformation>>(
                `${this._baseDealerInformationEndpoint}`,
                {
                    params: queryParams,
                },
            ),
        );
    }

    /**
     * Searches for dealers based on a partial or complete match of their alias or business name.
     *
     * @param {string} searchKey - Either the dealer alias, or dealer business name
     * @returns {Observable<ApiGetAllResponse<ApiDealerInformation>>} An observable emitting the API response containing the matched dealers.
     */
    public searchDealers(searchKey: string): Observable<ApiGetAllResponse<ApiDealerInformation>> {
        const queryParams = buildQueryParams({
            searchFields: ['clientInformation.alias', 'clientInformation.businessName'],
            search: searchKey,
        });

        return this._http.get<ApiGetAllResponse<ApiDealerInformation>>(this._baseDealerEndpoint, {
            params: queryParams,
        });
    }

    /**
     * [UPDATED - TOBECHANGED] Retrieves paginated list of dealers
     *
     *  [UPDATE]: This will be the new getAll() method, please update your method calls to use this one
     *  Also update your  `mapDataToUi` to match the structure of the `ApiDealerNew` interface
     *  as the `ApiDealer` interface will be removed soon.
     *
     * @param params Query parameters for pagination and filtering
     */
    public getAllReplacement(
        params?: BaseQueryParams,
    ): Observable<ApiGetAllResponse<ApiDealerInformation>> {
        const queryParams = buildQueryParams(params);
        return this._http.get<ApiGetAllResponse<ApiDealerInformation>>(this._baseDealerEndpoint, {
            params: queryParams,
        });
    }

    /**
     * Retrieves email based on user userId
     * Compare against the user.userId column
     *
     * @remarks `GET /api/users/:id` returns the user scalars **flat** (`userId`, `firstName`, …)
     * with `clientInformation` alongside them — it does not nest the account under `user` the way
     * `GET /api/dealers` does. Read it through `mapDealerToEditHydration`, which resolves both
     * shapes, rather than reaching for `res.data.user`.
     *
     * @remarks Cached, so reopening the edit modal for a dealer replays the record instead of
     * refetching it. Every mutation on this service calls {@link clearCache}, so an edit or delete
     * drops the entry.
     *
     * @param userId - The user id of the dealer
     *
     * @returns Observable of dealer information
     */
    public getDealerByUserId(userId: string): Observable<ApiSingleResponse<ApiDealerInformation>> {
        return this._sharedService.getCached(this._cache, `dealer-user-${userId}`, () =>
            this._http.get<ApiSingleResponse<ApiDealerInformation>>(
                `${this._baseUersEndpont}/${userId}`,
            ),
        );
    }

    /**
     * Retrieves a single dealer by ID (cached).
     *
     * @param id - Dealer ID
     * @returns Observable of the dealer data
     */
    public getDealerById(id: string): Observable<ApiDealerInformation> {
        return this._sharedService.getCached(this._cache, `dealer-${id}`, () =>
            this._http
                .get<ApiSingleResponse<ApiDealerInformation>>(`${this._baseDealerEndpoint}/${id}`)
                .pipe(map((res) => res.data)),
        );
    }

    /**
     * Retrieves the licenses owned by a specific dealer.
     *
     * @remarks
     * `GET /api/dealers/:id/licenses` answers with the standard `{ data, meta }` envelope, so
     * `meta.pagination.totalCount` is the dealer's full license count — not the length of `data`,
     * which `limit` caps. A bare array response is normalized into the same envelope with a
     * single-page `meta` derived from the payload, so callers can read `meta.pagination`
     * unconditionally.
     *
     * @remarks
     * Deliberately **not** cached, unlike the other reads on this service. The single-dealer
     * Licenses table drives sorting and paging through `params`, so a cache keyed on them replays
     * the first response for every combination the user returns to: toggling a column back to a
     * direction already visited would stop reaching the API entirely, and a row edited in place
     * (alias, install date) would reappear with its old value. `getCached` also replays
     * *synchronously*, which collapses the caller's loading flag inside a single tick and leaves
     * the table's show-more spinner with no transition to observe.
     *
     * @param id - Dealer id (same id used in `/api/dealers/:id`).
     * @param params - Optional query params for pagination, sorting, filtering, search and the
     * `orderByLicenseStatus` grouping. Filters take plain equality here, not the `_eq` operator
     * form — e.g. `{ filters: { state: 'unassigned' } }` to list only unassigned licenses.
     * @returns Observable of the dealer's licenses with their pagination meta.
     */
    public getDealerLicenses(
        id: string,
        params?: DealerLicenseQueryParams,
    ): Observable<ApiGetAllResponse<ApiDealerLicense>> {
        const queryParams = buildQueryParams(params);

        return this._http
            .get<ApiDealerLicense[] | ApiGetAllResponse<ApiDealerLicense>>(
                `${this._baseDealerEndpoint}/${id}/licenses`,
                { params: queryParams },
            )
            .pipe(map((res) => this.normalizePagedResponse(res, params)));
    }

    /**
     * Normalizes a dealer sub-resource response into the `{ data, meta }` envelope.
     *
     * @remarks A bare array carries no counts, so the synthesized `meta` describes a single page
     * holding every row returned. That keeps `totalCount` honest for the array shape rather than
     * reporting a total the response never claimed.
     *
     * @param res - Raw response, either the envelope or a bare array.
     * @param params - Query params the request was made with, used for the fallback page size.
     * @returns The response as a paginated envelope.
     */
    private normalizePagedResponse<T>(
        res: T[] | ApiGetAllResponse<T>,
        params?: BaseQueryParams,
    ): ApiGetAllResponse<T> {
        if (!Array.isArray(res)) {
            return { ...res, data: res?.data ?? [] };
        }
        return {
            data: res,
            meta: {
                timestamp: '',
                statusCode: 200,
                pagination: {
                    totalCount: res.length,
                    page: params?.page ?? 1,
                    limit: params?.limit ?? res.length,
                    totalPages: 1,
                    hasNextPage: false,
                    hasPreviousPage: false,
                },
            },
        };
    }

    /**
     * Retrieves the playlists owned by a specific dealer (cached).
     *
     * @remarks
     * `GET /api/dealers/:id/playlists` returns either a bare array or the paginated
     * envelope; both shapes are normalized to `{ data, meta }` so callers can page
     * uniformly (see {@link normalizePagedResponse} for the array shape's synthesized meta).
     *
     * @param id - Dealer id (same id used in `/api/dealers/:id`).
     * @param params - Optional query params for pagination, sorting, filtering and search.
     * @returns Observable of the dealer's playlists with their pagination meta.
     */
    public getDealerPlaylists(
        id: string,
        params?: BaseQueryParams,
    ): Observable<ApiGetAllResponse<ApiPlaylist>> {
        const queryParams = buildQueryParams(params);
        const cacheKey = `dealer-playlists-${id}-${JSON.stringify(params || {})}`;

        return this._sharedService.getCached(this._cache, cacheKey, () =>
            this._http
                .get<ApiPlaylist[] | ApiGetAllResponse<ApiPlaylist>>(
                    `${this._baseDealerEndpoint}/${id}/playlists`,
                    { params: queryParams },
                )
                .pipe(map((res) => this.normalizePagedResponse(res, params))),
        );
    }

    /**
     * Clears the dealer/advertiser cache.
     */
    public clearCache(): void {
        this._cache.clear();
    }

    /**
     * Retrieves a paginated list of hosts for a specific dealer.
     *
     * @description
     * Fetches ownership records from the host-dealer-ownerships endpoint using
     * the provided query parameters for filtering.
     *
     * @param params - Query parameters for pagination and filtering.
     * @returns Observable of paginated host-dealer ownership list.
     */
    public getDealerHosts(params?: BaseQueryParams): Observable<ApiGetAllResponse<ApiDealerHost>> {
        const queryParams = buildQueryParams(params);

        return this._http.get<ApiGetAllResponse<ApiDealerHost>>(`${this._baseDealerHostEndpoint}`, {
            params: queryParams,
        });
    }

    /**
     * Retrieves paginated list of advertisers
     *
     * @param params Query parameters for pagination and filtering
     *
     * @returns Observable of paginated list of advertisers
     */
    public getDealerAdvertisers(
        params?: BaseQueryParams,
    ): Observable<ApiGetAllResponse<ApiDealer>> {
        const queryParams = buildQueryParams(params);
        return this._http.get<ApiGetAllResponse<ApiDealer>>(
            `${this._baseClientAssignmentsEndpoint}`,
            {
                params: queryParams,
            },
        );
    }

    /**
     * Assign eealer to a dealer admin
     *
     * @param dealerIds - The newly selected dealer Ids to assign to a dealer admin
     * @param dealerAdminId - The dealer admin id to assign the dealers to
     * @returns
     */
    public assignDealerToDealerAdmin(
        dealerIds: string[],
        dealerAdminId: string,
    ): Observable<ApiSingleResponse<ApiDealer>> {
        return this._http.post<ApiSingleResponse<ApiDealer>>(
            `${this._baseClientAssignmentsEndpoint}`,
            {
                dealerIds,
                dealerAdminId,
            },
        );
    }

    /**
     * Search advertisers based on the given search key
     * Improve comment later
     *
     * @param searchKey
     * @param limit - Optional page size for the lookup
     * @returns
     */
    public searchAdvertisers(searchKey: string, limit?: number): Observable<any> {
        const queryParams = buildQueryParams({
            search: searchKey,
            limit,
        });
        return this._http.get<any>(`${this._baseAdvertisersEndpoint}`, {
            params: queryParams,
        });
    }

    // Temporary
    public search(searchKey: string): Observable<Partial<UiDealersAutocomplete>[]> {
        return of(
            [
                { dealerId: 'dealer1', dealerName: 'Dealer 1' },
                { dealerId: 'dealer2', dealerName: 'Dealer 2' },
                { dealerId: 'dealer3', dealerName: 'Dealer 3' },
            ].filter((d) => d.dealerId.toLowerCase().includes(searchKey.toLowerCase())),
        ).pipe(delay(1000));
    }

    // Temporary, fetch dealers by user id (Dealer Admin & Super Admin only)
    public getByUserId(userId: string): Observable<Partial<UiDealersAutocomplete>[]> {
        return of(
            [
                { dealerId: '550e8400-e29b-41d4-a716-446655440005', dealerName: 'Dealer 1' },
                { dealerId: 'dealer2', dealerName: 'Dealer 2' },
                { dealerId: '550e8400-e29b-41d4-a716-4466554400', dealerName: 'Dealer 3' },
            ].filter((d) => d.dealerId.toLowerCase().includes(userId.toLowerCase())),
        ).pipe(delay(1000));
    }

    public getHostsByDealerId(dealerId: string): Observable<Partial<UiDealersAutocomplete>[]> {
        return of(
            [
                { dealerId: '550e8400-e29b-41d4-a716-446655440005', dealerName: 'Dealer 1' },
                { dealerId: 'dealer2', dealerName: 'Dealer 2' },
                { dealerId: '550e8400-e29b-41d4-a716-4466554400', dealerName: 'Dealer 3' },
            ].filter((d) => d.dealerId.toLowerCase().includes(dealerId.toLowerCase())),
        ).pipe(delay(1000));
    }

    public getAdvertisersByDealerId(
        dealerId: string,
    ): Observable<Partial<UiDealersAutocomplete>[]> {
        return of(
            [
                { dealerId: '550e8400-e29b-41d4-a716-446655440005', dealerName: 'Dealer 1' },
                { dealerId: 'dealer2', dealerName: 'Dealer 2' },
                { dealerId: '550e8400-e29b-41d4-a716-4466554400', dealerName: 'Dealer 3' },
            ].filter((d) => d.dealerId.toLowerCase().includes(dealerId.toLowerCase())),
        ).pipe(delay(1000));
    }

    /**
     * @public
     * Gets the dealer statistics for the dealer dashboard cards
     * @returns Observable of dealer statistics
     */
    public getDealerStats(): Observable<ApiSingleResponse<ApiDealerStats>> {
        return this._http.get<ApiSingleResponse<ApiDealerStats>>(
            `${this._baseDealerStatsEndpoint}`,
        );
    }

    /**
     * Retrieves aggregated dealer stats for the dashboard.
     *
     * @returns Observable of dealer stats
     */
    public getStats(): Observable<DealerStats> {
        return this._sharedService.getCached(this._cache, 'stats', () =>
            this._http.get<DealerStats>(`${this._baseDealerStatsEndpoint}`),
        );
    }

    /**
     * Retrieves the dealer setup progress statistics for the dashboard chart (cached).
     *
     * @remarks
     * `GET /api/dealers/setup-progress-stats` returns a `{ data }`-wrapped array with one
     * entry per month that has data — months without activity are omitted entirely, so
     * consumers building a 12-month series must fill the gaps themselves.
     *
     * @returns Observable of the monthly setup progress entries.
     */
    public getSetupProgressStats(): Observable<ApiDealerSetupProgressStat[]> {
        return this._sharedService.getCached(this._cache, 'setup-progress-stats', () =>
            this._http
                .get<ApiSingleResponse<ApiDealerSetupProgressStat[]>>(
                    this._baseDealerSetupProgressStatsEndpoint,
                )
                .pipe(map((res) => res?.data ?? [])),
        );
    }

    /**
     * Retrieves the dealer license risk statistics for the dashboard chart (cached).
     *
     * @remarks
     * `GET /api/dealers/risk-stats` returns a `{ data }`-wrapped array with one entry
     * per month that has data — months without activity are omitted entirely, so consumers
     * building a 12-month series must fill the gaps themselves.
     *
     * @returns Observable of the monthly license risk entries.
     */
    public getDealerRiskStats(): Observable<ApiDealerRiskStat[]> {
        return this._sharedService.getCached(this._cache, 'risk-stats', () =>
            this._http
                .get<ApiSingleResponse<ApiDealerRiskStat[]>>(this._baseDealerRiskStatsEndpoint)
                .pipe(map((res) => res?.data ?? [])),
        );
    }

    /**
     * Deletes a single dealer by its id.
     *
     * @param dealerId - The dealer id to delete.
     * @returns Observable that completes when the delete succeeds.
     */
    public deleteSingleDealer(dealerId: string): Observable<void> {
        return this._http
            .delete<void>(`${this._baseDealerEndpoint}/${dealerId}`)
            .pipe(tap(() => this.clearCache()));
    }

    /**
     * Deletes multiple dealers by their ids.
     *
     * @param dealerIds - The dealer ids to delete in bulk.
     * @returns Observable that completes when the bulk delete succeeds.
     */
    public deleteBulkDealers(dealerIds: string[]): Observable<void> {
        return this._http
            .post<void>(`${this._baseDealerEndpoint}/bulk-delete`, {
                clientInformationIds: dealerIds,
            })
            .pipe(tap(() => this.clearCache()));
    }

    public getDealers(params?: BaseQueryParams): Observable<ApiDealerListResponse> {
        const queryParams = buildQueryParams(params);
        const cacheKey = `getDealers-${JSON.stringify(params || {})}`;

        return this._sharedService.getCached(this._cache, cacheKey, () =>
            this._http.get<ApiDealerListResponse>(this._baseDealerInformationEndpoint, {
                params: queryParams,
            }),
        );
    }

    /** Exports all dealers data, filters/search is/are ignored.
     *
     * @param params - The columns to write, in display order, only takes whatever columns that are currently visible to the table
     * @returns Observable of the exported file response
     */
    public exportDealers(params: ExportParams): Observable<HttpResponse<Blob>> {
        return this._http.get(`${this._baseDealerEndpoint}/export`, {
            params: buildQueryParams(params as BaseQueryParams),
            observe: 'response',
            responseType: 'blob',
        });
    }

    /**
     * Exports every license of a dealer that matches the given search, filters, license status
     * presets and sort, as an XLSX workbook.
     *
     * @param id - Dealer id (same id used in `/api/dealers/:id`).
     * @param params - The dealer licenses list query plus the visible column keys in display order.
     * @returns Observable of the XLSX workbook response.
     */
    public exportDealerLicenses(
        id: string,
        params: DealerLicenseQueryParams & ExportParams,
    ): Observable<HttpResponse<Blob>> {
        return this._http.get(`${this._baseDealerEndpoint}/${id}/licenses/export`, {
            params: buildQueryParams(params),
            observe: 'response',
            responseType: 'blob',
        });
    }

    /**
     * Loads a dealer row by `clientInformationId` (same id used in `/dealers/:id`).
     */
    public getDealerByClientInformationId(
        clientInformationId: string,
    ): Observable<ApiGetAllResponse<ApiDealerInformation>> {
        const queryParams = buildQueryParams({
            filters: {
                'clientInformation.clientInformationId': {
                    _eq: clientInformationId,
                },
            },
            limit: 1,
        });
        return this._http.get<ApiGetAllResponse<ApiDealerInformation>>(this._baseDealerEndpoint, {
            params: queryParams,
        });
    }

    /**
     * Patches dealer account fields (user profile, client information, client assignment, status).
     *
     * @remarks Partial by contract — every block is optional and only the fields that changed need
     * to be sent. `user.metadata` and `clientInformation.metadata` go out as JSON-encoded **strings**
     * even though they read back parsed, and `status` toggles the dealer's activation flag.
     *
     * @param userId - Dealer owner user id (`user.userId`); used as the `/api/dealers/:id` path segment.
     * @param body - Any of `user`, `clientInformation`, `userClientAssignment`, `status`.
     */
    public patchDealer(userId: string, body: DealerPatchBody): Observable<unknown> {
        return this._http
            .patch<unknown>(`${this._baseDealerEndpoint}/${userId}`, body)
            .pipe(tap(() => this.clearCache()));
    }

    /**
     * Sends the change-password email to a dealer's account owner.
     *
     * @remarks `POST /api/dealers/:id/change-password` carries no payload — the recipient is
     * identified by the path segment alone, which is the same `user.userId` {@link patchDealer}
     * uses. This is the admin-initiated reset; it does not touch the caller's own password.
     *
     * @param userId - Dealer owner user id (`user.userId`).
     * @returns Observable emitting the endpoint's response.
     */
    public changeDealerPassword<T = unknown>(userId: string): Observable<T> {
        return this._http.post<T>(`${this._baseDealerEndpoint}/${userId}/change-password`, {});
    }

    /**
     * Reads the remaining change-password cooldown for a dealer.
     *
     * @remarks `GET /api/dealers/:id/change-password-expiry` answers with `{ ttl }` in seconds,
     * following Redis TTL semantics: a positive number is the seconds left, `-1` means the key
     * exists with no expiry, and a missing key reads as `-2`. Deliberately uncached — the value
     * is time-sensitive, so a replayed response would report a stale countdown.
     *
     * @param userId - Dealer owner user id (`user.userId`).
     * @returns Observable emitting the endpoint's raw response.
     */
    public getDealerChangePasswordExpiry<T = { ttl?: number }>(userId: string): Observable<T> {
        return this._http.get<T>(`${this._baseDealerEndpoint}/${userId}/change-password-expiry`);
    }

    /**
     * Normalized change-password cooldown for a dealer, ready to drive a countdown.
     *
     * @remarks Reads both the flat `{ ttl }` shape this endpoint documents and the
     * `{ data: { ttl } }` envelope the other dealer routes wrap responses in. Non-positive TTLs
     * (Redis `-1`/`-2`) collapse to `0`, meaning "nothing to count down". A failed lookup also
     * yields `0` so an unreachable cooldown check cannot leave Reset Password disabled forever.
     *
     * @param userId - Dealer owner user id (`user.userId`).
     * @returns Observable emitting `{ ttl }` seconds until another reset may be requested.
     */
    public getDealerChangePasswordCooldownTtl(userId: string): Observable<{ ttl: number }> {
        return this.getDealerChangePasswordExpiry<{ ttl?: number; data?: { ttl?: number } }>(
            userId,
        ).pipe(
            map((res) => ({ ttl: Math.max(0, res?.ttl ?? res?.data?.ttl ?? 0) })),
            catchError((err: unknown) => {
                Logger.error('DealerService', 'change-password-expiry failed:', err);
                return of({ ttl: 0 });
            }),
        );
    }

    /**
     * Sends the dealer change-password email, then reads back the server's cooldown.
     *
     * @remarks The POST's own response is discarded — {@link getDealerChangePasswordExpiry} is the
     * authority on how long the throttle lasts. Send failures propagate untouched so callers can
     * still detect the rate-limit rejection; only the expiry lookup swallows its errors.
     *
     * @param userId - Dealer owner user id (`user.userId`).
     * @returns Observable emitting `{ ttl }` seconds until another reset may be requested.
     */
    public changeDealerPasswordWithCooldown(userId: string): Observable<{ ttl: number }> {
        return this.changeDealerPassword(userId).pipe(
            switchMap(() => this.getDealerChangePasswordCooldownTtl(userId)),
        );
    }

    /**
     * Patches client information fields for a dealer account.
     *
     * @param userId - Dealer owner user id (`user.userId`); used as the `/api/dealers/:id` path segment.
     * @param clientInformationDelta - Only include `clientInformation` properties that changed.
     * @deprecated Prefer {@link patchDealer} so user and client updates can be sent together.
     */
    public updateDealerClientInfo(
        userId: string,
        clientInformationDelta: DealerPatchClientInformationBody,
    ): Observable<unknown> {
        return this.patchDealer(userId, { clientInformation: clientInformationDelta });
    }

    // ── Impersonation (stubbed, frontend-only) ────────────────────────────────
    //
    // The following four methods are stubs returning canned responses with a
    // small delay so loading states still render. When the backend ships:
    //   1. Grep this file for `TODO: replace with` to find each swap site.
    //   2. Replace the `return of(...)` body with the real `this._http.{post|patch|get}` call.
    //   3. Add cache invalidation as appropriate.
    // See `IMPERSONATION_TRACKER.md` for the full contract.

    /**
     * Starts an impersonation session audit row for the given dealer.
     *
     * @param dealerId - Dealer being impersonated.
     * @returns Observable emitting the freshly created `sessionId`.
     */
    public startImpersonateSession(dealerId: string): Observable<{ sessionId: string }> {
        // TODO: replace with POST `/api/dealers/${dealerId}/impersonate-sessions`
        const sessionId =
            typeof crypto !== 'undefined' && 'randomUUID' in crypto
                ? crypto.randomUUID()
                : `stub-${Date.now()}`;
        Logger.info('DealerService', 'startImpersonateSession (stub)', { dealerId, sessionId });
        return of({ sessionId }).pipe(delay(200));
    }

    /**
     * Marks an impersonation session as ended with the supplied reason.
     *
     * @param dealerId - Dealer that was impersonated.
     * @param sessionId - Identifier returned by {@link startImpersonateSession}.
     * @param payload - End metadata (epoch ms timestamp and reason).
     * @returns Observable that completes when the audit row is updated.
     */
    public endImpersonateSession(
        dealerId: string,
        sessionId: string,
        payload: { endedAt: string; reason: 'manual' | 'timeout' | 'error' },
    ): Observable<void> {
        // TODO: replace with PATCH `/api/dealers/${dealerId}/impersonate-sessions/${sessionId}`
        Logger.info('DealerService', 'endImpersonateSession (stub)', {
            dealerId,
            sessionId,
            payload,
        });
        return of(void 0).pipe(delay(200));
    }

    /**
     * Uploads the recorded `.webm` blob associated with an impersonation session.
     *
     * @description
     * Stub implementation triggers a browser download of the blob so the recording
     * pipeline can be verified end-to-end before the backend endpoint exists.
     *
     * @param dealerId - Dealer that was impersonated.
     * @param sessionId - Identifier returned by {@link startImpersonateSession}.
     * @param blob - The recorded video blob.
     * @returns Observable emitting the new recording id and (eventual) playback url.
     */
    public uploadImpersonateRecording(
        dealerId: string,
        sessionId: string,
        blob: Blob,
    ): Observable<{ recordingId: string; url: string }> {
        // TODO: replace with POST `/api/dealers/${dealerId}/impersonate-recordings` (multipart)
        Logger.info('DealerService', 'uploadImpersonateRecording (stub)', {
            dealerId,
            sessionId,
            sizeKB: Math.round(blob.size / 1024),
        });

        if (typeof document !== 'undefined' && blob.size > 0) {
            const url = URL.createObjectURL(blob);
            const a = document.createElement('a');
            a.href = url;
            a.download = `impersonation-${sessionId}.webm`;
            a.click();
            URL.revokeObjectURL(url);
        }

        const recordingId =
            typeof crypto !== 'undefined' && 'randomUUID' in crypto
                ? crypto.randomUUID()
                : `rec-${Date.now()}`;
        return of({ recordingId, url: '' }).pipe(delay(300));
    }

    /**
     * Retrieves the impersonation session audit log for a dealer.
     *
     * @param dealerId - Dealer whose log to retrieve.
     * @returns Observable emitting the list of session rows.
     */
    public getImpersonateSessions(dealerId: string): Observable<unknown[]> {
        // TODO: replace with GET `/api/dealers/${dealerId}/impersonate-sessions`
        Logger.info('DealerService', 'getImpersonateSessions (stub)', { dealerId });
        return of([]).pipe(delay(150));
    }
}
