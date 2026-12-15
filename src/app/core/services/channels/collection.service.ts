/** Angular Imports */
import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { Observable } from 'rxjs';

/** Shared Imports */
import { buildQueryParams } from '@shared/utils/query-builder.util';

/** Local Imports */
import { ApiSingleResponse } from '../interfaces';
import { ChannelQueryParams } from './channel.interfaces';
import {
    CollectionChannelOrder,
    CollectionDetailsResponse,
    CollectionResponse,
    CreateCollectionRequest,
    ReorderCollectionChannelsRequest,
    UpdateCollectionRequest,
} from './collection.interfaces';

/**
 * @description Collection client backing the Collections tab of the `/channels` page.
 *
 * @remarks
 * Reads target the upstream REST shape through this app's generic `/api` proxy. The
 * channel-to-collection association routes live under `/api/channel-collections`,
 * while the collections themselves live under `/api/collections`.
 *
 * @example
 * ```ts
 * this._collectionService
 *     .searchCollections({ page: 1, limit: 10, sortBy: 'position', sortOrder: 'ASC' })
 *     .subscribe({ next: (res) => this.collections.set(mapCollections(res)) });
 * ```
 */
@Injectable({ providedIn: 'root' })
export class CollectionService {
    /** Injected HTTP client for API calls */
    private readonly _http = inject(HttpClient);

    /** Base endpoint for collection resources */
    private readonly _baseUrl = '/api/collections';

    /** Base endpoint for channel-to-collection association rows */
    private readonly _channelCollectionsUrl = '/api/channel-collections';

    /**
     * @description Creates a collection along with its ordered channel slots.
     * @param collection - The collection payload to create.
     * @returns Observable of the created collection.
     */
    public createCollection(
        collection: CreateCollectionRequest,
    ): Observable<ApiSingleResponse<CollectionResponse>> {
        return this._http.post<ApiSingleResponse<CollectionResponse>>(this._baseUrl, collection);
    }

    /**
     * @description Lists collections without expanding their channels.
     * @param params - Pagination, sort and filter options.
     * @returns Observable of the collection list; shape is normalized by the caller.
     */
    public searchCollections(params?: ChannelQueryParams): Observable<unknown> {
        return this._http.get<unknown>(this._baseUrl, { params: buildQueryParams(params) });
    }

    /**
     * @description Lists collections with their channels expanded.
     * @param options - Pagination, sort and filter options.
     * @returns Observable of the collection list; shape is normalized by the caller.
     */
    public getAllCollections(options?: ChannelQueryParams): Observable<unknown> {
        return this._http.get<unknown>(`${this._baseUrl}/channels`, {
            params: buildQueryParams(options),
        });
    }

    /**
     * @description Retrieves a single collection with its channels.
     * @param id - The collection id.
     * @returns Observable of the collection detail response.
     */
    public getCollection(id: string): Observable<CollectionDetailsResponse> {
        return this._http.get<CollectionDetailsResponse>(`${this._baseUrl}/${id}`);
    }

    /**
     * @description Retrieves the channels belonging to a collection.
     * @param id - The collection id.
     * @param options - Pagination, sort and filter options.
     * @returns Observable of the channel rows; shape is normalized by the caller.
     */
    public getCollectionChannels(id: string, options?: ChannelQueryParams): Observable<unknown> {
        return this._http.get<unknown>(`${this._baseUrl}/${id}/channels`, {
            params: buildQueryParams(options),
        });
    }

    /**
     * @description Updates a collection.
     * @param id - The collection id to update.
     * @param collection - Partial payload; the tab patches `isVisible`, `isFeatured` and `position` independently.
     * @returns Observable of the update response.
     */
    public editCollection(id: string, collection: UpdateCollectionRequest): Observable<unknown> {
        return this._http.patch<unknown>(`${this._baseUrl}/${id}`, collection);
    }

    /**
     * @description Reorders every collection in one request.
     * @param orderedCollectionIds - Collection ids in the desired order.
     * @returns Observable of the reorder response.
     */
    public reorderCollections(orderedCollectionIds: string[]): Observable<unknown> {
        return this._http.patch<unknown>(`${this._baseUrl}/reorder`, { orderedCollectionIds });
    }

    /**
     * @description Deletes a collection by id.
     * @param id - The collection id to delete.
     * @returns Observable of the delete response.
     */
    public deleteCollection(id: string): Observable<unknown> {
        return this._http.delete<unknown>(`${this._baseUrl}/${id}`);
    }

    /**
     * @description Appends channels to a collection.
     * @param collectionId - The collection to add channels to.
     * @param channelIds - Channel ids to add, in the order they should appear.
     * @param startingSequence - Sequence number the first added channel follows; defaults to `0`.
     * @returns Observable of the response.
     */
    public addChannelsToCollection(
        collectionId: string,
        channelIds: string[],
        startingSequence = 0,
    ): Observable<unknown> {
        return this._http.post<unknown>(`${this._baseUrl}/${collectionId}/channels`, {
            channels: channelIds.map((id, index) => ({
                channelId: id,
                sequenceOrder: startingSequence + index + 1,
            })),
        });
    }

    /**
     * @description Reorders every channel within a collection in one request.
     * @param collectionId - The collection being reordered.
     * @param channels - Only the moved channels, each with its new 1-based slot.
     * @returns Observable of the reorder response.
     */
    public reorderCollectionChannels(
        collectionId: string,
        channels: CollectionChannelOrder[],
    ): Observable<unknown> {
        const body: ReorderCollectionChannelsRequest = { channels };
        return this._http.patch<unknown>(`${this._baseUrl}/${collectionId}/channels/reorder`, body);
    }

    /**
     * @description Detaches a single channel from a collection.
     * @param collectionId - The collection to detach from.
     * @param channelId - The channel to detach.
     * @returns Observable of the response.
     *
     * @remarks
     * Soft-deletes only the association — the underlying channel is preserved.
     */
    public removeChannelFromCollection(
        collectionId: string,
        channelId: string,
    ): Observable<unknown> {
        return this._http.delete<unknown>(
            `${this._channelCollectionsUrl}/${collectionId}/${channelId}`,
        );
    }
}
