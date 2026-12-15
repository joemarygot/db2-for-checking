/** Angular Imports */
import { HttpClient, HttpErrorResponse, HttpParams } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import {
    catchError,
    combineLatest,
    debounceTime,
    delay,
    distinctUntilChanged,
    filter,
    map,
    Observable,
    of,
    switchMap,
    take,
    tap,
    timeout,
    timer,
} from 'rxjs';

/** Shared Utils */
import { BaseQueryParams } from '@shared';
import { QueryFilter } from '@shared/interfaces/filter-operator.interface';
import {
    buildQueryParams,
    fetchAllBatch,
    formatDateDisplay,
    formatDateTimeShort,
    hexToRgba,
    isHexColor,
    Logger,
    parseBusinessHours,
} from '@shared/utils';
import { HostsService } from '../hosts/hosts.service';
import { SharedService } from '../shared/shared.service';

/** Local Imports */
import { CreateChecklistDto, CreateEntityChecklistDto } from '@core/dto';
import { PaginatedResponse } from '@core/services/interfaces/pagination.interface';
import { LICENSE_SEARCH_FIELDS } from '@features/licenses/constants/licenses-table.constants';
import { UILicense, UILicenseTag } from '@features/licenses/interfaces/ui-license-table.interface';
import { ApiHostLocation } from '../hosts/hosts.interfaces';
import { ApiGetAllResponse, ApiSingleResponse } from '../interfaces';
import { ApiPlayerVersion } from '../player/player.interfce';
import { ApiScreenInfo } from '../screens/screens.interfaces';
import {
    ApiChecklists,
    ApiDeviceStatusResponse,
    ApiDeviceTelemetry,
    ApiEntityChecklist,
    ApiGatherTelemetryAck,
    ApiLicense,
    ApiLicensePlaylistContent,
    CreateLicenseDto,
    DeviceControlEventDto,
    DeviceControlEventName,
    DeviceInfo,
    DeviceStatus,
    InternetMetric,
    LicenseQueryParams,
    LicensesCacheType,
    LicenseStats,
    LicenseStatusFilter,
    LicenseStatusOrderBy,
    LicenseTag,
    LicenseTimestamp,
    LinkLicenseDeviceAck,
    LinkLicenseDeviceDto,
    PlayerInfo,
    UiLicenseContentStats,
    UpdateLicenseDto,
} from './licenses.interfaces';
/** Chip colour for a tag the API sends without one — the same slate the table's text uses. */
const DEFAULT_TAG_COLOR = '#4E5D78';

/**
 * Opacity of a tag chip's fill, matching the tint the toolbar's filter chips are painted with.
 */
const TAG_BG_OPACITY = 0.12;

/**
 * @description Maps a license tag onto the label and pair of colours its chip renders with.
 *
 * @remarks The tag's own hex paints the label and, at {@link TAG_BG_OPACITY}, the fill behind it.
 * A tag that arrives with no colour — or one stored in some notation `rgba()` cannot be built
 * from — falls back to {@link DEFAULT_TAG_COLOR} so the chip is never left unpainted.
 *
 * @remarks Mirrors `mapDealerLicenseTag` on the single-dealer Licenses tab, which draws the same
 * chip from the dealer endpoint's own tag shape.
 *
 * @param tag - A tag from the license's `tags` array, or a bare label from an older payload.
 * @returns The chip-ready tag, or null when it carries no label.
 */
function mapLicenseTag(tag: LicenseTag | string | null | undefined): UILicenseTag | null {
    const label = (typeof tag === 'string' ? tag : (tag?.tagLabel ?? '')).trim();
    if (!label) return null;

    const raw = typeof tag === 'string' ? '' : (tag?.color ?? '').trim();
    const color = isHexColor(raw) ? raw : DEFAULT_TAG_COLOR;

    return { label, color, background: hexToRgba(color, TAG_BG_OPACITY) };
}

/** Download speed (MB/s) below which a connection rates `Poor`; matches the single-dealer table. */
const LOW_SPEED_THRESHOLD_MBPS: number = 5;

/**
 * Service for managing license API operations and device configurations.
 *
 * @description
 * Handles the full lifecycle of licenses, device statuses, and checklists.
 * Implements a sophisticated caching strategy using `LicensesCacheType` and
 * the SharedService's centralized observable cache.
 *
 * @remarks
 * All requests go through the BFF proxy (`/api/...`) which forwards
 * them to the AWS backend. Never hardcode the backend URL directly.
 *
 * @example
 * ```typescript
 * private readonly _licensesService = inject(LicensesService);
 *
 * // Fetch all licenses
 * this._licensesService.getAll().subscribe(licenses => { ... });
 *
 * // Fetch a single license
 * this._licensesService.getById('123').subscribe(license => { ... });
 * ```
 */
@Injectable({ providedIn: 'root' })
export class LicensesService {
    /**
     * Angular HTTP client for API communication.
     * @type {HttpClient}
     */
    private readonly _http = inject(HttpClient);
    /**
     * Shared service for common utilities.
     */
    private readonly _sharedService = inject(SharedService);
    /**
     * Injected hosts service for resolving host-location/timezone lookups.
     */
    private readonly _hostsService = inject(HostsService);

    /**
     * Base URL for the licenses API endpoints.
     * Routed through the BFF proxy in `server.ts`.
     */
    private readonly _baseUrl: string = '/api/licenses';
    /** Endpoint for the generic checklists API. */
    private readonly _baseUrlChecklist: string = '/api/checklists';
    /** Endpoint for the entity-checklist API (checklist-to-entity mappings). */
    private readonly _baseUrlEntityChecklist: string = '/api/entity-checklists';
    /** Endpoint for per-license device status lookups. */
    private readonly _baseUrlDeviceStatuses: string = '/api/device-statuses';
    /** Endpoint for per-license device info lookups. */
    private readonly _baseUrlDeviceInfo: string = '/api/device-info';
    /** Endpoint for per-license timestamp lookups. */
    private readonly _baseUrlTimestamp: string = '/api/license-timestamps';

    /** Endpoint for the single-license "Take Actions" commands. */
    private readonly _baseUrlDeviceControl: string = '/api/device-control';

    /**
     * How often {@link pollLicenseDevicePairing} re-checks `device-info` while pairing is pending.
     */
    private readonly _pairingPollIntervalMs: number = 2000;

    /**
     * How long {@link pollLicenseDevicePairing} keeps waiting before giving up on a pairing.
     */
    private readonly _pairingPollTimeoutMs: number = 90000;

    /**
     * In-memory cache for API responses, keyed by endpoint + license ID.
     * Uses shareReplay(1) to replay the last emitted value to new subscribers.
     */
    private readonly _cache = new Map<string, Observable<LicensesCacheType>>();

    /**
     * Retrieves a paginated list of licenses.
     *
     * @param params - Optional query parameters for pagination, sorting, and filtering
     * @returns Observable of paginated license response
     */
    public getAll(params?: LicenseQueryParams): Observable<ApiGetAllResponse<ApiLicense>> {
        const { omitDefaultLimit, ...rest } = params ?? {};
        const mergedParams: LicenseQueryParams = { ...rest };
        if (!omitDefaultLimit && mergedParams.limit === undefined) {
            mergedParams.limit = 15;
        }
        const queryParams = buildQueryParams(mergedParams);
        const cacheKey = `getAll-${JSON.stringify(mergedParams)}`;

        return this._sharedService.getCached(this._cache, cacheKey, () =>
            this._http.get<ApiGetAllResponse<ApiLicense>>(this._baseUrl, { params: queryParams }),
        );
    }

    /**
     * Retrieves aggregated license stats for the dashboard, including player versions.
     *
     * @returns Observable of the license stats payload with player UI and Server versions
     */
    public getStats(): Observable<
        LicenseStats & {
            playerUi: { currentVersion: string; dateCreated: string };
            playerServer: { currentVersion: string; dateCreated: string };
        }
    > {
        return this._sharedService.getCached(this._cache, 'stats', () =>
            this._http
                .get<
                    ApiSingleResponse<
                        LicenseStats & {
                            playerUi: { currentVersion: string; dateCreated: string };
                            playerServer: { currentVersion: string; dateCreated: string };
                        }
                    >
                >(`${this._baseUrl}/stats`)
                .pipe(map((res) => res.data)),
        );
    }

    /**
     * Counts the signed-in user's licenses in one status via the list total.
     * @param status - Status to count
     * @returns Observable of the matching license count
     */
    public getStatusCount(status: LicenseStatusFilter): Observable<number> {
        return this.getAll({ page: 1, limit: 1, licenseStatus: [status] }).pipe(
            map((response) => response.meta.pagination.totalCount),
        );
    }

    /**
     * Retrieves a single license by its ID (cached).
     *
     * @param id - Unique identifier of the license
     * @returns Observable of the license data
     */
    public getLicenseById(id: string): Observable<ApiLicense> {
        return this._sharedService.getCached(this._cache, `license-${id}`, () =>
            this._http
                .get<ApiSingleResponse<ApiLicense>>(`${this._baseUrl}/${id}`)
                .pipe(map((res) => res.data)),
        );
    }

    /**
     * Retrieves the playlist contents for a specific license.
     *
     * @param id - Unique identifier of the license
     * @returns Observable of the playlist contents payload
     */
    public getLicensePlaylistContents(
        id: string,
        params?: { page?: number; limit?: number },
    ): Observable<ApiGetAllResponse<ApiLicensePlaylistContent>> {
        const cacheKey = `playlistContents-${JSON.stringify(params)}-${id}`;
        return this._sharedService.getCached(this._cache, cacheKey, () =>
            this._http.get<ApiGetAllResponse<ApiLicensePlaylistContent>>(
                `${this._baseUrl}/${id}/playlist-contents`,
                {
                    params: buildQueryParams({
                        page: params?.page ?? 1,
                        limit: params?.limit ?? 10,
                    }),
                },
            ),
        );
    }

    /**
     * Retrieves the device statuses (cached).
     *
     * @returns Observable of the device statuses
     */
    public getDeviceStatuses(id: string): Observable<DeviceStatus> {
        return this._sharedService.getCached(this._cache, `deviceStatuses-${id}`, () =>
            this._http
                .get<ApiSingleResponse<DeviceStatus>>(`${this._baseUrlDeviceStatuses}/${id}`)
                .pipe(map((res) => res.data)),
        );
    }

    /**
     * Sends a player-control event to every license in {@link licenseIds} via
     * `POST /api/device-control` (NTV-493 — see {@link _baseUrlDeviceControl}).
     *
     * @param eventKey - The event to dispatch (`'getDeviceStatus'` or `'reboot'`).
     * @param licenseIds - License IDs of the target devices.
     * @param params - Extra event-specific parameters, if the event needs any.
     * @returns Observable of PulseCore's dispatch ack/read result for the event.
     */
    public sendDeviceControlCommand(
        eventKey: DeviceControlEventName,
        licenseIds: string[],
        params?: Record<string, unknown>,
    ): Observable<unknown> {
        const payload: DeviceControlEventDto = {
            eventKey,
            licenseIds,
            ...(params ? { params } : {}),
        };
        return this._http.post(this._baseUrlDeviceControl, payload);
    }

    /**
     * Reads the live Pi/player status of a license's device from PulseCore — `getDeviceStatus` over
     * `POST /api/device-control`.
     *
     * @param licenseId - UUID of the license to check.
     * @returns Observable of the status reading.
     */
    public checkDeviceStatus(licenseId: string): Observable<ApiDeviceStatusResponse> {
        const payload: DeviceControlEventDto = {
            eventKey: 'getDeviceStatus',
            licenseIds: [licenseId],
        };
        return this._http
            .post<ApiSingleResponse<ApiDeviceStatusResponse>>(this._baseUrlDeviceControl, payload)
            .pipe(map((res) => res.data));
    }

    /**
     * @public
     * @description Triggers an on-device telemetry collection (`gatherTelemetry` over `POST
     * /api/device-control`) for the Check Status action. The response is only the dispatch
     * receipt — once its WS event reports `done`, the real reading is fetched with
     * {@link getTelemetry}.
     * @param licenseId - UUID of the license to gather telemetry for.
     * @returns Observable of the dispatch receipt, flagged `cooledDown` when PulseCore skipped the run.
     */
    public triggerGatherTelemetry(licenseId: string): Observable<ApiGatherTelemetryAck> {
        const payload: DeviceControlEventDto = {
            eventKey: 'gatherTelemetry',
            licenseIds: [licenseId],
        };
        return this._http
            .post<ApiSingleResponse<ApiGatherTelemetryAck>>(this._baseUrlDeviceControl, payload)
            .pipe(map((res) => res.data));
    }

    /**
     * @public
     * @description Reads the device's latest telemetry reading (`getTelemetry` over `POST
     * /api/device-control`) — fired on Single License page load, and again once a
     * {@link triggerGatherTelemetry} dispatch's WS event reports `done`.
     * @param licenseId - UUID of the license to read telemetry for.
     * @returns Observable of the telemetry reading.
     */
    public getTelemetry(licenseId: string): Observable<ApiDeviceTelemetry> {
        const payload: DeviceControlEventDto = {
            eventKey: 'getTelemetry',
            licenseIds: [licenseId],
        };
        return this._http
            .post<ApiSingleResponse<ApiDeviceTelemetry>>(this._baseUrlDeviceControl, payload)
            .pipe(map((res) => res.data));
    }

    /**
     * Retrieves the internet metrics (cached).
     *
     * @returns Observable of the internet metrics
     */
    public getInternetMetrics(id: string): Observable<InternetMetric | null> {
        return this._sharedService.getCached(this._cache, `internetMetrics-${id}`, () =>
            this._http
                .get<ApiGetAllResponse<InternetMetric>>(`${this._baseUrl}/${id}/internet-metrics`)
                .pipe(map((res) => res.data?.[0] ?? null)),
        );
    }

    /**
     * Retrieves the asset and play-time breakdown of a license's whitelisted contents (cached).
     *
     * @param id - The license UUID.
     * @param playlistId - Playlist to narrow the breakdown to; omit for the whole license.
     * @returns Observable of the content stats.
     */
    public getContentStats(id: string, playlistId?: string): Observable<UiLicenseContentStats> {
        const params = buildQueryParams({ playlistId });
        return this._sharedService.getCached(
            this._cache,
            `contentStats-${id}-${playlistId ?? 'all'}`,
            () =>
                this._http
                    .get<ApiSingleResponse<UiLicenseContentStats>>(
                        `${this._baseUrl}/${id}/contents/stats`,
                        { params },
                    )
                    .pipe(map((res) => res.data)),
        );
    }

    /**
     * Retrieves the device info (cached).
     *
     * @returns Observable of the device info
     */
    public getDeviceInfo(id: string): Observable<DeviceInfo> {
        return this._sharedService.getCached(this._cache, `deviceInfo-${id}`, () =>
            this._http
                .get<ApiSingleResponse<DeviceInfo>>(`${this._baseUrlDeviceInfo}/${id}`)
                .pipe(map((res) => res.data)),
        );
    }

    /**
     * Retrieves all device info entries.
     *
     * @returns Observable of all device info
     */
    public getAllDeviceInfo(
        params?: LicenseQueryParams,
    ): Observable<ApiGetAllResponse<DeviceInfo>> {
        const queryParams = buildQueryParams(params);
        return this._http.get<ApiGetAllResponse<DeviceInfo>>(this._baseUrlDeviceInfo, {
            params: queryParams,
        });
    }

    /**
     * Retrieves the player info (cached).
     *
     * @returns Observable of the player info
     */
    public getPlayerInfo(id: string): Observable<PlayerInfo> {
        return this._sharedService.getCached(this._cache, `playerInfo-${id}`, () =>
            this._http
                .get<ApiSingleResponse<PlayerInfo>>(`${this._baseUrl}/${id}/player-info`)
                .pipe(map((res) => res.data)),
        );
    }

    /**
     * Retrieves the timestamp (cached).
     *
     * @returns Observable of the timestamp
     */
    public getTimestamp(id: string): Observable<LicenseTimestamp> {
        return this._sharedService.getCached(this._cache, `timestamp-${id}`, () =>
            this._http
                .get<ApiSingleResponse<LicenseTimestamp>>(`${this._baseUrlTimestamp}/${id}`)
                .pipe(map((res) => res.data)),
        );
    }

    /**
     * Clears the entire cache, or only entries for a specific license ID.
     * Call this when you need to force a fresh API fetch (e.g., after an update).
     *
     * @param id - Optional license ID. If provided, only that license's cache is cleared.
     */
    public clearCache(id?: string): void {
        if (id) {
            for (const key of this._cache.keys()) {
                if (key.endsWith(`-${id}`)) {
                    this._cache.delete(key);
                }
            }
        } else {
            this._cache.clear();
        }
    }

    /**
     * Creates a new license.
     *
     * @param data - License data to create
     * @returns Observable of the created license (includes server-generated fields)
     */
    public create(data: CreateLicenseDto): Observable<ApiLicense> {
        return this._http.post<ApiLicense>(this._baseUrl, data).pipe(tap(() => this.clearCache()));
    }

    /**
     * Updates an existing license.
     *
     * @remarks `PATCH /api/licenses/:id` is partial by contract — send only the fields that
     * changed, not a reconstructed record.
     *
     * @param id - Unique identifier of the license to update
     * @param data - Partial license data to update
     * @returns Observable of the updated license
     */
    public update(id: string, data: UpdateLicenseDto): Observable<ApiLicense> {
        return this._http
            .patch<ApiLicense>(`${this._baseUrl}/${id}`, data)
            .pipe(tap(() => this.clearCache(id)));
    }

    /**
     * Deletes a license by its ID.
     *
     * @param id - Unique identifier of the license to delete
     * @returns Observable of the deletion response
     */
    public delete(id: string): Observable<void> {
        return this._http.delete<void>(`${this._baseUrl}/${id}`).pipe(tap(() => this.clearCache()));
    }

    /**
     * Deletes multiple licenses in a single request.
     *
     * @param ids - Array of license IDs to delete
     * @returns Observable of the bulk deletion response
     */
    public bulkDelete(ids: string[]): Observable<void> {
        return this._http
            .post<void>(`${this._baseUrl}/bulk-delete`, { licenseIds: ids })
            .pipe(tap(() => this.clearCache()));
    }

    /**
     * Creates a centralized reactive stream for fetching and searching licenses.
     *
     * @remarks
     * `sort$` is a stream rather than part of `params` because the header's sort has to reach
     * the API: the list is paginated server-side, so reordering only the rows already loaded
     * would sort a window of the data and leave the rest of the list where it was. Emissions
     * refetch through the same `switchMap` as every other input.
     *
     * `licenseStatus$` and `orderByLicenseStatus$` are streams for the same reason: both are
     * resolved against the *server's* whole result set — one narrows it, the other groups the
     * matching rows at the top — so applying either client-side would only touch the page already
     * loaded.
     *
     * `searchFields` is static rather than a stream: it scopes which columns a page searches and
     * never changes after the page mounts. It falls back to `LICENSE_SEARCH_FIELDS`.
     *
     * `searchDebounceMs` defaults to 2000; pages whose searchbar already debounces pass a lower one.
     *
     * @param config - The streams for search, refresh, filters, sort, status and status ordering.
     * @returns Observable of mapped UI licenses
     */
    public getLicensesStream(config: {
        searchTerm$: Observable<string>;
        refreshTrigger$: Observable<number>;
        filters$: Observable<QueryFilter>;
        timezoneId$?: Observable<number | null>;
        page$?: Observable<number>;
        limit$?: Observable<number>;
        sort$?: Observable<Pick<BaseQueryParams, 'sortBy' | 'sortOrder'>>;
        licenseStatus$?: Observable<LicenseStatusFilter[] | null>;
        orderByLicenseStatus$?: Observable<LicenseStatusOrderBy | null>;
        params?: BaseQueryParams;
        searchFields?: readonly string[];
        searchDebounceMs?: number;
    }): Observable<PaginatedResponse<UILicense>> {
        const debouncedSearch$ = config.searchTerm$.pipe(
            debounceTime(config.searchDebounceMs ?? 2000),
            distinctUntilChanged(),
        );
        const timezoneId$ = config.timezoneId$ || of(null);
        const page$ = config.page$ || of(1);
        const limit$ = config.limit$ || of(10);
        const sort$ = config.sort$ || of({});
        const searchFields = config.searchFields ?? LICENSE_SEARCH_FIELDS;
        const licenseStatus$ = config.licenseStatus$ || of(null);
        const statusOrder$ = config.orderByLicenseStatus$ || of(null);

        return combineLatest([
            debouncedSearch$,
            config.refreshTrigger$,
            config.filters$,
            timezoneId$,
            page$,
            limit$,
            sort$,
            licenseStatus$,
            statusOrder$,
        ]).pipe(
            // Defer emissions to next tick to avoid ExpressionChangedAfterItHasBeenCheckedError (NG0100)
            delay(0),
            switchMap((sources) => {
                const [
                    searchTerm,
                    _,
                    apiFilters,
                    timezoneId,
                    page,
                    limit,
                    sort,
                    statuses,
                    statusOrder,
                ] = sources;

                // If timezone filter is active, resolve hostLocationIds first
                const hostLocationIds$ =
                    timezoneId !== null
                        ? fetchAllBatch<ApiHostLocation, BaseQueryParams>(
                              (p: BaseQueryParams) => this._hostsService.getAll(p),
                              { filters: { timezoneId: { _eq: timezoneId } } },
                              { maxRecords: 10000 },
                          ).pipe(
                              map((response: ApiHostLocation[]) =>
                                  response.map((host: ApiHostLocation) => host.hostLocationId),
                              ),
                              catchError((error) => {
                                  Logger.error(
                                      'LicensesService',
                                      'Error resolving host locations:',
                                      error,
                                  );
                                  return of([] as string[]);
                              }),
                          )
                        : of(null as string[] | null);

                return hostLocationIds$.pipe(
                    switchMap((hostLocationIds: string[] | null) => {
                        if (hostLocationIds !== null && hostLocationIds.length === 0) {
                            return of({
                                data: [],
                                total: 0,
                                page: 1,
                                pageSize: 0,
                            } as PaginatedResponse<UILicense>);
                        }

                        const finalFilters = { ...(apiFilters as Record<string, any>) };
                        if (hostLocationIds !== null) {
                            finalFilters['hostLocationId'] = { _in: hostLocationIds };
                        }

                        return this.getAll({
                            ...config.params,
                            ...sort,
                            filters: finalFilters,
                            search: searchTerm || undefined,
                            searchFields: searchTerm ? searchFields.join(',') : undefined,
                            page,
                            limit,
                            licenseStatus: statuses?.length ? statuses : undefined,
                            orderByLicenseStatus: statusOrder ?? undefined,
                        } as LicenseQueryParams).pipe(
                            catchError((error: unknown) => {
                                Logger.error('LicensesService', 'Error fetching licenses:', error);
                                // Return an empty API shape compatible with ApiGetAllResponse
                                return of({
                                    data: [],
                                    meta: {
                                        timestamp: '',
                                        statusCode: 500,
                                        pagination: {
                                            totalCount: 0,
                                            page: 1,
                                            limit: 0,
                                            totalPages: 0,
                                            hasNextPage: false,
                                            hasPreviousPage: false,
                                        },
                                    },
                                } as ApiGetAllResponse<ApiLicense>);
                            }),
                            map((res: ApiGetAllResponse<ApiLicense>) => {
                                const mapped = res.data.map((l: ApiLicense) => this.mapToUI(l));
                                return {
                                    data: mapped,
                                    total: res.meta?.pagination?.totalCount ?? mapped.length,
                                    page: res.meta?.pagination?.page ?? 1,
                                    pageSize: res.meta?.pagination?.limit ?? mapped.length,
                                } as PaginatedResponse<UILicense>;
                            }),
                        );
                    }),
                );
            }),
        );
    }

    /**
     * Retrieves the distinct player *server* versions in use across licenses.
     *
     * @returns Observable of the version list, used to build the "Player Server" filter group.
     */
    public getLicensePlayerServerVersions(): Observable<ApiGetAllResponse<ApiPlayerVersion>> {
        return this._http.get<ApiGetAllResponse<ApiPlayerVersion>>(
            `${this._baseUrl}/player-server-versions`,
        );
    }

    /**
     * Retrieves the distinct player *UI* versions in use across licenses.
     *
     * @returns Observable of the version list, used to build the "Player UI" filter group.
     */
    public getLicensePlayerUiVersions(): Observable<ApiGetAllResponse<ApiPlayerVersion>> {
        return this._http.get<ApiGetAllResponse<ApiPlayerVersion>>(
            `${this._baseUrl}/player-ui-versions`,
        );
    }

    /**
     * Retrieves playlists screens for a specific license
     *
     * @param licenseId - The license Id
     */
    public getPlaylistScreensByLicenseId(
        licenseId: string,
    ): Observable<ApiSingleResponse<ApiScreenInfo>> {
        return this._sharedService.getCached(this._cache, `screens-${licenseId}`, () =>
            this._http.get<ApiSingleResponse<ApiScreenInfo>>(
                `${this._baseUrl}/${licenseId}/screens`,
            ),
        );
    }

    /**
     * Maps the raw API license data to a flat UI-friendly format for the table component.
     *
     * @param license - The raw license data from the API.
     * @returns Mapped UI license object.
     */
    public mapToUI(license: ApiLicense): UILicense {
        const desk = license.anyDesk;
        const anydeskId =
            (desk?.id != null && String(desk.id).trim() !== '' ? String(desk.id).trim() : null) ??
            (license.deviceInfo?.anydeskId != null &&
            String(license.deviceInfo.anydeskId).trim() !== ''
                ? String(license.deviceInfo.anydeskId).trim()
                : null);

        const anydeskRows: UILicense['anydesk'] = [{ label: 'ID', value: anydeskId ?? null }];
        const pw = desk?.password != null ? String(desk.password).trim() : '';
        if (pw) {
            anydeskRows.push({ label: 'PW', value: pw });
        }

        const displayFromDevice =
            license.deviceStatus != null
                ? license.deviceStatus.displayStatus
                    ? 'ON'
                    : 'OFF'
                : undefined;
        const displayFromStatus = license.status?.statusLabel?.trim();

        const owner = license.owner;
        const ownerLabel =
            owner != null
                ? [owner.firstName, owner.lastName]
                      .filter((x) => (x ?? '').trim())
                      .join(' ')
                      .trim() ||
                  owner.emailAddress?.trim() ||
                  owner.username?.trim()
                : '';

        const tagChips: UILicenseTag[] = Array.isArray(license.tags)
            ? license.tags
                  .map((tag) => mapLicenseTag(tag))
                  .filter((tag): tag is UILicenseTag => tag !== null)
            : [];

        return {
            id: license.licenseId ?? '',
            screenshot: license.screenshotUrl ?? undefined,
            displayStatus: displayFromDevice ?? displayFromStatus ?? 'OFF',
            licenseKey: license.licenseKey ?? '',
            licenseKeyStatus: (() => {
                if (license.statusId === 5) return 'Disabled';
                if (license.statusId === 3) return 'Unassigned';
                if (!license.hostLocationId) return 'Unassigned';
                if (license.statusId === 4) return 'Pending Install';
                if (!license.deviceInfo?.serialKey) return 'Pending';
                const ds = license.deviceStatus;
                if (!ds || (!ds.piStatus && !ds.playerStatus)) return 'Inactive';
                if (ds.piStatus && ds.playerStatus) return 'Active';
                return 'Inactive';
            })(),
            dealer: ownerLabel || undefined,
            ownerId: license.ownerId ?? owner?.userId,
            host: license.hostLocation?.hostLocationName,
            businessHours: parseBusinessHours(
                license.businessHours ?? license.hostLocation?.businessHours,
            ),
            hostAddress: license.hostLocation?.addressLine1,
            hostTimezoneId: license.hostLocation?.timezoneId,
            macAddress: license.deviceInfo?.macAddress ?? undefined,
            anydesk: anydeskRows,
            tags: tagChips,
            alias: license.alias ?? undefined,
            installationDate: license.installDate
                ? formatDateDisplay(new Date(license.installDate))
                : undefined,
            createdDate: license.createdAt
                ? formatDateDisplay(new Date(license.createdAt))
                : undefined,
            screen: license.screen?.screenName ?? undefined,
            screenId: license.screen?.screenId ?? undefined,
            screenTypeId: license.screen?.screenTypeId ?? undefined,
            internetType: license.internetMetric?.internetType ?? undefined,
            internetSpeed: this.rateInternetSpeed(license.internetMetric?.downloadMbps),
            lastStartup: formatDateTimeShort(license.licenseTimestamp?.timeIn),
            lastDisconnected: formatDateTimeShort(license.licenseTimestamp?.timeOut),
            installRequestDate: license.installRequestDate
                ? formatDateDisplay(new Date(license.installRequestDate))
                : undefined,
            installDateRaw: license.installDate ?? null,
            installRequestDateRaw: license.installRequestDate ?? null,
        };
    }

    /**
     * Rates a download reading as `Good` or `Poor` against {@link LOW_SPEED_THRESHOLD_MBPS}.
     *
     * @description Missing or unparsable readings stay `'—'`; nothing measured is not slow.
     * @param mbps - Megabits per second from `internetMetric`.
     * @returns `'Good'`, `'Poor'`, or `'—'`.
     */
    private rateInternetSpeed(mbps: string | number | null | undefined): string {
        if (mbps == null || mbps === '') return '—';

        const value = Number(mbps);
        if (!Number.isFinite(value)) return '—';

        return value < LOW_SPEED_THRESHOLD_MBPS ? 'Poor' : 'Good';
    }

    /**
     * Retrieves all generic checklists, with optional cache bypassing.

     *
     * @param {boolean} [forceRefresh=false] - If true, clears the local 'allChecklists' cache
     * and forces a fresh network request.
     *
     * @returns {Observable<ApiGetAllResponse<ApiChecklists>>} An observable containing the
     * paginated checklist response.
     */
    public getAllChecklists(forceRefresh = false): Observable<ApiGetAllResponse<ApiChecklists>> {
        if (forceRefresh) {
            this._cache.delete('allChecklists');
        }
        return this._sharedService.getCached(this._cache, 'allChecklists', () =>
            this._http.get<ApiGetAllResponse<ApiChecklists>>(
                `${this._baseUrlChecklist}?t=${new Date().getTime()}`,
            ),
        );
    }

    /**
     * Creates a new generic checklist.
     * @param data The payload containing checklist details.
     * @returns An observable of the created ApiChecklists instance.
     */
    public createChecklist(data: CreateChecklistDto): Observable<ApiChecklists> {
        return this._http
            .post<ApiChecklists>(this._baseUrlChecklist, data)
            .pipe(tap(() => this._cache.delete('allChecklists')));
    }

    /**
     * Updates an existing generic checklist by its ID.
     * @param id The unique identifier of the checklist to update.
     * @param data The payload containing updated checklist details.
     * @returns An observable of the updated ApiChecklists instance.
     */
    public updateChecklistById(id: string, data: CreateChecklistDto): Observable<ApiChecklists> {
        return this._http
            .patch<ApiChecklists>(`${this._baseUrlChecklist}/${id}`, data)
            .pipe(tap(() => this._cache.delete('allChecklists')));
    }

    /**
     * Deletes a generic checklist by its ID.
     * @param id The unique identifier of the checklist to delete.
     * @returns An observable that completes upon successful deletion.
     */
    public deleteChecklistById(id: string): Observable<void> {
        return this._http
            .delete<void>(`${this._baseUrlChecklist}/${id}`)
            .pipe(tap(() => this._cache.delete('allChecklists')));
    }

    /**
     * Retrieves all entity checklists.
     * @returns An observable containing the response wrapper with the array of entity checklists.
     */
    public getAllEntityChecklists(): Observable<ApiGetAllResponse<ApiEntityChecklist>> {
        return this._http.get<ApiGetAllResponse<ApiEntityChecklist>>(this._baseUrlEntityChecklist);
    }

    /**
     * Creates a new entity checklist (mapping a generic checklist to a specific entity target).
     * @param data The payload containing entity checklist details.
     * @returns An observable of the created ApiEntityChecklist instance.
     */
    public createEntityChecklist(data: CreateEntityChecklistDto): Observable<ApiEntityChecklist> {
        return this._http.post<ApiEntityChecklist>(this._baseUrlEntityChecklist, data);
    }

    /**
     * Updates an existing entity checklist by its ID.
     * @param id The unique identifier of the entity checklist to update.
     * @param data The payload containing updated entity checklist details.
     * @returns An observable of the updated ApiEntityChecklist instance.
     */
    public updateEntityChecklistById(
        id: string,
        data: CreateEntityChecklistDto,
    ): Observable<ApiEntityChecklist> {
        return this._http.patch<ApiEntityChecklist>(`${this._baseUrlEntityChecklist}/${id}`, data);
    }

    /**
     * Deletes an entity checklist by its ID.
     * @param id The unique identifier of the entity checklist to delete.
     * @returns An observable that completes upon successful deletion.
     */
    public deleteEntityChecklistById(id: string): Observable<void> {
        return this._http.delete<void>(`${this._baseUrlEntityChecklist}/${id}`);
    }

    public generateLicenses(data: { licenseCount: number; ownerId: string }) {
        return this._http.post(this._baseUrl, data).pipe(tap(() => this.clearCache()));
    }

    /** ================================ Device Linking ==================================== */

    /**
     * Links a license to whichever device is currently displaying the given pairing code, via
     * `POST /api/licenses/{licenseId}/link`
     *
     * @remarks
     * The returned ack only means PulseCore accepted the delivery request — the license key still
     * has to reach the device, and the device still has to check in on its own before pairing is
     * real. Follow this call with {@link pollLicenseDevicePairing} to detect actual completion.
     *
     * A `404` means no device is currently showing that code (expired, mistyped, or the device is
     * not in pairing mode).
     *
     * @param licenseId - UUID of the license to link.
     * @param data - The pairing code shown on the device.
     * @returns Observable of the pass-through pairing acknowledgement.
     */
    public linkLicenseToDevice(
        licenseId: string,
        data: LinkLicenseDeviceDto,
    ): Observable<LinkLicenseDeviceAck | null> {
        return this._http.post<LinkLicenseDeviceAck | null>(
            `${this._baseUrl}/${licenseId}/link`,
            data,
        );
    }

    /**
     * Retrieves the device info attached to a license, or `null` when no device has connected yet.
     *
     * @remarks
     * Deliberately uncached — this is the endpoint the pairing flow polls, so every call has to hit
     * the network. A `404` (no device attached yet) is normal here and resolves to `null` rather
     * than erroring; other failures are logged and also resolve to `null` so a transient error does
     * not tear down a poll loop.
     *
     * Unlike `/api/device-info/:id`, this route is documented as returning the `DeviceInfoDto`
     * directly. It is read as either shape because the whole pairing handshake hinges on it, and an
     * unexpected envelope would otherwise read as "never paired" until the poll timed out.
     *
     * @param licenseId - Unique identifier of the license.
     * @returns Observable of the device info, or `null` when nothing is attached.
     */
    public getLicenseDeviceInfo(licenseId: string): Observable<DeviceInfo | null> {
        return this._http
            .get<ApiSingleResponse<DeviceInfo> | DeviceInfo | null>(
                `${this._baseUrl}/${licenseId}/device-info`,
            )
            .pipe(
                map((res) => {
                    if (!res) return null;
                    return 'data' in res ? (res.data ?? null) : res;
                }),
                catchError((err: unknown) => {
                    if (!(err instanceof HttpErrorResponse) || err.status !== 404) {
                        Logger.error('LicensesService', 'Error fetching license device info:', err);
                    }
                    return of(null);
                }),
            );
    }

    /**
     * Polls `device-info` until a device attaches itself to the license, then completes.
     *
     * @remarks
     * `device_info.serialKey` is written by exactly one code path — the device's own check-in after
     * it has received the license key — which makes it the confirmed signal that pairing finished.
     * `isRegistered`, `licenseStatus` and the license `state` field are **not** reliable here;
     * nothing in the pairing path sets them.
     *
     * Errors with a `TimeoutError` when no device attaches within the timeout window. Clears the
     * license's cache entries on success so subsequent reads see the paired record.
     *
     * @param licenseId - Unique identifier of the license being paired.
     * @param options - Optional poll interval and timeout overrides, in milliseconds.
     * @returns Observable that emits the attached device info exactly once, then completes.
     */
    public pollLicenseDevicePairing(
        licenseId: string,
        options?: { intervalMs?: number; timeoutMs?: number },
    ): Observable<DeviceInfo> {
        const intervalMs = options?.intervalMs ?? this._pairingPollIntervalMs;
        const timeoutMs = options?.timeoutMs ?? this._pairingPollTimeoutMs;

        return timer(0, intervalMs).pipe(
            switchMap(() => this.getLicenseDeviceInfo(licenseId)),
            filter(
                (info): info is DeviceInfo => (info?.serialKey ?? '').toString().trim().length > 0,
            ),
            take(1),
            timeout({ first: timeoutMs }),
            tap(() => this.clearCache(licenseId)),
        );
    }
}
