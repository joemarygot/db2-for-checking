import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { map, Observable } from 'rxjs';

import { ApiContent } from '@core/services/media-library/media-library.interface';
import { buildQueryParams } from '@shared/utils';
import { ApiGetAllResponse, ApiSingleResponse } from '../interfaces';
import {
    ApiFolderContent,
    BulkAssignFolderContentsDto,
    BulkDeleteFolderContentsDto,
    CreateFolderContentDto,
} from './folder-contents.interfaces';

/** Page size used when reading a folder's contents. */
const FOLDER_CONTENTS_LIMIT: number = 100;

/**
 * Service for reading the media contents placed inside a media library folder.
 */
@Injectable({
    providedIn: 'root',
})
export class FolderContentsService {
    /**
     * Angular HTTP client for API communication.
     */
    private readonly _http = inject(HttpClient);

    /**
     * Base URL for the folder-contents API endpoint.
     * Routed through the BFF proxy in `server.ts`.
     */
    private readonly _baseUrl: string = '/api/folder-contents';

    /**
     * Base URL for the folders API endpoint, which owns the nested contents route.
     */
    private readonly _foldersUrl: string = '/api/folders';

    /**
     * Retrieves the contents placed inside a folder.
     *
     * @remarks
     * `GET /api/folders/:id/contents` answers with the folder's contents already resolved,
     * so no second lookup is needed. `limit` is sent because a folder holds up to
     * {@link FOLDER_CONTENTS_LIMIT} contents and a smaller server-side default would
     * silently truncate the panel.
     *
     * @param folderId - The folder id.
     * @param limit - Page size to ask for. Defaults to {@link FOLDER_CONTENTS_LIMIT}.
     * @param search - Optional term; the endpoint's own `search` param matches it server-side.
     * @returns Observable of the folder's contents.
     */
    public getByFolder(
        folderId: string,
        limit: number = FOLDER_CONTENTS_LIMIT,
        search?: string,
    ): Observable<ApiContent[]> {
        const queryParams = buildQueryParams({
            limit,
            ...(search ? { search } : {}),
        });

        return this._http
            .get<ApiGetAllResponse<ApiContent> | ApiContent[]>(
                `${this._foldersUrl}/${folderId}/contents`,
                { params: queryParams },
            )
            .pipe(
                // Nested collection routes on this API answer with a bare array
                // (see `media-library/:id/folders`), while top-level lists answer with
                // the `{ data, meta }` wrapper — accept either.
                map((res) => (Array.isArray(res) ? res : (res?.data ?? []))),
            );
    }

    /**
     * Retrieves one page of a folder's contents, with the pagination needed for a
     * "Showing X of Y · Show More" footer.
     *
     * @param folderId - The folder id.
     * @param params - Page, optional page size, and an optional server-side search term.
     * @returns Observable of the page and its pagination meta.
     *
     * @remarks
     * This nested route has answered with a bare array as well as the `{ data, meta }`
     * wrapper; a bare array is wrapped as a single, complete page so callers always get meta.
     * Omitting `limit` leaves the page size to the server's default.
     */
    public getByFolderPage(
        folderId: string,
        params: { page: number; limit?: number; search?: string },
    ): Observable<ApiGetAllResponse<ApiContent>> {
        const queryParams = buildQueryParams({
            page: params.page,
            limit: params.limit,
            ...(params.search ? { search: params.search } : {}),
        });

        return this._http
            .get<ApiGetAllResponse<ApiContent> | ApiContent[]>(
                `${this._foldersUrl}/${folderId}/contents`,
                { params: queryParams },
            )
            .pipe(
                map((res) => {
                    if (!Array.isArray(res)) return res;
                    return {
                        data: res,
                        meta: {
                            pagination: {
                                totalCount: res.length,
                                page: 1,
                                limit: res.length,
                                totalPages: 1,
                                hasNextPage: false,
                                hasPreviousPage: false,
                            },
                        },
                    } as ApiGetAllResponse<ApiContent>;
                }),
            );
    }

    /**
     * Places an already-uploaded content into a folder.
     *
     * @remarks The content must exist in the media library first — this only creates the
     * folder-to-content link, it does not upload anything.
     *
     * @param dto - The folder, the content, and the creating user.
     * @returns Observable of the created link record.
     */
    public addContent(
        dto: CreateFolderContentDto,
    ): Observable<ApiSingleResponse<ApiFolderContent>> {
        return this._http.post<ApiSingleResponse<ApiFolderContent>>(this._baseUrl, dto);
    }

    /**
     * Places several already-uploaded contents into a folder in one request.
     *
     * @param folderId - The destination folder.
     * @param contentIds - The contents to place in it.
     * @returns Observable that completes once the contents are assigned.
     */
    public bulkAssign(folderId: string, contentIds: string[]): Observable<unknown> {
        const body: BulkAssignFolderContentsDto = { contentIds };
        return this._http.post<unknown>(
            `${this._foldersUrl}/${folderId}/contents/bulk-assign`,
            body,
        );
    }

    /**
     * Takes several contents out of a folder in one request. Only the folder-to-content links
     * are deleted — the contents stay in the media library and in any other folder.
     *
     * @param folderId - The folder to remove the contents from.
     * @param contentIds - The contents to remove.
     * @returns Observable that completes once the links are deleted.
     */
    public bulkDelete(folderId: string, contentIds: string[]): Observable<unknown> {
        const body: BulkDeleteFolderContentsDto = { contentIds };
        return this._http.post<unknown>(
            `${this._foldersUrl}/${folderId}/contents/bulk-delete`,
            body,
        );
    }

    /**
     * Takes a content out of a folder. Only the folder-to-content link is deleted — the
     * content stays in the media library and in any other folder.
     *
     * @param folderId - The folder to remove the content from.
     * @param contentId - The content to remove.
     * @returns Observable that completes once the link is deleted.
     */
    public removeContent(folderId: string, contentId: string): Observable<void> {
        return this._http.delete<void>(`${this._baseUrl}/${folderId}/${contentId}`);
    }
}
