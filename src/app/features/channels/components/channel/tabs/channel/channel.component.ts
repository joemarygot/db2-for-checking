/** Angular Imports */
import { isPlatformBrowser } from '@angular/common';
import {
    afterNextRender,
    Component,
    computed,
    ElementRef,
    inject,
    input,
    OnDestroy,
    OnInit,
    PLATFORM_ID,
    signal,
    viewChild,
} from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Router } from '@angular/router';

/** Third-Party Imports */
import { Subscription } from 'rxjs';

/** Core Imports */
import { AuthService, ChannelService, ChannelsListStateService } from '@core';

/** Third Party Imports */
import { ThumbnailItem } from '@ntv360/component-pantry';

/** Local Imports */
import { ChannelsListComponent } from '@features/channels/components/channel/channels-list/channels-list.component';
import {
    GenreItem,
    GenreObject,
} from '@features/channels/components/channel/channels-list/channels-list.interfaces';
import { EditChannelModalComponent } from '@features/channels/components/channel/edit-channel-modal/edit-channel-modal.component';
import { bindGenreTileTagColors, mapChannelsToGalleryItems } from '@features/channels/utils';
import { ChannelGalleryComponent, EmptyComponent, SearchbarComponent } from '@shared/components';
import { ChannelGallerySourceItem } from '@shared/components/channel-gallery/channel-gallery.utils';
import {
    FilterDropdownComponent,
    FilterOption,
} from '@shared/components/filter-dropdown/filter-dropdown.component';
import { SVG_ICONS } from '@shared/constants';
import { getFilterChipBackground, getFilterChipColor } from '@shared/utils';
import {
    CHANNEL_GALLERY_COLUMNS_MAX,
    computeChannelGalleryColumns,
    DEFAULT_SORT_SETTINGS,
    EMPTY_SORT_SETTINGS,
    GRID_ITEMS_PER_PAGE,
    LIST_ITEMS_PER_PAGE,
    MAX_VISIBLE_FILTERS,
    SEARCH_THRESHOLD,
    SORT_OPTIONS,
} from './channel.constants';
import { ActiveFilter, FilterGroup, SortFieldOption, SortOption } from './channel.interfaces';

@Component({
    selector: 'app-channel',
    imports: [
        FormsModule,
        SearchbarComponent,
        ChannelGalleryComponent,
        ChannelsListComponent,
        FilterDropdownComponent,
        EditChannelModalComponent,
        EmptyComponent,
    ],
    templateUrl: './channel.component.html',
    styleUrl: './channel.component.scss',
})
export class ChannelComponent implements OnInit, OnDestroy {
    /** Injects the Router for navigation */
    private readonly router = inject(Router);

    /** Injects the Platform ID to check for browser context */
    private readonly platformId = inject(PLATFORM_ID);

    /** Injects the ChannelService for API interactions */
    private readonly channelService = inject(ChannelService);

    /** Resolves the signed-in role and user */
    private readonly authService = inject(AuthService);

    /** Injects the ChannelsListStateService for centralized listing state */
    private readonly listState = inject(ChannelsListStateService);

    /** Whether the browser is the current platform */
    private readonly isBrowser = isPlatformBrowser(this.platformId);

    /** Whether to show action buttons (edit/delete) on items in the gallery */
    public readonly showActions = input<boolean>(true);

    /** Whether to show descriptive tags on the channel thumbnails */
    public readonly showThumbnailTag = input<boolean>(true);

    /** Shared searchbar, cleared programmatically when the search chip is removed */
    protected readonly searchbarRef = viewChild(SearchbarComponent);

    /** Sprite-based icon ids. */
    protected readonly svgIcons = SVG_ICONS;

    /** Relative path to the SVG sprite asset. */
    protected readonly spritePath = 'assets/icons/icons-sprite.svg';

    /** Current visual display mode for the channel listing */
    protected readonly viewMode = this.listState.viewMode;

    /** Active search query string for filtering channels by name */
    protected readonly searchQuery = this.listState.searchQuery;

    /** Signal-driven sort settings, at most one field non-null */
    protected readonly sortSettings = this.listState.sortSettings;

    /**
     * The single field the list is ordered by, paired with its direction.
     *
     * @remarks
     * Null only while nothing is selected, which {@link removeFilter} and
     * {@link clearAllFilters} avoid by falling back to the default order.
     */
    private readonly activeSort = computed<{
        option: SortFieldOption;
        direction: 'asc' | 'desc';
    } | null>(() => {
        const settings = this.sortSettings();

        for (const option of this.sortOptions) {
            const direction = settings[option.value];
            if (direction) return { option, direction };
        }
        return null;
    });

    /** Currently loaded channel items mapped for display */
    protected readonly channelItems = this.listState.channelItems;

    /** Channel items typed for pantry gallery input (per-item stats enriched inside gallery) */
    protected readonly channelGalleryItems = computed<ChannelGallerySourceItem[]>(() =>
        this.channelItems(),
    );

    /** Current active page index in the paginated results */
    protected readonly currentPage = this.listState.currentPage;

    /** Total number of items available on the server matching current filters */
    protected readonly totalItems = this.listState.totalItems;

    /** Whether there are more results available beyond the current page */
    protected readonly hasMoreItems = this.listState.hasMoreItems;

    /** Loading state for appending additional paginated results */
    protected readonly isLoadingMore = this.listState.isLoadingMore;

    /** Loading state for the initial or re-filtered result set */
    protected readonly isLoading = this.listState.isLoading;

    /** Loading state specifically for the channel deletion process */
    protected readonly isDeletingChannel = this.listState.isDeletingChannel;

    /** Collection of all available genres for filtering purposes */
    protected readonly genres = this.listState.genres;

    /** Set of genre IDs currently applied as active filters */
    protected readonly selectedGenres = this.listState.selectedGenres;

    /** Number of items requested from the API — always uses grid page size */
    protected itemsPerPage = GRID_ITEMS_PER_PAGE;

    /** How many items the list view currently reveals from the loaded set */
    private readonly listDisplayCount = signal(LIST_ITEMS_PER_PAGE);

    /** Items visible to the template — full set for grid, sliced for list view */
    protected readonly visibleChannelItems = computed(() =>
        this.viewMode() === 'list'
            ? this.channelItems().slice(0, this.listDisplayCount())
            : this.channelItems(),
    );

    /** Whether the list view has more rows to show (from cache or API) */
    protected readonly listHasMore = computed(
        () => this.listDisplayCount() < this.channelItems().length || this.hasMoreItems(),
    );

    /** Whether the fetch has settled with no channels to show, in either view */
    protected readonly isEmpty = computed(
        () => !this.isLoading() && this.channelItems().length === 0,
    );

    /**
     * Whether a search term or genre filter is narrowing the results, so the empty state can
     * tell "nothing matches" apart from "nothing exists yet". Sort is left out — it only
     * reorders.
     */
    protected readonly isFiltered = computed(
        () => !!this.searchQuery().trim() || this.selectedGenres().length > 0,
    );

    /** Visibility state for the overflow filters popover */
    protected readonly filtersPopoverOpen = signal<boolean>(false);

    /** Static list of available sort options for the UI */
    protected readonly sortOptions = SORT_OPTIONS;

    /**
     * Responsive gallery column count (updated on resize).
     * Initialized from viewport width so the skeleton grid matches the loaded layout on first paint
     * (avoids a 1-column flash before ngOnInit runs).
     */
    protected readonly galleryColumns = signal(
        this.isBrowser
            ? computeChannelGalleryColumns(window.innerWidth)
            : CHANNEL_GALLERY_COLUMNS_MAX,
    );

    /** Thumbnail tile height — mobile-first clamps; desktop uses design tokens from shell CSS vars. */
    protected readonly thumbnailTileHeight = computed(
        () => 'var(--channels-thumbnail-tile-height, clamp(6.5rem, 9dvh, 10.75rem))',
    );

    /** Thumbnail Tile Width */
    protected readonly thumbnailTileWidth = computed(() =>
        this.galleryColumns() <= 2
            ? '100%'
            : 'var(--channels-thumbnail-tile-width, clamp(8.5rem, 42vw, 13.8125rem))',
    );

    /**
     * Trimmed term the list was last fetched with. Lets an Enter-triggered search and the
     * searchbar's debounced emission for the same term share one request. Seeded with the
     * persisted query so the searchbar's restored value doesn't refetch on mount.
     */
    private lastSearchedTerm: string = this.searchQuery().trim();

    /** Observes the grid scroll container width for responsive column count */
    private galleryResizeObserver: ResizeObserver | null = null;

    /** Reference to the channel grid scroll container */
    protected readonly channelContentWrapper =
        viewChild<ElementRef<HTMLElement>>('channelContentWrapper');

    /** Reference to the list view, for scroll preservation on load-more */
    protected readonly channelsListRef = viewChild(ChannelsListComponent);

    /** Tracks the active channels API subscription to allow cancellation on re-fetch */
    private channelsFetchSub: Subscription | null = null;

    /** Current channel data being processed in the edit modal */
    protected readonly editingChannel = signal<GenreItem | null>(null);

    /** Whether the Channel Details modal is mounted */
    protected readonly showEditChannelModal = signal<boolean>(false);

    public constructor() {
        afterNextRender(() => {
            if (!this.isBrowser) {
                return;
            }
            this.setupGalleryResizeObserver();
        });

        bindGenreTileTagColors('app-channel', () =>
            this.channelItems().map((item) => ({
                name: item.name,
                colors: (item.genreObjects ?? []).map((genre) => genre.textColor),
            })),
        );

        // Prevent initial "No records" flicker on first mount:
        // if no cached data exists, force loading state before first paint.
        if (this.channelItems().length === 0) {
            this.isLoading.set(true);
        }
    }

    /**
     * @public
     * @definition Sets the visual display mode (grid or list) and updates pagination size
     * @description Sets the visual display mode (grid or list) and updates pagination size
     * @param mode - The new view mode to apply
     * @returns void
     */
    public setViewMode(mode: 'grid' | 'list'): void {
        if (this.viewMode() === mode) return;
        this.viewMode.set(mode);
        if (mode === 'list') {
            // Reset list slice to first 15 — no API call needed
            this.listDisplayCount.set(LIST_ITEMS_PER_PAGE);
        }
    }

    /**
     * @public
     * @description Splits active filters into visible chips and overflow items for popover display
     * @returns Mapped group of visible and overflow filters
     */
    public readonly visibleFiltersAndOverflow = computed<FilterGroup>(() => {
        const all = this.activeFilters();
        const max = MAX_VISIBLE_FILTERS;
        const visibleFilterItems = all.slice(0, max);
        const overflowFilterItems = all.slice(max);
        return { visible: visibleFilterItems, overflow: overflowFilterItems };
    });

    /**
     * @public
     * @definition Dismisses the active filters overflow popover
     * @description Dismisses the active filters overflow popover
     * @returns void
     */
    public closeFiltersPopover(): void {
        this.filtersPopoverOpen.set(false);
    }

    /** Primary computation for resolving the flat array of active filter chips */
    protected readonly activeFilters = computed<ActiveFilter[]>(() => {
        const filters: ActiveFilter[] = [];

        // Search filter
        if (this.searchQuery().trim()) {
            filters.push({
                id: 'search',
                groupLabel: 'Search',
                label: this.searchQuery(),
                type: 'search',
            });
        }

        // Genre filters
        const allGenresList = this.genres();
        this.selectedGenres().forEach((genreId) => {
            const genreItem = allGenresList.find((g) => g.genreId === genreId);

            filters.push({
                id: genreId,
                groupLabel: 'Genre',
                label: genreItem?.genreName || genreId,
                type: 'genre',
            });
        });

        // Sort filter: one field orders the list, so this is at most one chip. The default
        // (Date Created, newest first) stays off the row to reduce noise.
        const currentSort = this.activeSort();
        const isDefaultSort =
            currentSort?.option.value === 'createdAt' && currentSort.direction === 'desc';

        if (currentSort && !isDefaultSort) {
            const directionLabel = currentSort.option.directions.find(
                (entry) => entry.direction === currentSort.direction,
            )?.label;

            filters.push({
                id: `sort-${currentSort.option.value}`,
                groupLabel: currentSort.option.label,
                label: directionLabel ?? currentSort.direction,
                type: 'sort',
            });
        }
        return filters;
    });

    /**
     * @public
     * @definition Initializes the component and triggers initial data loading if cache is empty
     * @description Initializes the component and triggers initial data loading if cache is empty
     * @returns void
     */
    public ngOnInit(): void {
        if (!this.isBrowser) return;

        this.updateGalleryColumns();

        // Load genres and channels only if we don't have cached items to prevent redundant refetching
        if (this.channelItems().length === 0) {
            this.getGenresAndThenChannels();
        }
    }

    /**
     * @public
     * @definition Cancels any in-flight API subscription on component teardown
     * @description Cancels any in-flight API subscription on component teardown
     * @returns void
     */
    public ngOnDestroy(): void {
        this.channelsFetchSub?.unsubscribe();

        this.galleryResizeObserver?.disconnect();
        this.galleryResizeObserver = null;
    }

    /**
     * @private
     * @definition Observes the channel content wrapper and updates gallery columns from its width
     * @description Observes the channel content wrapper and updates gallery columns from its width
     * @returns void
     */
    private setupGalleryResizeObserver(): void {
        const element = this.channelContentWrapper()?.nativeElement;
        if (!element) {
            this.updateGalleryColumns();
            return;
        }

        if (typeof ResizeObserver === 'undefined') {
            this.updateGalleryColumns();
            return;
        }

        this.galleryResizeObserver?.disconnect();
        this.galleryResizeObserver = new ResizeObserver((entries) => {
            const width = entries[0]?.contentRect.width;
            if (width && width > 0) {
                this.galleryColumns.set(computeChannelGalleryColumns(width));
            }
        });
        this.galleryResizeObserver.observe(element);
        this.updateGalleryColumns();
    }

    /**
     * @private
     * @definition Updates gallery column count from the grid scroll container width
     * @description Updates gallery column count from the grid scroll container width
     * @returns void
     */
    private updateGalleryColumns(): void {
        if (!this.isBrowser) {
            return;
        }

        const wrapperWidth =
            this.channelContentWrapper()?.nativeElement?.clientWidth ?? window.innerWidth;
        this.galleryColumns.set(computeChannelGalleryColumns(wrapperWidth));
    }

    /**
     * @public
     * @description Handle channel item click - navigate to the single channel page
     * @param event - Click event mixed with item metadata and index
     * @returns void
     */
    public onChannelClick(event: {
        item: ThumbnailItem | GenreItem;
        index: number;
        event: Event;
    }): void {
        const channelId = event.item.id;
        this.router.navigate(['/channels', channelId]);
    }

    /**
     * @public
     * @description Handle a list-view row click (thumbnail/name cell) — navigate to the single
     * channel page, same destination as the grid view's thumbnail click.
     * @param item - The clicked row's channel.
     * @returns void
     */
    public onListRowClick(item: GenreItem): void {
        this.router.navigate(['/channels', item.id]);
    }

    /**
     * @public
     * @definition Forces an immediate refresh of the channel list with current filters
     * @description Forces an immediate refresh of the channel list with current filters
     * @returns void
     */
    public onSearch(): void {
        this.currentPage.set(1);
        this.getChannels(false);
    }

    /**
     * @public
     * @definition Runs a server-side search for the searchbar's debounced term
     * @description Bound to `app-searchbar`'s `searchTriggered`, which already debounces. Fetches
     * once the term clears the threshold or is emptied, skipping a term already fetched.
     * @param value - The debounced search term
     * @returns void
     */
    public onSearchValueChange(value: string): void {
        this.searchQuery.set(value);

        const trimmedValue = value.trim();
        if (trimmedValue.length > 0 && trimmedValue.length < SEARCH_THRESHOLD) return;
        if (trimmedValue === this.lastSearchedTerm) return;

        this.lastSearchedTerm = trimmedValue;
        this.onSearch();
    }

    /**
     * @public
     * @definition Handles keyup events in search bar to trigger immediate search on 'Enter'
     * @description Searches straight away instead of waiting out the debounce. The debounced
     * emission that follows is skipped by {@link onSearchValueChange} as the same term.
     * @param event - Standard KeyboardEvent
     * @returns void
     */
    public onKeyup(event: KeyboardEvent): void {
        if (event.key !== 'Enter') return;

        this.lastSearchedTerm = this.searchQuery().trim();
        this.onSearch();
    }

    /**
     * @private
     * @definition Orchestrates the fetching of genres followed by initial channel data to ensure correct mapping
     * @description Orchestrates the fetching of genres followed by initial channel data to ensure correct mapping
     * @returns void
     */
    private getGenresAndThenChannels(): void {
        this.channelService.getGenres().subscribe({
            next: (response: unknown) => {
                const res = response as { data?: GenreObject[] };
                const genresData = res.data || (Array.isArray(response) ? response : []);
                if (Array.isArray(genresData)) {
                    this.genres.set(genresData as GenreObject[]);
                }
                this.getChannels();
            },
            error: () => {
                // Background error: fall back to loading channels without proper genre associations
                this.getChannels();
            },
        });
    }

    /**
     * @public
     * @definition Toggles the selection state of a genre filter and refreshes the list
     * @description Toggles the selection state of a genre filter and refreshes the list
     * @param genreId - The ID of the genre to toggle
     * @returns void
     */
    public toggleGenreSelection(genreId: string): void {
        this.selectedGenres.update((selected) => {
            if (selected.includes(genreId)) {
                return selected.filter((id) => id !== genreId);
            } else {
                return [...selected, genreId];
            }
        });
        this.currentPage.set(1);
        this.getChannels(false);
    }

    /**
     * @public
     * @description Base colour for a chip's group — its label and border, bound to `--chip-color`
     * @param groupLabel - The chip's group label, if it carries one
     * @returns A hex colour from the shared filter-chip palette
     */
    public chipColor(groupLabel?: string): string {
        return getFilterChipColor(groupLabel);
    }

    /**
     * @public
     * @description Background tint for a chip's group, bound to `--chip-bg`
     * @param groupLabel - The chip's group label, if it carries one
     * @returns The group's base colour at the shared chip background opacity
     */
    public chipBackground(groupLabel?: string): string {
        return getFilterChipBackground(groupLabel);
    }

    /**
     * @public
     * @definition Removes a specific active filter and refreshes the channel list
     * @description Removes a specific active filter and refreshes the channel list
     * @param filter - The filter metadata to remove
     * @returns void
     */
    public removeFilter(filter: ActiveFilter): void {
        if (filter.type === 'search') {
            this.resetSearch();
        } else if (filter.type === 'genre') {
            this.selectedGenres.update((selected) => selected.filter((id) => id !== filter.id));
        } else if (filter.type === 'sort') {
            // Only one field sorts at a time, so dropping its chip leaves the list unordered
            // and it falls back to the default.
            this.sortSettings.set({ ...DEFAULT_SORT_SETTINGS });
        }
        this.currentPage.set(1);
        this.getChannels(false);
    }

    /**
     * @public
     * @definition Resets all active filters and triggers a clean list reload
     * @description Resets all active filters and triggers a clean list reload
     * @returns void
     */
    public clearAllFilters(): void {
        this.resetSearch();
        this.selectedGenres.set([]);
        this.sortSettings.set({ ...DEFAULT_SORT_SETTINGS });
        this.currentPage.set(1);
        this.listDisplayCount.set(LIST_ITEMS_PER_PAGE);
        this.getChannels(false);
    }

    /**
     * @private
     * @definition Empties the search query and the searchbar input
     * @description The searchbar is cleared without emitting, so callers reload the list
     * themselves exactly once.
     * @returns void
     */
    private resetSearch(): void {
        this.searchQuery.set('');
        this.lastSearchedTerm = '';
        this.searchbarRef()?.clear();
    }

    /**
     * Expanded state for the filter and sort groups, keyed by group id.
     *
     * @remarks
     * Owned here rather than in the dropdowns because {@link filterTree} and {@link sortTree}
     * are computeds: they rebuild on every state change, which would discard flags the dropdown
     * mutates in place. Same approach as `license-filter`.
     *
     * Groups open by default, as the design draws them — each panel holds one or two groups, so
     * a collapsed default would open onto nothing but headers. The map is shared across both
     * dropdowns; their ids do not collide.
     */
    private readonly filterExpandedMap = signal<Record<string, boolean>>({});

    /**
     * Genre filters shaped for the "Filter by" `app-filter-dropdown` in `grouped` mode.
     *
     * @remarks
     * Node ids are namespaced (`genre:<id>`) to match {@link onFilterChange}, which still has to
     * recover the genre id from the row it is handed.
     */
    protected readonly filterTree = computed<FilterOption[]>(() => {
        const selectedGenreIds = new Set(this.selectedGenres());
        const expandedMap = this.filterExpandedMap();

        return [
            {
                id: 'genre',
                label: 'Genre',
                expanded: expandedMap['genre'] ?? true,
                children: this.genres().map((genre) => ({
                    id: `genre:${genre.genreId}`,
                    label: genre.genreName,
                    value: `genre:${genre.genreId}`,
                    checked: selectedGenreIds.has(genre.genreId),
                })),
            },
        ];
    });

    /**
     * Sort fields shaped for the "Sort by" `app-filter-dropdown` in `grouped` mode.
     *
     * @remarks
     * Each group is flagged `isRadio`, which the dropdown reads off the *parent* to render its
     * children as radio circles. The dropdown only clears siblings inside one group, so the
     * exclusivity across groups comes from {@link sortSettings} instead: {@link selectSortOption}
     * blanks every field before setting the picked one and this computed rebuilds from it, so
     * choosing Name A-Z drops whatever Date Created held, chip included.
     *
     * No `icon` is passed — the design draws these as plain radios, and the dropdown swaps the
     * circle for a glyph on any leaf that carries one. Node ids are namespaced
     * (`channelName:asc`) so {@link onSortChange} can recover the field and direction.
     */
    protected readonly sortTree = computed<FilterOption[]>(() => {
        const settings = this.sortSettings();
        const expandedMap = this.filterExpandedMap();

        return this.sortOptions.map((option) => ({
            id: option.value,
            label: option.label,
            isRadio: true,
            expanded: expandedMap[option.value] ?? true,
            children: option.directions.map(({ direction, label }) => ({
                id: `${option.value}:${direction}`,
                label,
                value: `${option.value}:${direction}`,
                checked: settings[option.value] === direction,
            })),
        }));
    });

    /**
     * @protected
     * @description Applies a genre toggle from the "Filter by" dropdown.
     * @param event - The toggled node and its new checked state.
     * @returns void
     */
    protected onFilterChange(event: { node: FilterOption; checked: boolean }): void {
        const nodeId = event.node.id ?? '';
        if (!nodeId.startsWith('genre:')) return;

        this.toggleGenreSelection(nodeId.slice('genre:'.length));
    }

    /**
     * @protected
     * @description Applies a field and direction picked in the "Sort by" dropdown.
     * @param event - The toggled node and its new checked state.
     * @returns void
     */
    protected onSortChange(event: { node: FilterOption; checked: boolean }): void {
        const [field, direction] = (event.node.id ?? '').split(':');
        if (field && (direction === 'asc' || direction === 'desc')) {
            this.selectSortOption(field as SortOption, direction);
        }
    }

    /**
     * @protected
     * @description Records a group's expand/collapse state, read off the emitted node — the
     * dropdown has already applied it, and also collapses a parent outright when its checkbox is
     * toggled, which a blind flip would turn back into an expand.
     * @param node - The group whose toggle was clicked.
     * @returns void
     */
    protected onFilterExpandToggle(node: FilterOption): void {
        const nodeId = node.id;
        if (!nodeId) return;
        this.filterExpandedMap.update((map) => ({ ...map, [nodeId]: !!node.expanded }));
    }

    /**
     * @public
     * @definition Applies a specific sort field and direction, then refreshes the list
     * @description Applies a specific sort field and direction, then refreshes the list. The
     * fields are mutually exclusive, so every other one is blanked — picking Name clears the
     * radio and the chip Date Created held.
     * @param option - Field to sort by
     * @param direction - ASC or DESC
     * @returns void
     */
    public selectSortOption(option: SortOption, direction: 'asc' | 'desc'): void {
        this.sortSettings.set({ ...EMPTY_SORT_SETTINGS, [option]: direction });
        this.currentPage.set(1);
        this.getChannels(false);
    }

    /**
     * @private
     * @definition Fetches the channel collection from the API with current pagination and filter settings
     * @description Fetches the channel collection from the API with current pagination and filter settings
     * @param append - Whether to accumulate results into the current list or replace it
     * @returns void
     */
    private getChannels(append = false): void {
        // Cancel any in-flight request so a slow filtered response cannot overwrite a newer result
        this.channelsFetchSub?.unsubscribe();

        const pageIndex = append ? this.currentPage() + 1 : this.currentPage();

        if (append) {
            this.isLoadingMore.set(true);
        } else {
            this.isLoading.set(true);
            this.channelItems.set([]);
        }

        const activeFiltersMap: Record<string, unknown> = {};
        const queryTerm = (this.searchQuery() || '').trim();
        if (queryTerm) {
            activeFiltersMap['channelName'] = { _ilike: queryTerm };
        }

        const activeGenreIds = this.selectedGenres();
        if (activeGenreIds.length > 0) {
            activeFiltersMap['genreIds'] = { _in: activeGenreIds };
        }

        // One field travels, which is all the endpoint takes: it validates `sortBy` as a single
        // field name ("must contain only alphabetic characters, optionally with a single
        // dot-separated segment") and `sortOrder` as one of ASC/DESC, so a pair would be a 400.
        const currentSort = this.activeSort();

        const requestOptions = {
            page: pageIndex,
            limit: this.itemsPerPage,
            sortBy: currentSort?.option.value || undefined,
            sortOrder: (currentSort?.direction.toUpperCase() as 'ASC' | 'DESC') || 'DESC',
            filters: activeFiltersMap,
        };

        // Dealer / Dealer Admin: same GET /api/channels as other roles — no `dealer` / user id query param; BFF uses session.
        this.channelsFetchSub = this.channelService.getChannels(requestOptions).subscribe({
            next: (response) => {
                const mappedChannelList = mapChannelsToGalleryItems(response.data, this.genres());

                if (append) {
                    this.channelItems.update((items) => [...items, ...mappedChannelList]);
                } else {
                    this.channelItems.set(mappedChannelList);
                }

                this.currentPage.set(response.meta.pagination.page);
                this.totalItems.set(response.meta.pagination.totalCount);
                this.hasMoreItems.set(response.meta.pagination.hasNextPage);
                this.isLoadingMore.set(false);
                this.isLoading.set(false);
            },
            error: () => {
                this.isLoadingMore.set(false);
                this.isLoading.set(false);
            },
        });
    }

    /**
     * @public
     * @definition Triggers loading of the next page of paginated results
     * @description Triggers loading of the next page of paginated results
     * @returns void
     */
    public loadMore(): void {
        if (this.viewMode() === 'list') {
            // Capture the scroll offset before more rows are revealed, so the table does
            // not jump under the user.
            this.channelsListRef()?.captureScrollPosition();

            const nextCount = this.listDisplayCount() + LIST_ITEMS_PER_PAGE;
            this.listDisplayCount.set(nextCount);
            // Only hit the API if we've revealed all cached items and there are more server-side
            if (
                nextCount >= this.channelItems().length &&
                this.hasMoreItems() &&
                !this.isLoadingMore()
            ) {
                this.getChannels(true);
            }
            return;
        }
        if (this.hasMoreItems() && !this.isLoadingMore()) {
            this.getChannels(true);
        }
    }

    /**
     * @public
     * @definition Number of rows currently rendered, for the pagination footer
     * @description List view reveals a slice of the cache, grid view renders everything
     * fetched so far, so the count differs per view mode.
     * @returns Count of items on screen
     */
    public shownItemCount(): number {
        return this.viewMode() === 'list'
            ? this.visibleChannelItems().length
            : this.channelItems().length;
    }

    /**
     * @public
     * @definition Handles action clicks (edit/delete) from the gallery component
     * @description Handles action clicks (edit/delete) from the gallery component
     * @param event - Encapsulated action event data
     * @returns void
     */
    public onActionClick(event: unknown): void {
        const e = event as {
            action?: string;
            type?: string;
            actionType?: string;
            item?: GenreItem;
            id?: string;
        };
        const actionType = e?.action || e?.type || e?.actionType || '';
        const targetItem = (e?.item ?? e) as GenreItem | undefined;

        if (!targetItem?.id) return;

        const isDealerScoped: boolean = this.authService.isDealerScoped();

        if (actionType.toLowerCase() === 'edit') {
            if (!isDealerScoped) this.openEditModal(targetItem);
        } else if (actionType.toLowerCase() === 'delete') {
            const userId: string = this.authService.getUserId() ?? '';
            const delete$ =
                isDealerScoped && userId
                    ? this.channelService.deleteChannelForUser(targetItem.id, userId)
                    : this.channelService.deleteChannel(targetItem.id);
            this.isDeletingChannel.set(true);
            delete$.subscribe({
                next: () => {
                    this.isDeletingChannel.set(false);
                    this.onChannelDeleted();
                },
                error: () => {
                    this.isDeletingChannel.set(false);
                },
            });
        }
    }

    /**
     * @public
     * @definition Opens the edit modal for a specific channel item
     * @description Opens the edit modal for a specific channel item
     * @param item - Channel the edit action was raised on
     * @returns void
     */
    public openEditModal(item: GenreItem): void {
        this.editingChannel.set({ ...item });
        this.showEditChannelModal.set(true);
    }

    /**
     * @public
     * @definition Listener for successful channel updates from the edit modal
     * @description Listener for successful channel updates from the edit modal
     * @returns void
     */
    public onChannelUpdated(): void {
        this.onEditModalClosed();
        this.currentPage.set(1);
        this.getChannels(false);
    }

    /**
     * @public
     * @definition Listener for the edit modal closing, resets state
     */
    public onEditModalClosed(): void {
        this.showEditChannelModal.set(false);
        this.editingChannel.set(null);
    }

    /**
     * @public
     * @definition Listener for successful channel deletion, triggers a refresh of the list
     */
    public onChannelDeleted(): void {
        this.currentPage.set(1);
        this.getChannels(false);
    }

    /**
     * @public
     * @definition Forces a refresh of the channel list, resetting to the first page
     */
    public refresh(): void {
        this.currentPage.set(1);
        this.getChannels(false);
    }
}
