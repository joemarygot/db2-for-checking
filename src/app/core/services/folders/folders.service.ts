import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { Observable } from 'rxjs';

import { buildQueryParams } from '@shared/utils';
import { ApiGetAllResponse, ApiSingleResponse } from '../interfaces';
import {
    ApiFolder,
    CreateFolderDto,
    FolderQueryParams,
    UpdateFolderDto,
} from './folders.interfaces';

/**
 * Service for managing media library folders.
 */
@Injectable({
    providedIn: 'root',
})
export class FoldersService {
    /**
     * Angular HTTP client for API communication.
     */
    private readonly _http = inject(HttpClient);

    /**
     * Base URL for the folders API endpoints.
     * Routed through the BFF proxy in `server.ts`.
     */
    private readonly _baseUrl: string = '/api/folders';

    /**
     * Retrieves the list of media library folders.
     *
     * @param params - Optional pagination/search params (e.g. `{ limit: 10 }` for the
     * collapsed Folders section, a larger `limit` for the "Show More" modal), plus an optional
     * `dealerId` to scope the list to one dealer's folders.
     * @returns Observable of the folder list.
     */
    public getAll(params?: FolderQueryParams): Observable<ApiGetAllResponse<ApiFolder>> {
        return this._http.get<ApiGetAllResponse<ApiFolder>>(this._baseUrl, {
            params: buildQueryParams(params),
        });
    }

    /**
     * Retrieves a single folder's details.
     *
     * @param folderId - The folder id.
     * @returns Observable of the folder.
     */
    public getById(folderId: string): Observable<ApiSingleResponse<ApiFolder>> {
        return this._http.get<ApiSingleResponse<ApiFolder>>(`${this._baseUrl}/${folderId}`);
    }

    /**
     * Creates a media library folder, optionally assigned to a host and/or advertiser.
     *
     * @param dto - Folder name, owner/creator ids, and the optional host/advertiser assignment.
     * @returns Observable of the created folder.
     */
    public createFolder(dto: CreateFolderDto): Observable<ApiSingleResponse<ApiFolder>> {
        return this._http.post<ApiSingleResponse<ApiFolder>>(this._baseUrl, dto);
    }

    /**
     * Updates a folder's name and/or host/advertiser assignment.
     *
     * @param folderId - The folder id.
     * @param dto - Updated folder name, owner id, updater id, and the optional assignment.
     * @returns Observable of the updated folder.
     */
    public updateFolder(
        folderId: string,
        dto: UpdateFolderDto,
    ): Observable<ApiSingleResponse<ApiFolder>> {
        return this._http.patch<ApiSingleResponse<ApiFolder>>(`${this._baseUrl}/${folderId}`, dto);
    }

    /**
     * Clones a folder along with its contents.
     *
     * @param folderId - The source folder id.
     * @returns Observable of the cloned folder.
     */
    public cloneFolder(folderId: string): Observable<ApiSingleResponse<ApiFolder>> {
        return this._http.post<ApiSingleResponse<ApiFolder>>(
            `${this._baseUrl}/${folderId}/clone`,
            {},
        );
    }

    /**
     * Deletes a folder.
     *
     * @param folderId - The folder id.
     * @returns Observable that completes when the delete succeeds.
     */
    public deleteFolder(folderId: string): Observable<void> {
        return this._http.delete<void>(`${this._baseUrl}/${folderId}`);
    }
}
