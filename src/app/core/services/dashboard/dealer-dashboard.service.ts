/** Angular Imports */
import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { map, Observable } from 'rxjs';

/** Local Imports */
import { ApiSingleResponse } from '../interfaces';
import {
    ApiDealerAdPlays,
    ApiDealerDashboard,
    ApiDealerNetworkGrowth,
    ApiDealerRestartResult,
    DealerAdPlaysParams,
    DealerNetworkGrowthParams,
} from './dealer-dashboard.interfaces';

/** Data and actions of the Dealer dashboard. Uncached, so the page always reads current states. */
@Injectable({ providedIn: 'root' })
export class DealerDashboardService {
    /** Angular HTTP client. */
    private readonly _http = inject(HttpClient);

    /** Base endpoint of the Dealer dashboard. */
    private readonly _baseUrl = '/api/dashboard/dealer';

    /**
     * Loads the dashboard's totals, issues and cards.
     *
     * @returns The dashboard data.
     */
    public getOverview(): Observable<ApiDealerDashboard> {
        return this._http
            .get<ApiSingleResponse<ApiDealerDashboard>>(this._baseUrl)
            .pipe(map((res) => res.data));
    }

    /**
     * Loads host and advertiser totals over a year or the weeks of one month.
     *
     * @param params - Year and optional month.
     * @returns The growth points.
     */
    public getNetworkGrowth(params: DealerNetworkGrowthParams): Observable<ApiDealerNetworkGrowth> {
        return this._http
            .get<ApiSingleResponse<ApiDealerNetworkGrowth>>(`${this._baseUrl}/network-growth`, {
                params: { ...params },
            })
            .pipe(map((res) => res.data));
    }

    /**
     * Loads plays per advertiser for a date range.
     *
     * @param params - First and last day.
     * @returns The plays.
     */
    public getAdPlays(params: DealerAdPlaysParams): Observable<ApiDealerAdPlays> {
        return this._http
            .get<ApiSingleResponse<ApiDealerAdPlays>>(`${this._baseUrl}/ad-plays`, {
                params: { ...params },
            })
            .pipe(map((res) => res.data));
    }

    /**
     * Restarts the offline licenses of a host.
     *
     * @param hostLocationId - Host location id.
     * @returns Whether the licenses came back online.
     */
    public restartHost(hostLocationId: string): Observable<ApiDealerRestartResult> {
        return this._http
            .post<ApiSingleResponse<ApiDealerRestartResult>>(
                `${this._baseUrl}/offline-hosts/${hostLocationId}/restart`,
                {},
            )
            .pipe(map((res) => res.data));
    }

    /**
     * Sends a support request about a host that stays offline.
     *
     * @param hostLocationId - Host location id.
     * @returns Completion.
     */
    public requestSupport(hostLocationId: string): Observable<void> {
        return this._http.post<void>(
            `${this._baseUrl}/offline-hosts/${hostLocationId}/support`,
            {},
        );
    }

    /**
     * Adds an unused file to the main playlist.
     *
     * @param contentId - Content id.
     * @returns Completion.
     */
    public addContentToPlaylist(contentId: string): Observable<void> {
        return this._http.post<void>(`${this._baseUrl}/unused-content/${contentId}/playlist`, {});
    }

    /**
     * Turns a disabled license back on.
     *
     * @param licenseId - License id.
     * @returns Completion.
     */
    public enableLicense(licenseId: string): Observable<void> {
        return this._http.post<void>(`${this._baseUrl}/disabled-licenses/${licenseId}/enable`, {});
    }
}
