/** Angular Imports */
import { HttpClient } from '@angular/common/http';
import { inject, Injectable, signal } from '@angular/core';
import { catchError, map, Observable, of, switchMap, tap } from 'rxjs';

/** Third Party Imports */
import { Playlist, PlaylistContent, ZoneData } from '@ntv360/component-pantry';

/** Core Imports */
import { DeviceControlService, DeviceControlTriggerResult, PlayerEventsSocketService } from '@core';
import { RetryPlaylistPushDto } from '@core/dto';

/** Shared Imports */
import { buildQueryParams, fetchAllBatch, getContentType } from '@shared/utils';

/** Local Imports */
import { ApiGetAllResponse, ApiSingleResponse } from '../../interfaces';
import { ApiPlaylistContent } from '../playlists.interface';
import {
    PLAYLIST_SCREEN_EMPTY_VALUE,
    PREVIEW_CANVAS_HEIGHT,
    PREVIEW_CANVAS_WIDTH,
    PREVIEW_ZONE_DEFAULT_BACKGROUND,
    PUSH_HOSTS_PAGE_SIZE,
} from './playlist-screens.constant';
import {
    ApiPlaylistHost,
    ApiPlaylistHostsResponse,
    ApiPlaylistPushStatus,
    ApiPlaylistScreen,
    ApiPlaylistScreenLicense,
    ApiPlaylistScreenPreviewZone,
    PlaylistPushUpdatesPayload,
    PlaylistScreenPreviewRequest,
    PlaylistScreensPushResult,
    PlaylistScreensQuery,
    PreviewCanvas,
    UiPlaylistHostGroup,
    UiPlaylistHostsPage,
    UiPlaylistScreen,
    UiPlaylistScreensPage,
    UiScreenPreview,
} from './playlist-screens.interface';

/** Assigned hosts and screens, live previews and pushes for the Single Playlist Screens tab. */
@Injectable({ providedIn: 'root' })
export class PlaylistScreensService {
    /** Injected http service for api calls */
    private readonly _http = inject(HttpClient);

    /** Base endpoint for the playlists routes */
    private readonly _basePlaylistEndpoint: string = '/api/playlists';

    /** Triggers PulseCore device actions (e.g. `updateContent`) */
    private readonly deviceControl = inject(DeviceControlService);

    /** Live per-device progress/outcome for a triggered action */
    private readonly playerEvents = inject(PlayerEventsSocketService);

    /** Pushes sent this session; open previews key their refetch off it */
    public readonly pushVersion = signal<number>(0);

    /**
     * @public
     * @description Fetches one page of hosts with their assigned screens and the playlist's license total.
     * @param playlistId - UUID of the playlist
     * @param query - Page, limit and search keyword
     * @returns Observable emitting the mapped hosts page
     */
    public getPlaylistHosts(
        playlistId: string,
        query: PlaylistScreensQuery,
    ): Observable<UiPlaylistHostsPage> {
        return this._http
            .get<ApiPlaylistHostsResponse>(`${this._basePlaylistEndpoint}/${playlistId}/hosts`, {
                params: buildQueryParams(query),
            })
            .pipe(
                map((response) => ({
                    hosts: response.data.map((host) => this.toHostGroup(host)),
                    totalHosts: response.meta.pagination.totalCount,
                    totalLicenseCount: response.meta.pagination.totalLicenseCount,
                })),
            );
    }

    /**
     * @public
     * @description Counts the distinct licenses across every screen of a playlist from its hosts.
     * @param playlistId - UUID of the playlist
     * @returns Observable emitting the playlist's license total
     */
    public getTotalLicenseCount(playlistId: string): Observable<number> {
        return this.getAllLicenseIds(playlistId).pipe(map((licenseIds) => licenseIds.length));
    }

    /**
     * @public
     * @description Fetches one page of the playlist's assigned screens.
     * @param playlistId - UUID of the playlist
     * @param query - Page, limit, search keyword and sort
     * @returns Observable emitting the mapped screens page
     */
    public getPlaylistScreens(
        playlistId: string,
        query: PlaylistScreensQuery,
    ): Observable<UiPlaylistScreensPage> {
        return this._http
            .get<ApiGetAllResponse<ApiPlaylistScreen>>(
                `${this._basePlaylistEndpoint}/${playlistId}/screens`,
                { params: buildQueryParams(query) },
            )
            .pipe(
                map((response) => {
                    const screens = response.data.flatMap((screen) =>
                        this.toScreenLicenseRows(screen),
                    );
                    const apiTotal = response.meta.pagination.totalCount;
                    const isAllLoaded = response.data.length >= apiTotal;
                    return {
                        screens,
                        totalScreens: isAllLoaded
                            ? screens.length
                            : Math.max(apiTotal, screens.length + 1),
                    };
                }),
            );
    }

    /**
     * @public
     * @description Fetches every license assigned to a playlist from
     * `GET /api/playlists/:id/hosts`, one row per license — the Add Content Settings step's Play
     * Where whitelist.
     * @param playlistId - UUID of the playlist
     * @returns Observable emitting the license rows, or an empty list on error
     */
    public getAssignedScreens(playlistId: string): Observable<UiPlaylistScreen[]> {
        return this._http
            .get<ApiPlaylistHostsResponse>(`${this._basePlaylistEndpoint}/${playlistId}/hosts`)
            .pipe(
                map((res) => (res.data ?? []).flatMap((host) => this.toLicenseRows(host))),
                catchError(() => of([])),
            );
    }

    /**
     * @public
     * @description Fetches the live zone layout of one screen with this playlist's contents.
     * @param request - Playlist, screen and the session's push version
     * @returns Observable emitting the screen's preview
     */
    public getScreenPreview(request: PlaylistScreenPreviewRequest): Observable<UiScreenPreview> {
        const { playlistId, screenId } = request;
        return this._http
            .get<ApiSingleResponse<ApiPlaylistScreenPreviewZone[]>>(
                `${this._basePlaylistEndpoint}/${playlistId}/screens/${screenId}/preview`,
            )
            .pipe(
                map((response) => {
                    const canvas = this.toPreviewCanvas(response.data);
                    return {
                        screenId,
                        zones: response.data.map((zone) => this.toZone(zone, canvas)),
                        playlists: this.toPreviewPlaylists(response.data),
                    };
                }),
            );
    }

    /**
     * @public
     * @description Sends `updateContent` to the given licenses, or to every playlist license when
     * none are given, then waits for each dispatched device's real outcome over
     * {@link PlayerEventsSocketService} — the REST response alone only confirms dispatch.
     * @param payload - Playlist and target licenses
     * @returns Observable emitting how many licenses the update was dispatched to, which were
     * skipped, the request ID, and how many failed or never reported back
     */
    public pushUpdates(payload: PlaylistPushUpdatesPayload): Observable<PlaylistScreensPushResult> {
        const licenseIds$ = payload.licenseIds
            ? of(payload.licenseIds)
            : this.getAllLicenseIds(payload.playlistId);

        return licenseIds$.pipe(
            switchMap((licenseIds) => this.pushContentUpdate(licenseIds)),
            tap(() => this.pushVersion.update((version) => version + 1)),
        );
    }

    /**
     * Sends `updateContent` like {@link pushUpdates}, but returns as soon as it is dispatched
     * instead of waiting for the devices. Their progress is read from {@link getPushStatus}.
     *
     * @param payload - Playlist and target licenses.
     * @returns How many licenses the update was dispatched to, and which were skipped.
     */
    public startPushUpdates(
        payload: PlaylistPushUpdatesPayload,
    ): Observable<PlaylistScreensPushResult> {
        const licenseIds$ = payload.licenseIds
            ? of(payload.licenseIds)
            : this.getAllLicenseIds(payload.playlistId);

        return licenseIds$.pipe(
            switchMap((licenseIds) => {
                if (!licenseIds.length) return of(this.toPushResult(licenseIds, { skipped: [] }));
                for (const licenseId of licenseIds) this.playerEvents.subscribeToLicense(licenseId);
                return this.deviceControl
                    .trigger('updateContent', licenseIds, { forceFull: false })
                    .pipe(map((receipt) => this.toPushResult(licenseIds, receipt)));
            }),
            tap(() => this.pushVersion.update((version) => version + 1)),
        );
    }

    /**
     * Fetches where every license of the playlist stands in its latest push.
     *
     * @param playlistId - UUID of the playlist.
     * @returns The latest push with its hosts and licenses.
     */
    public getPushStatus(playlistId: string): Observable<ApiPlaylistPushStatus> {
        return this._http
            .get<ApiSingleResponse<ApiPlaylistPushStatus>>(
                `${this._basePlaylistEndpoint}/${playlistId}/push-status`,
            )
            .pipe(map((response) => response.data));
    }

    /**
     * Sends the update again to licenses whose push failed.
     *
     * @param playlistId - UUID of the playlist.
     * @param dto - Licenses to retry; none retries every failed license.
     * @returns The push status after the retry was dispatched.
     */
    public retryPush(
        playlistId: string,
        dto: RetryPlaylistPushDto,
    ): Observable<ApiPlaylistPushStatus> {
        return this._http
            .post<ApiSingleResponse<ApiPlaylistPushStatus>>(
                `${this._basePlaylistEndpoint}/${playlistId}/push-status/retry`,
                dto,
            )
            .pipe(map((response) => response.data));
    }

    /**
     * @public
     * @description Sends `updateContent` to the given licenses and waits for each device's outcome.
     * @param licenseIds - Licenses to update
     * @returns Observable emitting how many licenses the update was dispatched to, which were
     * skipped, the request ID, and how many failed or never reported back
     */
    public pushContentUpdate(licenseIds: string[]): Observable<PlaylistScreensPushResult> {
        if (!licenseIds.length) return of(this.toPushResult(licenseIds, { skipped: [] }));

        for (const licenseId of licenseIds) this.playerEvents.subscribeToLicense(licenseId);

        return this.deviceControl.trigger('updateContent', licenseIds, { forceFull: false }).pipe(
            switchMap((receipt) => {
                // Skipped licenses were never dispatched to, so they never report
                // back — only wait on the ones that were.
                const dispatchedCount = licenseIds.length - receipt.skipped.length;
                if (!receipt.ack || dispatchedCount <= 0)
                    return of(this.toPushResult(licenseIds, receipt));

                return this.playerEvents
                    .waitForOutcome(receipt.ack.reqId, dispatchedCount)
                    .pipe(map((outcome) => this.toPushResult(licenseIds, receipt, outcome)));
            }),
        );
    }

    /**
     * @private
     * @description Collects the distinct license IDs across every host and screen of a playlist.
     * @param playlistId - UUID of the playlist
     * @returns Observable emitting the playlist's license IDs
     */
    private getAllLicenseIds(playlistId: string): Observable<string[]> {
        return fetchAllBatch(
            (query: PlaylistScreensQuery) =>
                this._http.get<ApiGetAllResponse<ApiPlaylistHost>>(
                    `${this._basePlaylistEndpoint}/${playlistId}/hosts`,
                    { params: buildQueryParams(query) },
                ),
            { page: 1, limit: PUSH_HOSTS_PAGE_SIZE },
            { pageSize: PUSH_HOSTS_PAGE_SIZE },
        ).pipe(
            map((hosts) => [
                ...new Set(
                    hosts.flatMap((host) =>
                        (host.screens ?? []).flatMap((screen) =>
                            (screen.licenses ?? []).map((license) => license.licenseId),
                        ),
                    ),
                ),
            ]),
        );
    }

    /**
     * @private
     * @description Maps a device control receipt and the devices' reported outcome to the push result.
     * @param licenseIds - Licenses the push targeted
     * @param receipt - Ack and skipped licenses from `POST /device-control`
     * @param outcome - Failed tally and whether the wait timed out; none when nothing was dispatched
     * @returns How many licenses the update was dispatched to, which were skipped, the request ID,
     * and how many failed or never reported back
     */
    private toPushResult(
        licenseIds: string[],
        receipt: DeviceControlTriggerResult,
        outcome: { failedCount: number; timedOut: boolean } = { failedCount: 0, timedOut: false },
    ): PlaylistScreensPushResult {
        return {
            licenseCount: receipt.ack ? licenseIds.length - receipt.skipped.length : 0,
            skipped: receipt.skipped,
            pushedAt: new Date().toISOString(),
            reqId: receipt.ack?.reqId ?? null,
            failedCount: outcome.failedCount,
            timedOut: outcome.timedOut,
        };
    }

    /**
     * @private
     * @description Maps an API host to a grid view host row.
     * @param host - Host from `GET /playlists/:id/hosts`
     * @returns The host row with its mapped screens
     */
    private toHostGroup(host: ApiPlaylistHost): UiPlaylistHostGroup {
        return {
            hostId: host.hostLocationId,
            hostName: host.hostLocationName,
            licenseCount: host.licenseCount,
            screens: host.screens.map((screen) => this.toScreen(screen)),
            licenses: this.toLicenseRows(host),
        };
    }

    /**
     * @private
     * @description Maps an API screen to the row shape both views render.
     * @param screen - Screen from the hosts or screens endpoint
     * @returns The screen row
     */
    private toScreen(screen: ApiPlaylistScreen): UiPlaylistScreen {
        const licenses = screen.licenses ?? [];
        return {
            id: screen.screenId,
            screenId: screen.screenId,
            screenName: screen.screenName,
            licenseIds: licenses.map((license) => license.licenseId),
            licenseId: licenses[0]?.licenseId ?? '',
            licenseKey:
                licenses.map((license) => license.licenseKey).join(', ') ||
                PLAYLIST_SCREEN_EMPTY_VALUE,
            dealerId: screen.ownerId,
            dealer: screen.ownerName || PLAYLIST_SCREEN_EMPTY_VALUE,
            hostId: screen.hostLocationId,
            host: screen.hostLocationName || PLAYLIST_SCREEN_EMPTY_VALUE,
            type: screen.screenTypeName || PLAYLIST_SCREEN_EMPTY_VALUE,
            template: screen.templateName || PLAYLIST_SCREEN_EMPTY_VALUE,
            createdBy: screen.createdByName || PLAYLIST_SCREEN_EMPTY_VALUE,
        };
    }

    /**
     * @private
     * @description Maps one API screen to a row per license; a screen with no license keeps one row.
     * @param screen - Screen from the screens endpoint
     * @returns The screen's licenses as rows
     */
    private toScreenLicenseRows(screen: ApiPlaylistScreen): UiPlaylistScreen[] {
        const licenses = screen.licenses ?? [];
        if (!licenses.length) return [this.toScreen(screen)];
        return licenses.map((license) =>
            this.toLicenseRow(
                {
                    hostLocationId: screen.hostLocationId,
                    hostLocationName: screen.hostLocationName ?? PLAYLIST_SCREEN_EMPTY_VALUE,
                    licenseCount: licenses.length,
                    screens: [screen],
                },
                screen,
                license,
            ),
        );
    }

    /**
     * @private
     * @description Maps one API host to a row per license, across all its screens.
     * @param host - Host from `GET /playlists/:id/hosts`
     * @returns The host's licenses as rows
     */
    private toLicenseRows(host: ApiPlaylistHost): UiPlaylistScreen[] {
        return (host.screens ?? []).flatMap((screen) =>
            (screen.licenses ?? []).map((license) => this.toLicenseRow(host, screen, license)),
        );
    }

    /**
     * @private
     * @description Maps one license of a host's screen to a row.
     * @param host - Host the screen is installed at
     * @param screen - Screen the license drives
     * @param license - The license itself
     * @returns The license row
     */
    private toLicenseRow(
        host: ApiPlaylistHost,
        screen: ApiPlaylistScreen,
        license: ApiPlaylistScreenLicense,
    ): UiPlaylistScreen {
        const licenseId = license.licenseId ?? '';
        return {
            ...this.toScreen(screen),
            id: licenseId,
            licenseIds: [licenseId],
            licenseId,
            licenseKey: license.licenseKey || PLAYLIST_SCREEN_EMPTY_VALUE,
            hostId: host.hostLocationId,
            host: host.hostLocationName,
            alias: license.alias ?? '',
            isActive: license.isActivated ?? false,
            licenseStatus: license.isActivated ? 'Active' : 'Inactive',
        };
    }

    /**
     * Sizes the template canvas from its zones: 1920×1080, grown to fit larger ones.
     * @param zones - Zones from the preview endpoint
     * @returns The canvas size the zone coordinates are measured against
     */
    private toPreviewCanvas(zones: ApiPlaylistScreenPreviewZone[]): PreviewCanvas {
        return {
            width: Math.max(PREVIEW_CANVAS_WIDTH, ...zones.map((zone) => zone.xPos + zone.width)),
            height: Math.max(
                PREVIEW_CANVAS_HEIGHT,
                ...zones.map((zone) => zone.yPos + zone.height),
            ),
        };
    }

    /**
     * Maps a preview zone to the pantry shape, scaled into 1920×1080 template space.
     * @param zone - Zone from the preview endpoint
     * @param canvas - Canvas the zone's coordinates are measured against
     * @returns The positioned zone, linked to its playlist when it plays one
     */
    private toZone(zone: ApiPlaylistScreenPreviewZone, canvas: PreviewCanvas): ZoneData {
        const scaleX = PREVIEW_CANVAS_WIDTH / canvas.width;
        const scaleY = PREVIEW_CANVAS_HEIGHT / canvas.height;
        return {
            id: zone.templateZoneId,
            name: zone.name,
            backgroundColor: zone.background || PREVIEW_ZONE_DEFAULT_BACKGROUND,
            xPos: zone.xPos * scaleX,
            yPos: zone.yPos * scaleY,
            width: zone.width * scaleX,
            height: zone.height * scaleY,
            zIndex: zone.order,
            containerWidth: PREVIEW_CANVAS_WIDTH,
            containerHeight: PREVIEW_CANVAS_HEIGHT,
            playlistId: zone.playlistId ?? undefined,
        };
    }

    /**
     * @private
     * @description Collects the distinct playlists the preview zones play, with their contents.
     * @param zones - Zones from the preview endpoint
     * @returns One pantry playlist per playlist ID found on the zones
     */
    private toPreviewPlaylists(zones: ApiPlaylistScreenPreviewZone[]): Playlist[] {
        const playlists = new Map<string, Playlist>();
        for (const zone of zones) {
            if (!zone.playlistId || playlists.has(zone.playlistId)) continue;
            playlists.set(zone.playlistId, {
                id: zone.playlistId,
                name: zone.playlistName ?? '',
                contents: zone.contents.map((content) => this.toPreviewContent(content)),
            });
        }
        return [...playlists.values()];
    }

    /**
     * @private
     * @description Maps a playlist content row to the pantry content the zone plays.
     * @param content - Playlist content with its resolved media
     * @returns The playable content item
     */
    private toPreviewContent(content: ApiPlaylistContent): PlaylistContent {
        const media = content.contents?.[0];
        return {
            id: content.playlistContentId,
            title: media?.title ?? '',
            type: this.toPreviewContentType(content),
            src: media?.url ?? '',
            thumbnail: media?.thumbnail ?? media?.url ?? '',
            duration: content.duration ?? media?.duration,
        };
    }

    /**
     * @private
     * @description Resolves a content row's pantry type, detecting videos from the media file.
     * @param content - Playlist content with its resolved media
     * @returns The pantry content type, defaulting to `IMAGE`
     */
    private toPreviewContentType(content: ApiPlaylistContent): PlaylistContent['type'] {
        const media = content.contents?.[0];
        const fileType = media?.fileType ?? media?.fileName;
        if (fileType && getContentType(fileType) === 'video') return 'VIDEO';
        switch (content.contentType?.toUpperCase()) {
            case 'VIDEO':
                return 'VIDEO';
            case 'FEED':
                return 'FEED';
            case 'TEXT':
                return 'TEXT';
            case 'FILLER':
                return 'FILLER';
            default:
                return 'IMAGE';
        }
    }
}
