/** Angular imports */
import { HttpClient, HttpResponse } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { map, Observable } from 'rxjs';

/** Shared imports */
import { BaseQueryParams } from '@shared';
import { buildQueryParams } from '@shared/utils';

/** Core imports */
import { UpdateBlockDto } from '@core/dto';
import { ApiGetAllResponse, ApiPagination, ApiSingleResponse } from '../interfaces';
import { ApiBlock, ApiBlockContent, BlockExportQueryParams } from './blocks.interface';

/**
 * Service for the Blocks tab of the Playlists module, backed by `/api/blocks`.
 *
 * @remarks
 * Goes through the BFF proxy path, like `PlaylistsService`; never the backend host directly.
 */
@Injectable({
    providedIn: 'root',
})
export class BlocksService {
    /** Injected http service for api calls */
    private readonly _http = inject(HttpClient);

    /** Base endpoint for the blocks routes */
    private readonly _baseBlocksEndpoint: string = '/api/blocks';

    /**
     * Retrieves a paginated list of blocks.
     *
     * @remarks
     * The API reference documents the pagination fields directly on `meta` rather than under
     * `meta.pagination`, unlike the other list endpoints. Both shapes are normalised to
     * `meta.pagination` here so consumers read it the same way as every other list.
     *
     * @param params - Optional query parameters for pagination, sorting, searching and filtering
     * @returns Observable of the paginated blocks response
     */
    public getBlocks(params?: BaseQueryParams): Observable<ApiGetAllResponse<ApiBlock>> {
        const queryParams = buildQueryParams(params);
        return this._http
            .get<ApiGetAllResponse<ApiBlock>>(this._baseBlocksEndpoint, { params: queryParams })
            .pipe(
                map((res) => ({
                    ...res,
                    meta: {
                        ...res.meta,
                        pagination: res.meta?.pagination ?? (res.meta as unknown as ApiPagination),
                    },
                })),
            );
    }

    /**
     * Retrieves a block by its identifier.
     *
     * @param blockId - Block identifier to retrieve
     * @returns Observable of the block response
     */
    public getBlockById(blockId: string): Observable<ApiSingleResponse<ApiBlock>> {
        return this._http.get<ApiSingleResponse<ApiBlock>>(
            `${this._baseBlocksEndpoint}/${blockId}`,
        );
    }

    /**
     * Retrieves a block's saved entries in play order, each with the duration it plays for there.
     *
     * @remarks
     * The API reference documents a bare array; a `{ data }` envelope is unwrapped too, like the
     * other routes return.
     *
     * @param blockId - Block identifier whose entries to retrieve
     * @returns Observable of the block's entries
     */
    public getBlockContents(blockId: string): Observable<ApiBlockContent[]> {
        return this._http
            .get<ApiBlockContent[] | ApiSingleResponse<ApiBlockContent[]>>(
                `${this._baseBlocksEndpoint}/${blockId}/contents`,
            )
            .pipe(map((res) => (Array.isArray(res) ? res : (res?.data ?? []))));
    }

    /**
     * Deletes block by its block identifier
     *
     * @param blockId - Block identifier to delete
     *
     * @returns Observable of the delete block response
     */
    public deleteBlockById(blockId: string): Observable<unknown> {
        return this._http.delete(`${this._baseBlocksEndpoint}/${blockId}`);
    }

    /**
     * Updates a block by its block identifier
     *
     * @param blockId - Block identifier to update
     * @param payload - Fields to change on the block
     *
     * @returns Observable of the updated block
     */
    public updateBlock(blockId: string, payload: UpdateBlockDto): Observable<ApiBlock> {
        return this._http
            .patch<ApiSingleResponse<ApiBlock>>(`${this._baseBlocksEndpoint}/${blockId}`, payload)
            .pipe(map((res) => res.data));
    }

    /**
     * @public
     * @description Returns the full response so the caller can read the `Content-Disposition` filename.
     * @param params - The Blocks list query plus the visible column keys in display order
     * @returns Observable of the XLSX workbook response
     */
    public exportBlocks(params: BlockExportQueryParams): Observable<HttpResponse<Blob>> {
        return this._http.get(`${this._baseBlocksEndpoint}/export`, {
            params: buildQueryParams(params),
            observe: 'response',
            responseType: 'blob',
        });
    }
}
