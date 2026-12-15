/** Angular Imports */
import { HttpClient, HttpResponse } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { map, Observable, tap } from 'rxjs';

/** Core Imports */
import {
    AssignContentsToPlaylistDto,
    BulkDeletePlaylistContentsDto,
    BulkUpdatePlaylistContentSettingsDto,
    ClonePlaylistDto,
    EditPlaylistContentDto,
    EditPlaylistInfoDto,
    LicenseAssignmentDto,
    PlaylistDto,
    ReorderPlaylistContentsDto,
    SwapPlaylistContentDto,
    UpdatePlaylistContentSettingsDto,
} from '@core/dto';

/** Shared Imports */
import { BaseQueryParams } from '@shared';
import { buildQueryParams } from '@shared/utils';

/** Local Imports */
import { ApiGetAllResponse, ApiSingleResponse } from '../interfaces';
import { DashboardCacheType } from '../interfaces/cache.interface';
import { SharedService } from '../shared/shared.service';
import {
    ApiBulkPlaylistContentSettingsResponse,
    ApiPlaylist,
    ApiPlaylistContent,
    ApiPlaylistContentLicense,
    ApiPlaylistContentSettings,
    ApiPlaylistStats,
    ApiSinglePlaylist,
    PlaylistExportQueryParams,
} from './playlists.interface';

@Injectable({
    providedIn: 'root',
})
export class PlaylistsService {
    /** Injected http service for api calls */
    private readonly _http = inject(HttpClient);

    /** Shared service that caches the GET responses */
    private readonly _sharedService = inject(SharedService);

    /** Playlist contents responses, keyed by playlist and query, shared across tab switches */
    private readonly _contentsCache = new Map<string, Observable<DashboardCacheType>>();

    /** Base endpoint for the playlists routes */
    private readonly _basePlaylistEndpoint = '/api/playlists';

    /** Base endpoint for the flat playlist-content resource (Remove), not nested under a playlist. */
    private readonly _basePlaylistContentEndpoint = '/api/playlist-contents';

    /** Base endpoint for the Play Where rules of playlist items */
    private readonly _basePlaylistContentLicenseEndpoint: string = '/api/playlist-content-licenses';

    /**
     * Retrieves overall playlists stats
     */
    public getPlaylistsStats(): Observable<ApiSingleResponse<ApiPlaylistStats>> {
        return this._http.get<ApiSingleResponse<ApiPlaylistStats>>(
            `${this._basePlaylistEndpoint}/stats`,
        );
    }

    /**
     * Retrieves a paginated list of playlists.
     *
     * @param params - Optional query parameters for pagination, sorting, and filtering
     *
     * @returns Observable of paginated playlists response
     */
    public getPlaylists(params?: BaseQueryParams) {
        const queryParams = buildQueryParams(params);
        return this._http.get<ApiGetAllResponse<ApiPlaylist>>(`${this._basePlaylistEndpoint}`, {
            params: queryParams,
        });
    }

    /**
     * @public
     * @description Full response, so the caller can read the `Content-Disposition` filename.
     * @param params - The Playlists list query plus the visible column keys in display order
     * @returns Observable of the XLSX workbook response
     */
    public exportPlaylists(params: PlaylistExportQueryParams): Observable<HttpResponse<Blob>> {
        return this._http.get(`${this._basePlaylistEndpoint}/export`, {
            params: buildQueryParams(params),
            observe: 'response',
            responseType: 'blob',
        });
    }

    /**
     * Creates a new playlist using the provided configuration data.
     *
     * @param playlistData - The data transfer object containing the necessary details to construct the new playlist.
     * @returns An `Observable` that emits the result of the creation request from the server.
     */
    public createPlaylist(playlistData: PlaylistDto): Observable<any> {
        return this.withContentsInvalidation(
            this._http.post<any>(this._basePlaylistEndpoint, playlistData),
        );
    }

    /**
     * Clones a playlist under a new name — the backend duplicates its contents, including
     * blocks, server-side (NTV-458), replacing the previous client-side create-then-attach-blocks
     * workaround.
     *
     * @param playlistId - UUID of the playlist to clone.
     * @param payload - The name to give the cloned playlist.
     * @returns Observable of the cloned playlist.
     */
    public clonePlaylist(
        playlistId: string,
        payload: ClonePlaylistDto,
    ): Observable<ApiSingleResponse<ApiSinglePlaylist>> {
        return this.withContentsInvalidation(
            this._http.post<ApiSingleResponse<ApiSinglePlaylist>>(
                `${this._basePlaylistEndpoint}/${playlistId}/clone`,
                payload,
            ),
        );
    }

    /**
     * Retrieves playlists whose name contains the given text.
     *
     * Used to resolve the next available " - Copy" number when cloning a playlist — see
     * `resolveNextCopyLabelName` in `@shared/utils`.
     *
     * @param name - Playlist name (or fragment) to search for
     *
     * @returns Observable of paginated playlists response
     */
    public searchPlaylistsByName(name: string): Observable<ApiGetAllResponse<ApiPlaylist>> {
        const queryParams = buildQueryParams({
            filters: { playlistName: { _ilike: name } },
            limit: 100,
        });
        return this._http.get<ApiGetAllResponse<ApiPlaylist>>(`${this._basePlaylistEndpoint}`, {
            params: queryParams,
        });
    }

    /**
     * Retrieves playlist by its id.
     *
     * @param playlistId - Playlist identifier to retrieve
     * @param params - Optional query parameters (e.g. filters for nested contents)
     *
     * @returns Observable of the playlist response
     */
    public getPlaylistById(
        playlistId: string,
        params?: BaseQueryParams,
    ): Observable<ApiSingleResponse<ApiSinglePlaylist>> {
        const queryParams = buildQueryParams(params);
        return this._http.get<ApiSingleResponse<ApiSinglePlaylist>>(
            `${this._basePlaylistEndpoint}/${playlistId}`,
            { params: queryParams },
        );
    }

    /**
     * Retrieves the contents of a playlist by its identifier.
     *
     * @param playlistId - Playlist identifier whose contents to retrieve
     * @param params - Optional query parameters for pagination, sorting, and filtering
     *
     * @returns Observable of the playlist response. `data` is the full playlist
     * object with paginated `playlistContents` nested inside; `meta.pagination`
     * describes the page slice of those contents.
     */
    public getPlaylistContents(
        playlistId: string,
        params?: BaseQueryParams,
    ): Observable<ApiSingleResponse<ApiSinglePlaylist>> {
        const queryParams = buildQueryParams(params);
        const cacheKey = `contents-${playlistId}-${JSON.stringify(params ?? {})}`;

        return this._sharedService.getCached(this._contentsCache, cacheKey, () =>
            this._http.get<ApiSingleResponse<ApiSinglePlaylist>>(
                `${this._basePlaylistEndpoint}/${playlistId}/contents`,
                { params: queryParams },
            ),
        );
    }

    /**
     * Updates a playlist's name and description (NTV-438).
     *
     * @param playlistId - Playlist identifier to update
     * @param payload - The new playlist name and description
     *
     * @returns Observable of the update response
     */
    public updatePlaylistInfo(
        playlistId: string,
        payload: EditPlaylistInfoDto,
    ): Observable<ApiSingleResponse<ApiPlaylist>> {
        return this.withContentsInvalidation(
            this._http.patch<ApiSingleResponse<ApiPlaylist>>(
                `${this._basePlaylistEndpoint}/${playlistId}`,
                payload,
            ),
        );
    }

    /**
     * Reorders a playlist's contents (NTV-445).
     *
     * @param playlistId - Playlist identifier whose contents to reorder
     * @param payload - The content ids in their new play order
     *
     * @returns Observable of the reorder response
     */
    public reorderPlaylistContents(
        playlistId: string,
        payload: ReorderPlaylistContentsDto,
    ): Observable<unknown> {
        return this.withContentsInvalidation(
            this._http.patch<unknown>(
                `${this._basePlaylistEndpoint}/${playlistId}/contents/reorder`,
                payload,
            ),
        );
    }

    /**
     * Deletes playlist by its playlist identifier
     *
     * @param playlistId - Playlist identifier to delete
     *
     * @returns Observable of the delete playlist response
     */
    public deletePlaylistById(playlistId: string): Observable<any> {
        return this.withContentsInvalidation(
            this._http.delete(`${this._basePlaylistEndpoint}/${playlistId}`),
        );
    }

    /**
     * Assigns licenses to every content item of the given playlist.
     *
     * @param playlistId - UUID of the playlist whose contents receive licenses
     * @param payload - Object containing the license identifiers to assign
     *
     * @returns Observable of the assignment response
     */
    public assignLicensesToPlaylist(
        playlistId: string,
        payload: LicenseAssignmentDto,
    ): Observable<any> {
        return this.withContentsInvalidation(
            this._http.post<any>(`${this._basePlaylistEndpoint}/${playlistId}/license`, payload),
        );
    }

    /**
     * @public
     * @description Soft deletes the given contents from the playlist.
     * @param playlistId - UUID of the playlist whose contents are being removed
     * @param payload - `contentId`s of the single contents to remove
     * @returns Observable of the API's confirmation message
     */
    public bulkDeletePlaylistContents(
        playlistId: string,
        payload: BulkDeletePlaylistContentsDto,
    ): Observable<{ message: string }> {
        return this.withContentsInvalidation(
            this._http.post<{ message: string }>(
                `${this._basePlaylistEndpoint}/${playlistId}/contents/bulk-delete`,
                payload,
            ),
        );
    }

    /**
     * Assigns multiple media contents or channels to a playlist.
     *
     * @param playlistId - UUID of the playlist to assign contents to
     * @param payload - Object containing an array of contentIds with their type
     *
     * @returns Observable of the assignment response
     */
    public assignContentsToPlaylist(
        playlistId: string,
        payload: AssignContentsToPlaylistDto,
    ): Observable<ApiSingleResponse<ApiSinglePlaylist>> {
        return this.withContentsInvalidation(
            this._http.post<ApiSingleResponse<ApiSinglePlaylist>>(
                `${this._basePlaylistEndpoint}/${playlistId}/contents`,
                payload,
            ),
        );
    }

    /**
     * @public
     * @description Retrieves one playlist item's saved Basics, Play Where and Schedule settings.
     * @param playlistId - UUID of the playlist the item belongs to
     * @param playlistContentId - UUID of the playlist-content row
     * @returns Observable of the item's settings
     */
    public getPlaylistContentSettings(
        playlistId: string,
        playlistContentId: string,
    ): Observable<ApiPlaylistContentSettings> {
        return this._http
            .get<ApiSingleResponse<ApiPlaylistContentSettings>>(
                `${this._basePlaylistEndpoint}/${playlistId}/contents/${playlistContentId}/settings`,
            )
            .pipe(map((res) => res.data));
    }

    /**
     * Updates one playlist content row's Basics/Play Where/Schedule settings — duration,
     * fullscreen, license whitelist, and schedule. Confirmed directly against the backend
     * (NTV-497): `playlistContentId` here is the playlist-content row's own id, not the
     * underlying content's id.
     *
     * @param playlistId - UUID of the playlist the content belongs to.
     * @param playlistContentId - UUID of the playlist-content row to update.
     * @param payload - The settings fields to change.
     *
     * @returns Observable of the updated row.
     */
    public updatePlaylistContentSettings(
        playlistId: string,
        playlistContentId: string,
        payload: UpdatePlaylistContentSettingsDto,
    ): Observable<ApiSingleResponse<ApiPlaylistContent>> {
        return this.withContentsInvalidation(
            this._http.patch<ApiSingleResponse<ApiPlaylistContent>>(
                `${this._basePlaylistEndpoint}/${playlistId}/contents/${playlistContentId}/settings`,
                payload,
            ),
        );
    }

    /**
     * @public
     * @description Applies Bulk Modify's changed settings to several single contents at once.
     * @param playlistId - UUID of the playlist the contents belong to
     * @param payload - The rows to update and only the settings the user changed
     * @returns Observable of how many rows were updated; all-or-nothing on the API side
     */
    public bulkUpdatePlaylistContentSettings(
        playlistId: string,
        payload: BulkUpdatePlaylistContentSettingsDto,
    ): Observable<ApiBulkPlaylistContentSettingsResponse> {
        return this._http
            .patch<ApiSingleResponse<ApiBulkPlaylistContentSettingsResponse>>(
                `${this._basePlaylistEndpoint}/${playlistId}/contents/bulk-settings`,
                payload,
            )
            .pipe(map((res) => res.data));
    }

    /**
     * @public
     * @description Retrieves Play Where rules for playlist items; filter by `playlistContentId` to scope them.
     * @param params - Pagination and filters, e.g. `{ playlistContentId: { _in: ids } }`
     * @returns Observable of the paginated rules
     */
    public getPlaylistContentLicenses(
        params?: BaseQueryParams,
    ): Observable<ApiGetAllResponse<ApiPlaylistContentLicense>> {
        return this._http.get<ApiGetAllResponse<ApiPlaylistContentLicense>>(
            this._basePlaylistContentLicenseEndpoint,
            { params: buildQueryParams(params) },
        );
    }

    /**
     * Edits one content row of a playlist — Modify Block's save of a block's settings, name,
     * description and entries.
     *
     * @param playlistId - UUID of the playlist the row belongs to.
     * @param playlistContentId - UUID of the playlist-content row to edit.
     * @param payload - Fields to change on that row.
     *
     * @returns Observable of the edit response.
     */
    public editPlaylistContent(
        playlistId: string,
        playlistContentId: string,
        payload: EditPlaylistContentDto,
    ): Observable<unknown> {
        return this.withContentsInvalidation(
            this._http.patch<unknown>(
                `${this._basePlaylistEndpoint}/${playlistId}/contents/${playlistContentId}`,
                payload,
            ),
        );
    }

    /**
     * Swaps the media a playlist row plays for another, keeping the row's position
     * 

     *
     * @param playlistId - UUID of the playlist the row belongs to.
     * @param playlistContentId - UUID of the playlist row being swapped.
     * @param payload - The replacement media.
     *
     * @returns Observable of the swap response.
     */
    public swapPlaylistContent(
        playlistId: string,
        playlistContentId: string,
        payload: SwapPlaylistContentDto,
    ): Observable<unknown> {
        return this.withContentsInvalidation(
            this._http.patch<unknown>(
                `${this._basePlaylistEndpoint}/${playlistId}/contents/${playlistContentId}/swap`,
                payload,
            ),
        );
    }

    /**
     * Removes one row from a playlist (soft delete) — the per-card "Remove" action. A flat,
     * sibling-resource endpoint, not nested under the playlist.
     *
     * @param playlistContentId - UUID of the playlist-content row to remove.
     *
     * @returns Observable of the confirmation message.
     */
    public deletePlaylistContent(playlistContentId: string): Observable<{ message: string }> {
        return this.withContentsInvalidation(
            this._http.delete<{ message: string }>(
                `${this._basePlaylistContentEndpoint}/${playlistContentId}`,
            ),
        );
    }

    /**
     * Drops the cached playlist contents once a write has gone through, so the next read is fresh.
     *
     * @param request - The write request.
     * @returns The same request, clearing the contents cache when it succeeds.
     */
    private withContentsInvalidation<T>(request: Observable<T>): Observable<T> {
        return request.pipe(tap(() => this._contentsCache.clear()));
    }
}
