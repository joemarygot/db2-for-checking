/** Angular Imports */
import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { map, Observable, tap } from 'rxjs';

/** Shared Imports */
import { buildQueryParams } from '@shared/utils';

/** Local Imports */
import { DashboardCacheType } from '../interfaces/cache.interface';
import { ApiGetAllResponse, ApiSingleResponse } from '../interfaces/pagination.interface';
import { SharedService } from '../shared/shared.service';
import {
    ApiDealerImpersonationLog,
    ApiDealerProgrammaticProvider,
    BulkDeleteDealerImpersonationLogsDto,
    CreateDealerImpersonationLogDto,
    DealerImpersonationLogQueryParams,
    UpdateDealerProgrammaticDto,
} from './dealer-admin-tabs.interfaces';

/** Calls behind the single-dealer Impersonate Log and Programmatic tabs. */
@Injectable({ providedIn: 'root' })
export class DealerAdminTabsService {
    private readonly _http = inject(HttpClient);
    private readonly _sharedService = inject(SharedService);

    /** Base endpoint of the dealer routes. */
    private readonly _baseUrl = '/api/dealers';

    /** Cached replies, keyed by call and dealer. */
    private readonly _cache = new Map<string, Observable<DashboardCacheType>>();

    /**
     * Retrieves a page of a dealer's impersonation sessions.
     *
     * @param dealerId - The dealer's user id.
     * @param params - Paging, search and date range.
     * @returns Observable of the page.
     */
    public getImpersonationLogs(
        dealerId: string,
        params?: DealerImpersonationLogQueryParams,
    ): Observable<ApiGetAllResponse<ApiDealerImpersonationLog>> {
        const key = `impersonation-logs-${JSON.stringify(params ?? {})}-${dealerId}`;
        return this._sharedService.getCached(this._cache, key, () =>
            this._http.get<ApiGetAllResponse<ApiDealerImpersonationLog>>(
                `${this._baseUrl}/${dealerId}/impersonation-logs`,
                { params: buildQueryParams(params) },
            ),
        );
    }

    /**
     * Logs an ended impersonation session.
     *
     * @param dealerId - The dealer's user id.
     * @param data - The session.
     * @returns Observable of the logged session.
     */
    public createImpersonationLog(
        dealerId: string,
        data: CreateDealerImpersonationLogDto,
    ): Observable<ApiDealerImpersonationLog> {
        return this._http
            .post<ApiSingleResponse<ApiDealerImpersonationLog>>(
                `${this._baseUrl}/${dealerId}/impersonation-logs`,
                data,
            )
            .pipe(
                map((res) => res.data),
                tap(() => this.clearCache(dealerId)),
            );
    }

    /**
     * Deletes one impersonation session.
     *
     * @param dealerId - The dealer's user id.
     * @param logId - Id of the session log.
     * @returns Observable that completes when the delete succeeds.
     */
    public deleteImpersonationLog(dealerId: string, logId: string): Observable<void> {
        return this._http
            .delete<void>(`${this._baseUrl}/${dealerId}/impersonation-logs/${logId}`)
            .pipe(tap(() => this.clearCache(dealerId)));
    }

    /**
     * Deletes several impersonation sessions.
     *
     * @param dealerId - The dealer's user id.
     * @param data - Ids of the session logs.
     * @returns Observable that completes when the delete succeeds.
     */
    public bulkDeleteImpersonationLogs(
        dealerId: string,
        data: BulkDeleteDealerImpersonationLogsDto,
    ): Observable<void> {
        return this._http
            .post<void>(`${this._baseUrl}/${dealerId}/impersonation-logs/bulk-delete`, data)
            .pipe(tap(() => this.clearCache(dealerId)));
    }

    /**
     * Retrieves the dealer's programmatic providers and their hosts.
     *
     * @param dealerId - The dealer's user id.
     * @returns Observable of the providers.
     */
    public getProgrammaticProviders(dealerId: string): Observable<ApiDealerProgrammaticProvider[]> {
        return this._sharedService.getCached(this._cache, `programmatic-${dealerId}`, () =>
            this._http
                .get<ApiSingleResponse<ApiDealerProgrammaticProvider[]>>(
                    `${this._baseUrl}/${dealerId}/programmatic`,
                )
                .pipe(map((res) => res.data)),
        );
    }

    /**
     * Switches programmatic providers or hosts on or off.
     *
     * @param dealerId - The dealer's user id.
     * @param data - What to switch and to which state.
     * @returns Observable of every provider after the change.
     */
    public updateProgrammatic(
        dealerId: string,
        data: UpdateDealerProgrammaticDto,
    ): Observable<ApiDealerProgrammaticProvider[]> {
        return this._http
            .patch<ApiSingleResponse<ApiDealerProgrammaticProvider[]>>(
                `${this._baseUrl}/${dealerId}/programmatic`,
                data,
            )
            .pipe(
                map((res) => res.data),
                tap(() => this.clearCache(dealerId)),
            );
    }

    /**
     * Drops cached replies, or only those of one dealer.
     *
     * @param dealerId - The dealer whose replies to drop.
     */
    public clearCache(dealerId?: string): void {
        if (!dealerId) {
            this._cache.clear();
            return;
        }
        for (const key of [...this._cache.keys()]) {
            if (key.endsWith(`-${dealerId}`)) this._cache.delete(key);
        }
    }
}
