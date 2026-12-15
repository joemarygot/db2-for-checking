/** Angular Imports */
import { HttpClient, HttpResponse } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { catchError, combineLatest, debounceTime, map, Observable, of, switchMap } from 'rxjs';

/** Shared Imports */
import { buildQueryParams } from '@shared/utils';

/** Local Imports */
import { ApiSingleResponse } from '../interfaces/pagination.interface';
import { SharedService } from '../shared/shared.service';
import {
    ActivityEntityFeedStreamConfig,
    ActivityFeedStreamConfig,
    ActivityLogEntityType,
    ActivityLogFilters,
    ActivityLogQueryParams,
    ActivityLogsCacheType,
    ApiActivityFeedPage,
    ApiActivityKpi,
    ApiActivityLogMeta,
    ApiActivityLogMetaResponse,
} from './activity-logs.interfaces';

/** Reads the system-wide activity feed, its KPI totals, filter values and XLSX export */
@Injectable({ providedIn: 'root' })
export class ActivityLogsService {
    /** Http client for API calls */
    private readonly _http = inject(HttpClient);

    /** Shared service for cache utilities */
    private readonly _sharedService = inject(SharedService);

    /** Base endpoint of the activity-logs routes */
    private readonly _baseUrl: string = '/api/activity-logs';

    /** Cache for the filter values, which rarely change */
    private readonly _cache = new Map<string, Observable<ActivityLogsCacheType>>();

    /**
     * Retrieves one page of the activity feed; uncached so new activity shows on refresh.
     *
     * @param params - Filters, page size and cursor.
     * @returns Observable of the feed page.
     */
    public getFeed(params?: ActivityLogQueryParams): Observable<ApiActivityFeedPage> {
        return this._http.get<ApiActivityFeedPage>(`${this._baseUrl}/feed`, {
            params: buildQueryParams(params),
        });
    }

    /**
     * Streams the activity feed, restarting when a filter, cursor or refresh changes.
     *
     * @param config - Filter, cursor and refresh streams plus the page size.
     * @returns Observable of feed pages, an empty page when a request fails.
     */
    public getFeedStream(config: ActivityFeedStreamConfig): Observable<ApiActivityFeedPage> {
        return combineLatest([config.filters$, config.cursor$, config.refreshTrigger$]).pipe(
            // Defer to the next tick (avoids NG0100); merges a filter change and cursor reset
            debounceTime(0),
            switchMap(([filters, cursor]) =>
                this.getFeed({
                    ...filters,
                    limit: config.limit,
                    cursor: cursor ?? undefined,
                }).pipe(
                    catchError(() =>
                        of<ApiActivityFeedPage>({ data: [], meta: { limit: config.limit } }),
                    ),
                ),
            ),
        );
    }

    /**
     * Retrieves one page of the activity of a single record; uncached so new activity shows.
     *
     * @param type - Entity slug of the record.
     * @param uuid - UUID of the record.
     * @param params - Filters, page size and cursor.
     * @returns Observable of the feed page.
     */
    public getEntityFeed(
        type: ActivityLogEntityType,
        uuid: string,
        params?: ActivityLogQueryParams,
    ): Observable<ApiActivityFeedPage> {
        return this._http.get<ApiActivityFeedPage>(
            `${this._baseUrl}/entity/${type}/${encodeURIComponent(uuid)}`,
            { params: buildQueryParams(params) },
        );
    }

    /**
     * Streams one record's activity feed, restarting when the record, filters or cursor change.
     *
     * @param config - Entity type, record, filter and cursor streams, fixed filters and page size.
     * @returns Observable of feed pages, an empty page when a request fails.
     */
    public getEntityFeedStream(
        config: ActivityEntityFeedStreamConfig,
    ): Observable<ApiActivityFeedPage> {
        const filters$ = config.filters$ ?? of<ActivityLogFilters>({});
        return combineLatest([config.uuid$, filters$, config.cursor$]).pipe(
            // Defer to the next tick (avoids NG0100); merges a filter change and cursor reset
            debounceTime(0),
            switchMap(([uuid, filters, cursor]) =>
                this.getEntityFeed(config.type, uuid, {
                    ...config.filters,
                    ...filters,
                    limit: config.limit,
                    cursor: cursor ?? undefined,
                }).pipe(
                    catchError(() =>
                        of<ApiActivityFeedPage>({ data: [], meta: { limit: config.limit } }),
                    ),
                ),
            ),
        );
    }

    /**
     * Retrieves the KPI card totals; uncached so they stay current.
     *
     * @returns Observable of the KPI totals.
     */
    public getKpi(): Observable<ApiActivityKpi> {
        return this._http
            .get<ApiSingleResponse<ApiActivityKpi>>(`${this._baseUrl}/kpi`)
            .pipe(map((res) => res.data));
    }

    /**
     * Retrieves the supported filter values (cached).
     *
     * @returns Observable of the modules, actions and other filter values.
     */
    public getMeta(): Observable<ApiActivityLogMeta> {
        return this._sharedService.getCached(this._cache, 'meta', () =>
            this._http
                .get<ApiActivityLogMetaResponse>(`${this._baseUrl}/meta`)
                .pipe(map((res) => res.data)),
        );
    }

    /**
     * Downloads the filtered feed as an XLSX file, up to 5000 rows.
     *
     * @param filters - Same filters as the feed.
     * @returns Observable of the file response.
     */
    public exportFeed(filters: ActivityLogFilters): Observable<HttpResponse<Blob>> {
        return this._http.get(`${this._baseUrl}/export`, {
            params: buildQueryParams(filters),
            observe: 'response',
            responseType: 'blob',
        });
    }
}
