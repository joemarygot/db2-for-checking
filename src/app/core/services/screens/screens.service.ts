/** Angular imports */
import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import {
    catchError,
    combineLatest,
    debounceTime,
    distinctUntilChanged,
    map,
    Observable,
    of,
    switchMap,
    tap,
    throwError,
} from 'rxjs';

/** Feature imports */
import {
    SCREENS_DEFAULT_PARAMS,
    SCREENS_PAGE_LIMIT,
    SCREENS_SEARCH_FIELDS,
    SCREENS_SORT_FIELDS,
} from '@features/screens/constants/screens-tables.constants';
import { UIScreens } from '@features/screens/interfaces';

/** Shared imports */
import { BaseQueryParams, SortOrder, TableFilter } from '@shared';
import { FilterOperator } from '@shared/interfaces';
import { buildQueryParams, fetchAllBatch, formatLabel } from '@shared/utils';

/** Interfaces */
import { LicenseAssignmentDto } from '@core/dto';
import {
    ApiGetAllResponse,
    ApiSingleResponse,
    PaginatedResponse,
} from '../interfaces/pagination.interface';
import { SharedService } from '../shared/shared.service';
import {
    ApiLicenseScreenLink,
    ApiScreen,
    ApiScreensStats,
    ApiScreenType,
    ApiScreenZonePlaylist,
    CreateScreenDto,
    CreateScreenZonePlaylistDto,
    ScreenCacheType,
    ScreenListCacheType,
    ScreenTypeCacheType,
    UpdateScreenDto,
} from './screens.interfaces';

/**
 * Service responsible for screens: the screen-type lookup, and creating a screen with its
 * template, zone playlists and licenses.
 *
 * @description
 * Handles API interactions for the `/api/screen-types`, `/api/screens`,
 * `/api/screen-zone-playlists` and `/api/license-screens` routes. Reads are cached; use
 * {@link clearCache} to force a re-fetch.
 *
 * @example
 * ```typescript
 * this.screensService.getScreenTypes().subscribe((types) => { ... });
 * this.screensService.createScreen(dto).subscribe((screen) => { ... });
 * ```
 */
@Injectable({ providedIn: 'root' })
export class ScreensService {
    /** Http client for api calls. */
    private readonly _http = inject(HttpClient);

    /** Shared service for cache utilities. */
    private readonly _sharedService = inject(SharedService);

    /** Base endpoint for the screen-types route. */
    private readonly _screenTypesUrl: string = '/api/screen-types';

    /** Base endpoint for the screens route. */
    private readonly _screensUrl: string = '/api/screens';

    /** Base endpoint for the screen-zone playlists route. */
    private readonly _zonePlaylistsUrl: string = '/api/screen-zone-playlists';

    /** Base endpoint for the license-screens route. */
    private readonly _licenseScreensUrl: string = '/api/license-screens';

    /** Internal cache for screen-type queries. */
    private readonly _screenTypeCache = new Map<string, Observable<ScreenTypeCacheType>>();

    /** Internal cache for a single screen, its zone playlists and its license ids. */
    private readonly _screenCache = new Map<string, Observable<ScreenCacheType>>();

    /** Internal cache for paginated screen-list queries */
    private readonly _screenListCache = new Map<string, Observable<ScreenListCacheType>>();

    /**
     * Retrieves a paginated page of screens (cached).
     *
     * @param params - Optional query parameters (page, limit, sortBy, sortOrder, search, filters).
     * @returns Observable of the paginated screen list.
     */
    public getAll(params?: BaseQueryParams): Observable<ApiGetAllResponse<ApiScreen>> {
        const cacheKey = `getAll-${JSON.stringify(params || {})}`;

        return this._sharedService.getCached(this._screenListCache, cacheKey, () =>
            this._http.get<ApiGetAllResponse<ApiScreen>>(this._screensUrl, {
                params: buildQueryParams(params),
            }),
        );
    }

    /**
     * Creates the reactive stream that feeds the Screens table.
     *
     * @param config - The streams for search, filters, refresh, page, limit and header sort.
     * @returns Observable of the mapped, paginated screen rows.
     */
    public getScreensStream(config: {
        searchTerm$: Observable<string>;
        filters$?: Observable<Record<string, FilterOperator>>;
        refreshTrigger$: Observable<number>;
        page$: Observable<number>;
        limit$?: Observable<number>;
        sort$?: Observable<TableFilter | null>;
    }): Observable<PaginatedResponse<UIScreens>> {
        const search$ = config.searchTerm$.pipe(distinctUntilChanged());
        const filters$ = config.filters$ ?? of({});
        const limit$ = config.limit$ ?? of(SCREENS_PAGE_LIMIT);
        const sort$ = config.sort$ ?? of(null);

        return combineLatest([
            search$,
            filters$,
            config.refreshTrigger$,
            config.page$,
            limit$,
            sort$,
        ]).pipe(
            // Defer to the next tick (avoids NG0100) and merge the query and page reset into one request
            debounceTime(0),
            switchMap(([searchTerm, filters, , page, limit, sort]) =>
                this.getAll({
                    ...SCREENS_DEFAULT_PARAMS,
                    ...this.toSortParams(sort),
                    filters,
                    page,
                    limit,
                    search: searchTerm || undefined,
                    searchFields: searchTerm ? SCREENS_SEARCH_FIELDS.join(',') : undefined,
                }).pipe(
                    map((res: ApiGetAllResponse<ApiScreen>) => {
                        const rows = res.data.map((screen: ApiScreen) => this.mapToUI(screen));
                        return {
                            data: rows,
                            total: res.meta?.pagination?.totalCount ?? rows.length,
                            page: res.meta?.pagination?.page ?? page,
                            pageSize: res.meta?.pagination?.limit ?? limit,
                        };
                    }),
                    catchError(() => of({ data: [], total: 0, page: 1, pageSize: 0 })),
                ),
            ),
        );
    }

    /**
     * Retrieves the paginated, filterable list of screen types (cached).
     *
     * @param params - Optional query parameters (page, limit, sortBy, sortOrder, filters).
     * @returns Observable of the screen-type list.
     */
    public getScreenTypes(params?: BaseQueryParams): Observable<ApiScreenType[]> {
        const queryParams = buildQueryParams(params);
        const cacheKey = `screen-types-${JSON.stringify(params || {})}`;

        return this._sharedService.getCached(this._screenTypeCache, cacheKey, () =>
            this._http
                .get<ApiGetAllResponse<ApiScreenType> | ApiScreenType[]>(this._screenTypesUrl, {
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
     * Retrieves the screens stats counts; uncached so they stay fresh after screen changes.
     * @returns Observable of the screens stats
     */
    public getStats(): Observable<ApiScreensStats> {
        return this._http
            .get<ApiSingleResponse<ApiScreensStats>>(`${this._screensUrl}/stats`)
            .pipe(map((res) => res.data));
    }

    /**
     * Creates a screen with its template, zone playlists and licenses (`POST /api/screens`).
     *
     * @remarks The API assigns the licenses to the screen's host and owner and links them to the
     * screen, so no follow-up calls are needed.
     *
     * @param data - The screen to create.
     * @returns Observable of the created screen.
     */
    public createScreen(data: CreateScreenDto): Observable<ApiScreen> {
        return this._http
            .post<ApiSingleResponse<ApiScreen> | ApiScreen>(this._screensUrl, data)
            .pipe(
                map((res) => ('data' in res ? res.data : res)),
                tap(() => this._screenListCache.clear()),
            );
    }

    /**
     * Retrieves a screen by id (cached).
     *
     * @param id - The screen id.
     * @returns Observable of the screen.
     */
    public getScreenById(id: string): Observable<ApiScreen> {
        return this._sharedService.getCached(this._screenCache, `screen-${id}`, () =>
            this._http
                .get<ApiSingleResponse<ApiScreen> | ApiScreen>(`${this._screensUrl}/${id}`)
                .pipe(map((res) => ('data' in res ? res.data : res))),
        ) as Observable<ApiScreen>;
    }

    /**
     * Updates a screen (`PATCH /api/screens/:id`).
     *
     * @param id - The screen id.
     * @param data - The fields to change.
     * @returns Observable of the updated screen.
     */
    public updateScreen(id: string, data: UpdateScreenDto): Observable<ApiScreen> {
        return this._http
            .patch<ApiSingleResponse<ApiScreen> | ApiScreen>(`${this._screensUrl}/${id}`, data)
            .pipe(
                map((res) => ('data' in res ? res.data : res)),
                tap(() => this.clearCache(id)),
            );
    }

    /**
     * Assigns licenses to a screen (`POST /api/screens/:id/licenses/assign`).
     *
     * @param id - The screen id.
     * @param data - The licenses to assign.
     * @returns Observable of the API's confirmation message.
     */
    public assignLicenses(id: string, data: LicenseAssignmentDto): Observable<string> {
        return this._http
            .post<ApiSingleResponse<{ message: string }>>(
                `${this._screensUrl}/${id}/licenses/assign`,
                data,
            )
            .pipe(
                map((res) => res.data.message),
                tap(() => this.clearCache(id)),
            );
    }

    /**
     * Unassigns licenses from a screen (`POST /api/screens/:id/licenses/unassign`).
     * @param id - The screen id.
     * @param data - The licenses to unassign.
     * @returns Observable of the API's confirmation message.
     */
    public unassignLicenses(id: string, data: LicenseAssignmentDto): Observable<string> {
        return this._http
            .post<ApiSingleResponse<{ message: string }>>(
                `${this._screensUrl}/${id}/licenses/unassign`,
                data,
            )
            .pipe(
                map((res) => res.data.message),
                tap(() => this.clearCache(id)),
            );
    }

    /**
     * Soft-deletes a screen (`DELETE /api/screens/:id`).
     *
     * @param id - The screen id.
     * @returns Observable of the API's confirmation message.
     */
    public deleteScreen(id: string): Observable<{ message: string }> {
        return this._http
            .delete<{ message: string }>(`${this._screensUrl}/${id}`)
            .pipe(tap(() => this.clearCache(id)));
    }

    /**
     * Retrieves the playlist assigned to each zone of a screen (cached).
     *
     * @param screenId - The screen id.
     * @returns Observable of every zone playlist assignment of the screen.
     */
    public getScreenZonePlaylists(screenId: string): Observable<ApiScreenZonePlaylist[]> {
        return this._sharedService.getCached(this._screenCache, `zone-playlists-${screenId}`, () =>
            fetchAllBatch(
                (params: BaseQueryParams) =>
                    this._http.get<ApiGetAllResponse<ApiScreenZonePlaylist>>(
                        this._zonePlaylistsUrl,
                        { params: buildQueryParams(params) },
                    ),
                { filters: { screenId: { _eq: screenId } } },
                { pageSize: 100 },
            ),
        ) as Observable<ApiScreenZonePlaylist[]>;
    }

    /**
     * Assigns a playlist to a zone that has none.
     *
     * @param data - The screen, template, zone and playlist.
     * @returns Observable that completes when the assignment is saved.
     */
    public createScreenZonePlaylist(data: CreateScreenZonePlaylistDto): Observable<unknown> {
        return this._http
            .post<unknown>(this._zonePlaylistsUrl, data)
            .pipe(tap(() => this.clearCache(data.screenId)));
    }

    /**
     * Changes the playlist of a zone that already has one.
     *
     * @param screenId - The screen id.
     * @param templateId - The template the screen uses.
     * @param templateZoneId - The template zone.
     * @param playlistId - The playlist to play in the zone.
     * @returns Observable that completes when the change is saved.
     */
    public updateScreenZonePlaylist(
        screenId: string,
        templateId: string,
        templateZoneId: string,
        playlistId: string,
    ): Observable<unknown> {
        return this._http
            .patch<unknown>(
                `${this._zonePlaylistsUrl}/${screenId}/${templateId}/${templateZoneId}`,
                {
                    playlistId,
                },
            )
            .pipe(tap(() => this.clearCache(screenId)));
    }

    /**
     * Saves a zone's playlist whether or not the API already has an assignment for it: a screen
     * that returns to a template keeps that template's old assignments, so a plain create can
     * conflict and a plain update can miss.
     *
     * @param data - The screen, template, zone and playlist.
     * @param exists - Whether the zone is known to have an assignment; decides which call goes
     * first.
     * @returns Observable that completes when the assignment is saved.
     */
    public saveScreenZonePlaylist(
        data: CreateScreenZonePlaylistDto,
        exists: boolean,
    ): Observable<unknown> {
        const update$ = (): Observable<unknown> =>
            this.updateScreenZonePlaylist(
                data.screenId,
                data.templateId,
                data.templateZoneId,
                data.playlistId,
            );
        const create$ = (): Observable<unknown> => this.createScreenZonePlaylist(data);
        const hasStatus = (error: unknown, ...codes: number[]): boolean =>
            error instanceof HttpErrorResponse && codes.includes(error.status);

        return exists
            ? update$().pipe(
                  catchError((error: unknown) =>
                      hasStatus(error, 404) ? create$() : throwError(() => error),
                  ),
              )
            : create$().pipe(
                  catchError((error: unknown) =>
                      hasStatus(error, 400, 409) ? update$() : throwError(() => error),
                  ),
              );
    }

    /**
     * Removes the playlist from a zone.
     *
     * @param screenId - The screen id.
     * @param templateId - The template the screen uses.
     * @param templateZoneId - The template zone.
     * @returns Observable that completes when the playlist is removed; an assignment the API no
     * longer has counts as removed.
     */
    public deleteScreenZonePlaylist(
        screenId: string,
        templateId: string,
        templateZoneId: string,
    ): Observable<unknown> {
        return this._http
            .delete<unknown>(
                `${this._zonePlaylistsUrl}/${screenId}/${templateId}/${templateZoneId}`,
            )
            .pipe(
                catchError((error: unknown) =>
                    error instanceof HttpErrorResponse && error.status === 404
                        ? of(null)
                        : throwError(() => error),
                ),
                tap(() => this.clearCache(screenId)),
            );
    }

    /**
     * Retrieves the ids of the licenses that play a screen (cached).
     *
     * @param screenId - The screen id.
     * @returns Observable of the license ids.
     */
    public getScreenLicenseIds(screenId: string): Observable<string[]> {
        return this._sharedService.getCached(this._screenCache, `license-ids-${screenId}`, () =>
            fetchAllBatch(
                (params: BaseQueryParams) =>
                    this._http.get<ApiGetAllResponse<ApiLicenseScreenLink>>(
                        this._licenseScreensUrl,
                        {
                            params: buildQueryParams(params),
                        },
                    ),
                { filters: { screenId: { _eq: screenId } } },
                { pageSize: 100 },
            ).pipe(map((links) => [...new Set(links.map((link) => link.licenseId))])),
        ) as Observable<string[]>;
    }

    /**
     * Turns a table header sort into API sort params; no or unknown sort keeps the default.
     * @param sort - The table state from a header click, or null.
     * @returns The `sortBy` and `sortOrder` params, or an empty object.
     */
    private toSortParams(sort: TableFilter | null): Pick<BaseQueryParams, 'sortBy' | 'sortOrder'> {
        const sortBy = sort?.sortField ? SCREENS_SORT_FIELDS[sort.sortField] : undefined;
        if (!sortBy) return {};

        return { sortBy, sortOrder: sort?.sortOrder === SortOrder.DESC ? 'DESC' : 'ASC' };
    }

    /**
     * Maps an API screen onto a Screens table row.
     *
     * @param screen - The screen from `GET /api/screens`.
     * @returns The table row.
     */
    private mapToUI(screen: ApiScreen): UIScreens {
        const tags = (screen.tags ?? []).map((tag) => tag.tagLabel).filter(Boolean);

        return {
            id: screen.screenId,
            screenName: screen.screenName || '—',
            dealer: screen.dealerAlias || '—',
            host: screen.hostLocationName || '—',
            type: formatLabel(screen.screenTypeName) || '—',
            template: screen.templateName || '—',
            creationDate: screen.createdAt
                ? new Date(screen.createdAt).toLocaleDateString('en-US', {
                      month: '2-digit',
                      day: '2-digit',
                      year: 'numeric',
                  })
                : '—',
            createdBy: screen.createdByName || '—',
            tags: tags.length ? tags.join(', ') : '—',
        };
    }

    /**
     * Clears the screen-list, screen-type and single-screen caches.
     *
     * @param id - When given, only that screen's entries are dropped from the single-screen cache.
     * @returns {void}
     */
    public clearCache(id?: string): void {
        this._screenListCache.clear();
        if (id) {
            [...this._screenCache.keys()]
                .filter((key) => key.endsWith(`-${id}`))
                .forEach((key) => this._screenCache.delete(key));
            return;
        }
        this._screenTypeCache.clear();
        this._screenCache.clear();
    }
}
