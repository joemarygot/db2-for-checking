/** Angular imports */
import { HttpClient, HttpParams, HttpResponse } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { map, Observable, tap } from 'rxjs';

/** Core imports */
import { MediaLibraryUploadDto } from '@core/dto';

/** Shared imports */
import { BaseQueryParams } from '@shared';
import { buildQueryParams } from '@shared/utils';
import { ApiGetAllResponse, ApiSingleResponse, DashboardCacheType } from '../interfaces';
import { SharedService } from '../shared/shared.service';
import {
    ApiContent,
    ApiContentFolder,
    ApiContentPlayingWhere,
    ApiContentPlaylist,
    ApiContentReport,
    ApiContentStats,
    AssetStats,
    ContentReportExportQueryParams,
    ContentReportExportSegment,
    ContentReportQueryParams,
    MediaLibraryQueryParams,
    SuggestNameResponse,
    SuggestNameSource,
} from './media-library.interface';

/** Base endpoint backing each library's `suggest-name` route */
const SUGGEST_NAME_ENDPOINTS: Record<SuggestNameSource, string> = {
    'media-library': '/api/media-library',
    'channel-library': '/api/channel-library',
};

@Injectable({
    providedIn: 'root',
})
export class MediaLibraryService {
    /**
     * Inject http client for api calls
     */
    private readonly _http = inject(HttpClient);

    /**
     * Shared service for common cache helpers.
     */
    private readonly _sharedService = inject(SharedService);

    /**
     * Base endpoint for media library routes
     */
    private readonly _baseEndpoint = '/api/media-library';

    /**
     * Internal cache for stats requests.
     */
    private readonly _cache = new Map<string, Observable<DashboardCacheType>>();

    /**
     * Retrieves the dashboard stats payload from the media library endpoint.
     */
    public getStats(): Observable<AssetStats> {
        return this._sharedService.getCached(this._cache, 'stats', () =>
            this._http.get<AssetStats>(`${this._baseEndpoint}/stats`),
        );
    }

    /**
     * Retrieves content stats
     *
     * @remarks
     * Cached per {@link clearCache}, so returning to the page replays the last response instead
     * of refetching. Every mutation below clears it.
     */
    public getContentsStats(): Observable<ApiSingleResponse<ApiContentStats>> {
        return this._sharedService.getCached(this._cache, 'getContentsStats', () =>
            this._http.get<ApiSingleResponse<ApiContentStats>>(`${this._baseEndpoint}/stats`),
        );
    }

    /**
     * Retrieves paginated contents for the media library
     *
     * @param params - Pagination/filter params, plus an optional `dealerId` to scope the list to
     * one dealer's contents.
     *
     * @remarks
     * Cached per params key, so navigating away and back replays the last response for the same
     * page/filter/search instead of refetching. Every mutation below clears it.
     *
     * `excludeFoldered: false` drops contents already placed in a folder, so a caller
     * that lists folders separately doesn't show the same content twice.
     */
    public getContents(
        params?: MediaLibraryQueryParams,
    ): Observable<ApiGetAllResponse<ApiContent>> {
        return this._sharedService.getCached(
            this._cache,
            `getContents-${JSON.stringify(params ?? {})}`,
            () =>
                this._http.get<ApiGetAllResponse<ApiContent>>(`${this._baseEndpoint}`, {
                    params: buildQueryParams(params),
                }),
        );
    }

    /**
     * Retrieves floating contents by passing a query parameter floating=true
     * Contents that are not assigned to any dealer
     *
     * @param dealerId - An optional dealer id to fetch both floating contents and contents assigned to the given dealerId
     *
     * The purpose of such is that it allows admins to easily fetch both contents (floating and assigned)
     * when creating a new playlist
     */
    public getFloatingContents(
        dealerId: string | null,
        params?: BaseQueryParams,
    ): Observable<ApiGetAllResponse<ApiContent>> {
        let httpParams = buildQueryParams(params);
        httpParams = httpParams.set('floating', 'true');
        if (dealerId) {
            httpParams = httpParams.set('dealerId', dealerId);
        }

        return this._http.get<ApiGetAllResponse<ApiContent>>(`${this._baseEndpoint}`, {
            params: httpParams,
        });
    }

    /**
     * Retrieves paginated contents assigned to a specific dealer.
     *
     * @param dealerId - ID of the dealer to retrieve contents for
     *
     * @returns Observable of paginated list of contents assigned to a specific dealer
     */
    public getDealerContents(
        dealerId: string,
        params?: BaseQueryParams,
    ): Observable<ApiGetAllResponse<ApiContent>> {
        const queryParams = buildQueryParams({
            ...params,
            filters: {
                'contentAssignments.dealerId': dealerId,
            },
        });
        return this._http.get<ApiGetAllResponse<ApiContent>>(`${this._baseEndpoint}`, {
            params: queryParams,
        });
    }

    /**
     * Retreives single content by its id
     *
     * @param contentId The media content id to retrieve
     */
    public getContentById(contentId: string): Observable<ApiSingleResponse<ApiContent>> {
        return this._http.get<ApiSingleResponse<ApiContent>>(`${this._baseEndpoint}/${contentId}`);
    }

    /**
     * Retrieves the folders that a media content item belongs to.
     *
     * @param contentId - The media content id to retrieve folders for.
     * @returns Observable of the folders containing the content.
     */
    public getContentFolders(contentId: string): Observable<ApiContentFolder[]> {
        return this.getContentFoldersPage(contentId).pipe(map((res) => res.data ?? []));
    }

    /**
     * Retrieves one page of the folders that a media content item belongs to.
     *
     * @param contentId - The media content id to retrieve folders for.
     * @param params - Paging parameters, e.g. `{ page: 1, limit: 10 }`.
     * @returns Observable of the page of folders, with the total in its pagination meta.
     *
     * @remarks
     * This route has answered with both a bare array and the `{ data, meta }` wrapper. A
     * bare array is wrapped as a single page holding every folder, so callers can read
     * `meta.pagination.totalCount` either way.
     */
    public getContentFoldersPage(
        contentId: string,
        params?: BaseQueryParams,
    ): Observable<ApiGetAllResponse<ApiContentFolder>> {
        return this._http
            .get<ApiGetAllResponse<ApiContentFolder> | ApiContentFolder[]>(
                `${this._baseEndpoint}/${contentId}/folders`,
                { params: buildQueryParams(params) },
            )
            .pipe(
                map((res) =>
                    Array.isArray(res) ? this.toSinglePage(res) : (res ?? this.toSinglePage([])),
                ),
            );
    }

    /**
     * Retrieves one page of the playlists a media content item sits in.
     *
     * @param contentId - The media content id to retrieve playlists for.
     * @param params - Paging parameters and an optional reporting window.
     * @returns Observable of the playlists carrying the content.
     *
     * @remarks
     * Paged the same way the reports route is: a content item handed out across a
     * large network sits in more playlists than the card shows at once.
     */
    public getContentPlaylists(
        contentId: string,
        params?: ContentReportQueryParams,
    ): Observable<ApiGetAllResponse<ApiContentPlaylist>> {
        const queryParams = buildQueryParams(params);
        return this._http.get<ApiGetAllResponse<ApiContentPlaylist>>(
            `${this._baseEndpoint}/${contentId}/playlists`,
            { params: queryParams },
        );
    }

    /**
     * Retrieves one page of the per-host play reports for a media content item.
     *
     * @param contentId - The media content id to retrieve reports for.
     * @param params - Paging parameters and an optional reporting window.
     * @returns Observable of the content's play reports grouped by host and playlist.
     *
     * @remarks
     * Paged rather than fetched whole: a content item played across a large network
     * has a row per host and playlist, and the card shows the first page with a
     * `See More` under it.
     */
    public getContentReports(
        contentId: string,
        params?: ContentReportQueryParams,
    ): Observable<ApiGetAllResponse<ApiContentReport>> {
        const queryParams = buildQueryParams(params);
        return this._http.get<ApiGetAllResponse<ApiContentReport>>(
            `${this._baseEndpoint}/${contentId}/reports`,
            { params: queryParams },
        );
    }

    /**
     * Retrieves the screens a media content item is currently playing on.
     *
     * @param contentId - The media content id to retrieve screens for.
     * @param params - Paging parameters and an optional reporting window.
     * @returns Observable of the license, host and screen rows playing the content.
     *
     * @remarks
     * The route currently answers with a bare array. It is wrapped as a single page the same
     * way {@link getContentFoldersPage} does, so callers read the `{ data, meta }` shape whether
     * or not the route is paged later.
     */
    public getContentPlayingWhere(
        contentId: string,
        params?: ContentReportQueryParams,
    ): Observable<ApiGetAllResponse<ApiContentPlayingWhere>> {
        return this._http
            .get<ApiGetAllResponse<ApiContentPlayingWhere> | ApiContentPlayingWhere[]>(
                `${this._baseEndpoint}/${contentId}/playing-where`,
                { params: buildQueryParams(params) },
            )
            .pipe(
                map((res) =>
                    Array.isArray(res) ? this.toSinglePage(res) : (res ?? this.toSinglePage([])),
                ),
            );
    }

    /**
     * Exports a Playlist Reports tab of a media content item for a reporting window.
     *
     * @param contentId - The media content id.
     * @param segment - The tab's route segment: `reports`, `playlists` or `play-where`.
     * @param params - Paging, sort, the reporting window and the download name.
     * @returns Observable of the exported file response.
     */
    public exportContentReport(
        contentId: string,
        segment: ContentReportExportSegment,
        params: ContentReportExportQueryParams,
    ): Observable<HttpResponse<Blob>> {
        return this._http.get(`${this._baseEndpoint}/${contentId}/${segment}/export`, {
            params: buildQueryParams(params),
            observe: 'response',
            responseType: 'blob',
        });
    }

    /**
     * Search content by fileName prefix.
     * Allowing us to prevent duplicate uploads by identifying existing files and their variations.
     *
     * @param fileName - The filename prefix to look for
     * @param dealerId - An optional dealer Id allows us to search for contents assigned to a specific dealer, else we search for floating contents
     */
    public searchContentByFileName(
        fileName: string,
        dealerId?: string,
    ): Observable<ApiGetAllResponse<ApiContent>> {
        const dealerContentFilters = dealerId
            ? { 'contentAssignments.dealerId': { _eq: dealerId } }
            : {};
        const queryParams = buildQueryParams({
            filters: { title: { _ilike: `${fileName}` }, ...dealerContentFilters },
            limit: 100,
        });
        return this._http.get<ApiGetAllResponse<ApiContent>>(`${this._baseEndpoint}`, {
            params: queryParams,
        });
    }

    /**
     * Requests a non-conflicting title and fileName suggestion from the backend.
     * Used to auto-resolve duplicate names before upload.
     *
     * Both libraries expose the same `suggest-name` contract, so the source only selects
     * which base endpoint the check runs against.
     *
     * @param title - The desired media title.
     * @param fileType - The mime type of the file (e.g. `image/png`).
     * @param source - Library to check the name against. Defaults to the media library.
     * @returns Observable of the suggested title and fileName.
     */
    public suggestName(
        title: string,
        fileType: string,
        source: SuggestNameSource = 'media-library',
    ): Observable<SuggestNameResponse> {
        const params = new HttpParams().set('title', title).set('fileType', fileType);
        return this._http
            .get<ApiSingleResponse<SuggestNameResponse>>(
                `${SUGGEST_NAME_ENDPOINTS[source]}/suggest-name`,
                { params },
            )
            .pipe(map((res) => res.data));
    }

    /**
     * Persists a single media item's metadata to the database.
     * This method should be called after a successful Filestack upload. It sends
     * the file's metadata and CDN URL to the backend for storage.
     *
     * @param mediaContent - The metadata and handle for a single uploaded media item.
     */
    public uploadContent(
        mediaContent: MediaLibraryUploadDto,
    ): Observable<ApiSingleResponse<ApiContent>> {
        return this._http
            .post<ApiSingleResponse<ApiContent>>(`${this._baseEndpoint}`, mediaContent)
            .pipe(tap(() => this.clearCache()));
    }

    /**
     * Updates an existing media content item
     *
     * @param contentId - The ID of the content to update
     * @param data - The partial content data to update
     */
    public updateContent(
        contentId: string,
        data: Partial<ApiContent>,
    ): Observable<ApiSingleResponse<ApiContent>> {
        return this._http
            .patch<ApiSingleResponse<ApiContent>>(`${this._baseEndpoint}/${contentId}`, data)
            .pipe(tap(() => this.clearCache()));
    }

    /**
     * Soft deletes a single content by its id.
     *
     * @param contentId - The ID of the content to delete.
     * @returns An observable that completes once the record is flagged as deleted.
     *
     * @remarks
     * The endpoint stamps `deleted_at` / `deleted_by` rather than dropping the row.
     * Use {@link deleteContents} when removing more than one content at a time.
     */
    public deleteContent(contentId: string): Observable<void> {
        return this._http
            .delete<void>(`${this._baseEndpoint}/${contentId}`)
            .pipe(tap(() => this.clearCache()));
    }

    /**
     * Moves a content to Archives through the proposed `POST /api/media-library/:id/archive`.
     *
     * @param contentId - The ID of the content to archive.
     * @returns An observable of the archived content.
     */
    public archiveContent(contentId: string): Observable<ApiSingleResponse<ApiContent>> {
        return this._http
            .post<ApiSingleResponse<ApiContent>>(`${this._baseEndpoint}/${contentId}/archive`, {})
            .pipe(tap(() => this.clearCache()));
    }

    /**
     * Brings a content back from Archives through the proposed
     * `POST /api/media-library/:id/restore`.
     *
     * @param contentId - The ID of the content to restore.
     * @returns An observable of the restored content.
     */
    public restoreContent(contentId: string): Observable<ApiSingleResponse<ApiContent>> {
        return this._http
            .post<ApiSingleResponse<ApiContent>>(`${this._baseEndpoint}/${contentId}/restore`, {})
            .pipe(tap(() => this.clearCache()));
    }

    /**
     * Bulk deletes contents by their IDs.
     *
     * @param contentIds - List of content IDs to delete.
     * @returns An observable that emits a response with a confirmation message upon success.
     *
     * @example
     * this.deleteContents(['id-1', 'id-2']).subscribe(({ data }) => {
     *   console.log(data.message); // "Contents id-1, id-2 and their mappings deleted successfully"
     * });
     */
    public deleteContents(
        contentIds: string[],
    ): Observable<ApiSingleResponse<{ message: string }>> {
        return this._http
            .post<ApiSingleResponse<{ message: string }>>(`${this._baseEndpoint}/bulk-delete`, {
                contentIds,
            })
            .pipe(tap(() => this.clearCache()));
    }

    /**
     * Clears all cached responses so the next request refetches.
     *
     * @remarks
     * Called by every mutation above. Also exposed for callers that change contents through a
     * different service — folder moves, for one — and need this library's cached lists dropped.
     */
    public clearCache(): void {
        this._cache.clear();
    }

    /**
     * Wraps an unpaged list in the `{ data, meta }` shape of a single page holding all of it.
     *
     * @param data - Every record the endpoint returned.
     * @returns The list as a one-page response.
     */
    private toSinglePage<T>(data: T[]): ApiGetAllResponse<T> {
        return {
            data,
            meta: {
                timestamp: new Date().toISOString(),
                statusCode: 200,
                pagination: {
                    totalCount: data.length,
                    page: 1,
                    limit: data.length,
                    totalPages: 1,
                    hasNextPage: false,
                    hasPreviousPage: false,
                },
            },
        };
    }
}
