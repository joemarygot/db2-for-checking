/** Angular Imports */
import { HttpClient } from '@angular/common/http';
import { inject, Injectable } from '@angular/core';
import { map, Observable, shareReplay, tap } from 'rxjs';

/** Shared Imports */
import { BaseQueryParams } from '@shared/interfaces';
import { buildQueryParams } from '@shared/utils/query-builder.util';

/** Feature Imports */
import { ChannelListResponse } from '@features/channels/interfaces';

/** Local Imports */
import { ApiGetAllResponse } from '../interfaces';
import { SharedService } from '../shared/shared.service';
import {
    AddChannelContentsRequest,
    ApiChannelContent,
    ApiChannelContentRow,
    ApiChannelPlayingWhereDealer,
    ApiChannelSummary,
    ChannelCacheType,
    ChannelQueryParams,
    ChannelResponse,
    CreateChannelRequest,
} from './channel.interfaces';

/**
 * @description Channel client covering both the Channel Library delete-association
 * checks and the `/channels` listing page (grid, list, edit, delete).
 *
 * @remarks
 * Reads go straight to the upstream REST shape through this app's generic `/api`
 * BFF proxy (`GET /api/channels?…`). The source repo fronted these with semantic
 * BFF POST routes; this app has no such layer, and every other service here already
 * follows the plain-REST convention.
 *
 * List reads are intentionally **not** cached. The channels page keeps its own cache
 * in `ChannelsListStateService` and relies on cancel-then-refetch, which a shared
 * observable cache would defeat.
import { ApiChannelContent, ApiChannelSummary } from './channel.interfaces';

/**
 * @description Channel BFF client. Backs the Channel Library's delete-association checks and
 * the create-channel flow (genre lookup, name-uniqueness probe, channel creation, deletion).
 */
@Injectable({ providedIn: 'root' })
export class ChannelService {
    /** Injected HTTP client for API calls */
    private readonly _http = inject(HttpClient);

    /** Shared cache helper */
    private readonly _sharedService = inject(SharedService);

    /**
     * Channel detail and channel contents reads, keyed `channel-${id}` and
     * `contents-${id}-${params}` so re-opening a channel replays the last response.
     */
    private readonly _cache = new Map<string, Observable<ChannelCacheType>>();

    /** Base endpoint for legacy channel-content association routes */
    private readonly _baseUrl = '/api/channel';

    /** Base endpoint for channel resources */
    private readonly _channelsUrl = '/api/channels';

    /** Endpoint for the genre list */
    private readonly _genresUrl = '/api/genres';

    /** Endpoint for channel-content mapping rows */
    private readonly _channelContentsUrl = '/api/channel-contents';

    /**
     * Genres, fetched once per app session.
     *
     * @remarks
     * `shareReplay(1)` rather than the shared cache map — the genre list is small,
     * immutable for a session, and read by both the filter chips and the edit modal.
     */
    /** Base endpoint for the pluralized channel collection routes */

    /** Genres change rarely — fetched once per app session and replayed to later subscribers */
    private readonly _genres$ = this._http
        .get<unknown>(this._genresUrl)
        .pipe(shareReplay({ bufferSize: 1, refCount: false }));

    /**
     * @public
     * @description Creates a channel along with its ordered content list.
     * @param channelData - The channel creation payload.
     * @returns Observable of the created channel.
     */
    public createChannel(channelData: CreateChannelRequest): Observable<ChannelResponse> {
        return this._http.post<ChannelResponse>(this._channelsUrl, channelData);
    }

    /**
     * @public
     * @description Searches the channel gallery. Used by the create flow to probe whether a
     * channel name is already taken, so responses are deliberately not cached.
     * @param options - Pagination, sort, and filter options.
     * @returns Observable of the matching channels.
     */
    public getChannelsBackup(
        options?: BaseQueryParams & { search?: string; sortBy?: string },
    ): Observable<ApiGetAllResponse<ApiChannelSummary>> {
        return this._http.post<ApiGetAllResponse<ApiChannelSummary>>(
            `${this._channelsUrl}/channel-gallery`,
            options ?? {},
        );
    }

    /**
     * @public
     * @description Lists the channels currently referencing a content item.
     * @param options - Query parameters; typically `{ filters: { contentId: { _eq } } }`.
     * @returns Observable of the matching channel-content rows.
     */
    public getAllChannelContents(
        options?: BaseQueryParams,
    ): Observable<ApiGetAllResponse<ApiChannelContent>> {
        return this._http.post<ApiGetAllResponse<ApiChannelContent>>(
            `${this._baseUrl}/channel-contents`,
            options ?? {},
        );
    }

    /**
     * @public
     * @description Appends content items to the end of an existing channel.
     * @param channelId - The channel to append contents to.
     * @param request - The contents to append, with their durations.
     * @returns Observable that completes once the contents are added.
     */
    public addChannelContents(
        channelId: string,
        request: AddChannelContentsRequest,
    ): Observable<void> {
        return this._http.post<void>(`${this._channelsUrl}/${channelId}/contents`, request);
    }

    /**
     * @public
     * @description Removes a content item from a single channel, without deleting the content itself.
     * @param channelId - The channel to remove the content from.
     * @param contentId - The content id to remove.
     * @returns Observable that completes once the mapping is removed.
     */
    public deleteChannelContent(channelId: string, contentId: string): Observable<void> {
        return this._http
            .delete<void>(`${this._channelContentsUrl}/${channelId}/${contentId}`)
            .pipe(tap(() => this.clearCache(channelId)));
    }

    /**
     * Updates how long a content item plays within a single channel.
     *
     * @param channelId - The channel the content belongs to.
     * @param contentId - The content id to update.
     * @param duration - The new in-channel duration, in seconds.
     * @returns Observable that completes once the duration is saved.
     */
    public updateChannelContentDuration(
        channelId: string,
        contentId: string,
        duration: number,
    ): Observable<void> {
        return this._http
            .patch<void>(`${this._channelContentsUrl}/${channelId}/${contentId}`, { duration })
            .pipe(tap(() => this.clearCache(channelId)));
    }

    /**
     * @public
     * @description Retrieves channels with optional pagination, sorting and filters.
     * @param options - Pagination, sort and filter options for the list request.
     * @returns Observable of the channel list response.
     */
    public getChannels(options?: ChannelQueryParams): Observable<ChannelListResponse> {
        return this._http.get<ChannelListResponse>(this._channelsUrl, {
            params: buildQueryParams(options),
        });
    }

    /**
     * @public
     * @description Retrieves the available channel genres.
     * @returns Observable of the genre list; shape is normalized by the caller.
     */
    public getGenres(): Observable<unknown> {
        return this._genres$;
    }

    /**
     * @public
     * @description Retrieves a single channel by id, including its attached contents.
     * @param id - The channel id.
     * @returns Observable of the channel detail response.
     */
    public getChannelById(id: string): Observable<ChannelResponse> {
        return this._sharedService.getCached(this._cache, `channel-${id}`, () =>
            this._http.get<ChannelResponse>(`${this._channelsUrl}/${id}`),
        ) as Observable<ChannelResponse>;
    }

    /**
     * @public
     * @description Lists a channel's contents from `GET /api/channels/:channelId/contents`. This
     * is the read the single-channel page uses for its grid, rather than the `contents` array
     * embedded in the channel-detail response, so the grid can paginate and filter independently.
     * @param channelId - The channel to list contents for.
     * @param options - Pagination, sort and filter options.
     * @returns Observable of the paginated mapping rows.
     */
    public getChannelContents(
        channelId: string,
        options?: ChannelQueryParams,
    ): Observable<ApiGetAllResponse<ApiChannelContentRow>> {
        return this._sharedService.getCached(
            this._cache,
            `contents-${channelId}-${JSON.stringify(options ?? {})}`,
            () =>
                this._http.get<ApiGetAllResponse<ApiChannelContentRow>>(
                    `${this._channelsUrl}/${channelId}/contents`,
                    { params: buildQueryParams(options) },
                ),
        ) as Observable<ApiGetAllResponse<ApiChannelContentRow>>;
    }

    /**
     * Retrieves a channel's Playing Where tree, accepting a bare array or a `{ data }` envelope.
     *
     * @param channelId - The channel to find playing locations for.
     * @returns Observable of the dealer roots.
     */
    public getPlayingWhere(channelId: string): Observable<ApiChannelPlayingWhereDealer[]> {
        return this._http
            .get<ApiChannelPlayingWhereDealer[] | { data: ApiChannelPlayingWhereDealer[] }>(
                `${this._channelsUrl}/${channelId}/playing-where`,
            )
            .pipe(map((res) => (Array.isArray(res) ? res : (res?.data ?? []))));
    }

    /**
     * @public
     * @description Updates a channel.
     * @param id - The channel id to update.
     * @param channelData - Partial channel payload; `{ isHero }` alone toggles hero status.
     * @returns Observable of the updated channel.
     */
    public editChannel(id: string, channelData: CreateChannelRequest): Observable<ChannelResponse> {
        return this._http
            .patch<ChannelResponse>(`${this._channelsUrl}/${id}`, channelData)
            .pipe(tap(() => this.clearCache(id)));
    }

    /**
     * @public
     * @description Deletes a channel by id.
     * @param id - The channel id to delete.
     * @returns Observable that completes once the channel is deleted.
     */
    public deleteChannel(id: string): Observable<void> {
        return this._http
            .delete<void>(`${this._channelsUrl}/${id}`)
            .pipe(tap(() => this.clearCache(id)));
    }

    /**
     * @public
     * @description Reorders a channel's contents.
     * @param channelId - The channel whose contents are being reordered.
     * @param orderedContentIds - Content ids in their new display order.
     * @returns Observable that completes once the order is saved.
     */
    public reorderChannelContents(
        channelId: string,
        orderedContentIds: string[],
    ): Observable<void> {
        return this._http
            .patch<void>(`${this._channelContentsUrl}/${channelId}/reorder`, {
                orderedContentIds,
            })
            .pipe(tap(() => this.clearCache(channelId)));
    }

    /**
     * @public
     * @description Bulk-deletes content items from a channel.
     * @param channelId - The channel to delete contents from.
     * @param contentIds - Ids of the content items to delete.
     * @returns Observable that completes once the contents are deleted.
     */
    public bulkDeleteChannelContents(channelId: string, contentIds: string[]): Observable<void> {
        return this._http
            .post<void>(`${this._channelsUrl}/${channelId}/contents/bulk-delete`, { contentIds })
            .pipe(tap(() => this.clearCache(channelId)));
    }

    /**
     * @public
     * @description Deletes a channel through the user-scoped route used by dealer roles.
     * @param channelId - The channel id to delete.
     * @param userId - The authenticated dealer's user id.
     * @returns Observable that completes once the mapping is removed.
     */
    public deleteChannelForUser(channelId: string, userId: string): Observable<void> {
        return this._http
            .delete<void>(`${this._channelsUrl}/${channelId}/users/${userId}`)
            .pipe(tap(() => this.clearCache(channelId)));
    }

    /** Drops cached channel reads so the next open fetches fresh data.
     *
     * @param channelId - Clears only this channel's entries; omit to clear every channel.
     * @returns void
     */
    public clearCache(channelId?: string): void {
        if (!channelId) {
            this._cache.clear();
            return;
        }

        for (const key of this._cache.keys()) {
            if (key === `channel-${channelId}` || key.startsWith(`contents-${channelId}-`)) {
                this._cache.delete(key);
            }
        }
    }
}
