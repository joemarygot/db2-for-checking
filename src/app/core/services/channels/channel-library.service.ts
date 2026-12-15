/** Angular Imports */
import { HttpClient, HttpResponse } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { map, Observable, tap } from 'rxjs';

/** Shared Imports */
import { BaseQueryParams } from '@shared/interfaces';
import { buildQueryParams } from '@shared/utils';

/** Local Imports */
import { ApiGetAllResponse, ApiSingleResponse } from '../interfaces';
import { SharedService } from '../shared/shared.service';
import {
    ApiChannelContentReport,
    ApiContentChannel,
    ApiContentsStats,
    ChannelApiContent,
    ChannelContentReportExportParams,
    ChannelContentReportParams,
    ChannelLibraryCacheType,
    ChannelLibraryQueryParams,
    ContentRecordPatch,
    CreateContentDto,
    UpdateContentDto,
} from './channel-library.interfaces';

/**
 * @description Channel Library API client.
 * @remarks Base path `/api/channel-library`, routed through the BFF proxy to AWS.
 * Mirrors {@link LicensesService}: list/stats/detail are `GET` with `buildQueryParams`,
 * create is `POST`, update is `PATCH`, single delete is `DELETE`, bulk delete is `POST`.
 */
@Injectable({ providedIn: 'root' })
export class ChannelLibraryService {
    /** Injected HTTP client for API calls */
    private readonly _http = inject(HttpClient);

    /** Shared service for common cache helpers */
    private readonly _sharedService = inject(SharedService);

    /** Base endpoint for channel library routes */
    private readonly _baseUrl = '/api/channel-library';

    /** Base endpoint for content records (`PATCH /api/contents/:id`) */
    private readonly _contentsUrl: string = '/api/contents';

    /** Internal cache for GET requests keyed by route + params */
    private readonly _cache = new Map<string, Observable<ChannelLibraryCacheType>>();

    /**
     * @public
     * @description Retrieves the paginated/filtered/searched content list for the main grid.
     * @param options - Pagination, sort, search, and filter parameters.
     * @returns Observable of the paginated content list.
     */
    public getContents(
        options?: ChannelLibraryQueryParams,
    ): Observable<ApiGetAllResponse<ChannelApiContent>> {
        return this._sharedService.getCached(
            this._cache,
            `getContents-${JSON.stringify(options ?? {})}`,
            () =>
                this._http.get<ApiGetAllResponse<ChannelApiContent>>(this._baseUrl, {
                    params: buildQueryParams(options),
                }),
        );
    }

    /**
     * @public
     * @description Retrieves the header stat cards (Contents/Videos/Images) with weekly trend.
     * @param options - Optional filter parameters scoping the stats.
     * @returns Observable of the content stats.
     */
    public getContentsStats(
        options?: BaseQueryParams,
    ): Observable<ApiSingleResponse<ApiContentsStats>> {
        return this._sharedService.getCached(
            this._cache,
            `getContentsStats-${JSON.stringify(options ?? {})}`,
            () =>
                this._http.get<ApiSingleResponse<ApiContentsStats>>(`${this._baseUrl}/stats`, {
                    params: buildQueryParams(options),
                }),
        );
    }

    /**
     * @public
     * @description Retrieves hero (featured) contents.
     * @returns Observable of the hero content list.
     */
    public getHeroContents(): Observable<ApiGetAllResponse<ChannelApiContent>> {
        return this._sharedService.getCached(this._cache, 'getHeroContents', () =>
            this._http.get<ApiGetAllResponse<ChannelApiContent>>(`${this._baseUrl}/hero`),
        );
    }

    /**
     * @public
     * @description Replaces the hero contents (`POST /api/channel-library/hero`).
     * @param contentIds - Up to five content ids, in play order.
     * @returns Observable of the save response.
     */
    public setHeroContents(contentIds: string[]): Observable<unknown> {
        return this._http
            .post<unknown>(`${this._baseUrl}/hero`, { contentIds })
            .pipe(tap(() => this.clearCache()));
    }

    /**
     * @public
     * @description Reorders the hero contents (`PATCH /api/channel-library/hero/reorder`).
     * @param contentIds - All five hero content ids, in the new order; the first plays first.
     * @returns Observable of the reorder response.
     */
    public reorderHeroContents(contentIds: string[]): Observable<unknown> {
        return this._http
            .patch<unknown>(`${this._baseUrl}/hero/reorder`, { contentIds })
            .pipe(tap(() => this.clearCache()));
    }

    /**
     * @public
     * @description Retrieves a single content item by id.
     * @param contentId - The content id to retrieve.
     * @returns Observable of the content item.
     */
    public getContentById(contentId: string): Observable<ApiSingleResponse<ChannelApiContent>> {
        return this._sharedService.getCached(this._cache, `getContentById-${contentId}`, () =>
            this._http.get<ApiSingleResponse<ChannelApiContent>>(`${this._baseUrl}/${contentId}`),
        );
    }

    /**
     * @public
     * @description Retrieves the channels that use a given content item.
     * @remarks The sample response is a bare array, but a `{ data }` envelope is also unwrapped
     * so the method keeps working if the BFF wraps it like the other routes.
     * @param contentId - The content id whose channels to retrieve.
     * @returns Observable of the channels containing the content.
     */
    public getContentsInChannels(contentId: string): Observable<ApiContentChannel[]> {
        return this._sharedService.getCached(
            this._cache,
            `getContentsInChannels-${contentId}`,
            () =>
                this._http
                    .get<ApiContentChannel[] | ApiSingleResponse<ApiContentChannel[]>>(
                        `${this._baseUrl}/${contentId}/channels`,
                    )
                    .pipe(
                        map((response) =>
                            Array.isArray(response) ? response : (response?.data ?? []),
                        ),
                    ),
        );
    }

    /** Retrieves where a content plays: every channel, playlist and block combination
     * it sits in, for a reporting window.
     *
     * @param contentId - The content id to report on.
     * @param params - The reporting window, both ends required.
     * @returns Observable of the report rows.
     */
    public getContentReports(
        contentId: string,
        params: ChannelContentReportParams,
    ): Observable<ApiChannelContentReport[]> {
        return this._http
            .get<ApiChannelContentReport[] | ApiSingleResponse<ApiChannelContentReport[]>>(
                `${this._baseUrl}/${contentId}/reports`,
                { params: buildQueryParams(params) },
            )
            .pipe(map((response) => (Array.isArray(response) ? response : (response?.data ?? []))));
    }

    /**
     * Downloads the Channel Reports rows of a content for a reporting window and search term.
     *
     * @param contentId - The content id to report on.
     * @param params - The reporting window, the search term and the download name.
     * @returns Observable of the exported file response.
     */
    public exportContentReport(
        contentId: string,
        params: ChannelContentReportExportParams,
    ): Observable<HttpResponse<Blob>> {
        return this._http.get(`${this._baseUrl}/${contentId}/reports/export`, {
            params: buildQueryParams(params),
            observe: 'response',
            responseType: 'blob',
        });
    }

    /**
     * @public
     * @description Asks the API for a non-colliding title and file name for an upload.
     * @remarks Not cached — the answer depends on what else has been created since.
     * @param title - Candidate title, without extension.
     * @param fileType - Candidate MIME type (e.g. `image/png`).
     * @returns Observable of the suggested title and file name; falls back to `title` when the
     * API returns nothing usable.
     */
    public suggestName(
        title: string,
        fileType: string,
    ): Observable<{ suggestedTitle: string; suggestedFileName: string }> {
        return this._http
            .post<
                ApiSingleResponse<{ suggestedTitle?: string; suggestedFileName?: string }> & {
                    suggestedTitle?: string;
                    suggestedFileName?: string;
                }
            >(`${this._baseUrl}/suggest-name`, { title, fileType })
            .pipe(
                map((response) => ({
                    suggestedTitle:
                        response.data?.suggestedTitle?.trim() ||
                        response.suggestedTitle?.trim() ||
                        title,
                    suggestedFileName:
                        response.data?.suggestedFileName?.trim() ||
                        response.suggestedFileName?.trim() ||
                        '',
                })),
            );
    }

    /**
     * @public
     * @description Creates a content record after a successful Filestack upload.
     * @param data - The uploaded file's metadata and CDN URL.
     * @returns Observable of the created content item.
     */
    public createContent(data: CreateContentDto): Observable<ApiSingleResponse<ChannelApiContent>> {
        return this._http
            .post<ApiSingleResponse<ChannelApiContent>>(this._baseUrl, data)
            .pipe(tap(() => this.clearCache()));
    }

    /**
     * @public
     * @description Renames/updates a content record.
     * @param contentId - The content id to update.
     * @param data - The partial fields to update.
     * @returns Observable of the updated content item.
     */
    public updateContent(
        contentId: string,
        data: UpdateContentDto,
    ): Observable<ApiSingleResponse<ChannelApiContent>> {
        return this._http
            .patch<ApiSingleResponse<ChannelApiContent>>(`${this._baseUrl}/${contentId}`, data)
            .pipe(tap(() => this.clearCache()));
    }

    /**
     * @public
     * @description Replaces a content record through `PATCH /api/contents/:id` — e.g. to set or
     * clear its hero visibility in `metadata`.
     * @remarks The endpoint takes the full record, not a partial update; build it with
     * `buildContentVisibilityPatch`.
     * @param contentId - The content id to update.
     * @param data - The full content record to save.
     * @returns Observable of the updated content item.
     */
    public updateContentByContentsId(
        contentId: string,
        data: ContentRecordPatch,
    ): Observable<ApiSingleResponse<ChannelApiContent>> {
        return this._http
            .patch<ApiSingleResponse<ChannelApiContent>>(`${this._contentsUrl}/${contentId}`, data)
            .pipe(tap(() => this.clearCache()));
    }

    /**
     * @public
     * @description Deletes a single content item.
     * @param contentId - The content id to delete.
     * @returns Observable of the deletion confirmation.
     */
    public deleteContent(contentId: string): Observable<ApiSingleResponse<{ message: string }>> {
        return this._http
            .delete<ApiSingleResponse<{ message: string }>>(`${this._baseUrl}/${contentId}`)
            .pipe(tap(() => this.clearCache()));
    }

    /**
     * @public
     * @description Deletes multiple content items in one call.
     * @param contentIds - The content ids to delete.
     * @returns Observable of the deletion confirmation.
     */
    public bulkDeleteContents(
        contentIds: string[],
    ): Observable<ApiSingleResponse<{ message: string }>> {
        return this._http
            .post<ApiSingleResponse<{ message: string }>>(`${this._baseUrl}/bulk-delete`, {
                contentIds,
            })
            .pipe(tap(() => this.clearCache()));
    }

    /** @public @description Clears all cached responses so the next request refetches. */
    public clearCache(): void {
        this._cache.clear();
    }
}
