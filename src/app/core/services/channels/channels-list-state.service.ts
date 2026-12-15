/** Angular Imports */
import { Injectable, signal } from '@angular/core';

/** Feature Imports */
import {
    GenreItem,
    GenreObject,
} from '@features/channels/components/channel/channels-list/channels-list.interfaces';

/** Supported sorting fields for the channels list */
type SortOption = 'channelName' | 'createdAt' | 'genre';

/**
 * @description Service to manage the state of the channels list.
 * Persists data across navigation to avoid redundant refetching.
 */
@Injectable({
    providedIn: 'root',
})
export class ChannelsListStateService {
    /** ─── Channels List State ─── */
    /** Persisted list of fetched channel items */
    public readonly channelItems = signal<GenreItem[]>([]);
    /** Current pagination page number */
    public readonly currentPage = signal<number>(1);
    /** Total number of channels available on the server */
    public readonly totalItems = signal<number>(0);
    /** Whether there are more items to load via pagination */
    public readonly hasMoreItems = signal<boolean>(false);
    /** Loading state for the initial channel fetch */
    public readonly isLoading = signal<boolean>(false);
    /** Loading state for subsequent pagination fetches */
    public readonly isLoadingMore = signal<boolean>(false);
    /** Loading state when a channel deletion is in progress */
    public readonly isDeletingChannel = signal<boolean>(false);

    /** ─── Filter & Sort State ─── */
    /** Active search query for filtering channels */
    public readonly searchQuery = signal<string>('');
    /** List of selected genre IDs for filtering */
    public readonly selectedGenres = signal<string[]>([]);
    /** Master list of available genres for the filter dropdown */
    public readonly genres = signal<GenreObject[]>([]);
    /** Current UI view mode for the gallery */
    public readonly viewMode = signal<'grid' | 'list'>('grid');
    /**
     * Mapping of sort fields to their current sort direction.
     *
     * @remarks
     * The fields are mutually exclusive, so at most one entry is non-null: the Sort by popup
     * is one radio group spread over two headings, and the non-null key is what the list is
     * ordered by. Nothing has to record precedence.
     */
    public readonly sortSettings = signal<Record<SortOption, 'asc' | 'desc' | null>>({
        channelName: null,
        createdAt: 'desc',
        genre: null,
    });

    /** ─── Helper Methods ─── */
    /**
     * @public
     * @description Clears just the cached page of channel items (and their pagination
     * counters), leaving filter/sort/view preferences untouched.s
     */
    public invalidateChannelItems(): void {
        this.channelItems.set([]);
        this.currentPage.set(1);
        this.totalItems.set(0);
        this.hasMoreItems.set(false);
    }

    /**
     * @public
     * @definition Resets the state.
     * @description Resets the state.
     * @returns void
     */
    public reset(): void {
        this.channelItems.set([]);
        this.currentPage.set(1);
        this.totalItems.set(0);
        this.hasMoreItems.set(false);
        this.searchQuery.set('');
        this.selectedGenres.set([]);
        this.sortSettings.set({
            channelName: null,
            createdAt: 'desc',
            genre: null,
        });
    }
}
