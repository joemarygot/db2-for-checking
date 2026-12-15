/** Angular Imports */
import { isPlatformBrowser } from '@angular/common';
import {
    ChangeDetectionStrategy,
    ChangeDetectorRef,
    Component,
    computed,
    DestroyRef,
    effect,
    inject,
    input,
    NgZone,
    OnDestroy,
    PLATFORM_ID,
    signal,
    untracked,
    viewChild,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { DomSanitizer, SafeHtml } from '@angular/platform-browser';
import { Subscription } from 'rxjs';

/** Local Imports */
import {
    ChannelApiContent,
    ChannelCreationStateService,
    ChannelLibraryService,
    PendingUploadFile,
    SocketService,
    VideoConversionStatus,
} from '@core';
import { FilestackUploadService } from '@core/services/filestack/filestack.service';
import { FILE_ICONS } from '@shared/constants/file-icons';
import { UIChannelLibraryItem } from '@shared/interfaces';
import { Logger } from '@shared/utils/logger.util';

/** Component imports */
import {
    ChannelLibraryContentsResponse,
    ContentListApiMeta,
    PreSearchPaginationState,
} from '@features/channels/interfaces';
import {
    Button,
    Card,
    Searchbar,
    ThumbnailConfig,
    ThumbnailItem,
    Toast,
    UploadFile,
} from '@ntv360/component-pantry';
import { ReservedUploadName, UploaderComponent } from '@shared/components';
import { ChannelLibraryGalleryComponent } from '@shared/components/channel-library-gallery/channel-library-gallery.component';
import { DEFAULT_THUMBNAIL_CONFIG } from '@shared/constants/channel-library.constants';
import {
    getBaseFilename,
    getContentType,
    getFileExtension,
    isVideoStillConverting,
    toMediaThumbnailUrl,
    validateFilename,
    waitForVideoPosterToBeReady,
} from '@shared/utils';

/** Extended media item shape used during content selection (API + UI fields). */
type SelectContentMediaItem = ThumbnailItem & {
    uuid?: string;
    thumbnail?: string;
    thumbnailUrl?: string;
    imageUrl?: string;
    poster?: string;
    url?: string;
    fileSize?: number;
    isConverted?: boolean;
    isConvertingFailed?: boolean;
    isSelected?: boolean;
    uploadedBy?: string;
    uploadedAt?: string;
    metadata?: Record<string, unknown> & {
        fileName?: string;
        uuid?: string;
        isNewUpload?: boolean;
        thumbnail?: string;
        /** The record's own poster URL, shown once it exists */
        posterUrl?: string;
        videoUrl?: string;
        originalBlobUrl?: string;
        duration?: number | string;
        fileSize?: number;
    };
};

/** Channel-library row plus the loosely-typed extras older list envelopes still carry. */
type ContentItemWithExtras = ChannelApiContent & {
    id?: string;
    uuid?: string;
    duration?: string | number;
    updatedAt?: string;
};

interface PantryThumbnailGallery {
    selectedItems?: { set?: (ids: Set<string>) => void } | ThumbnailItem[];
    setSelectedItems?: (items: ThumbnailItem[]) => void;
    selectItem?: (item: ThumbnailItem) => void;
    clearSelection?: () => void;
}

/** Skeleton rows while the select-content gallery is loading (matches channel-library) */
const SELECT_CONTENT_SKELETON_ROWS: number = 4;

/**
 * Most tiles per row, per the design. The grid itself is `auto-fill` in the SCSS, so it drops
 * columns on its own as the step narrows; this only caps it and sizes the skeleton.
 */
const SELECT_CONTENT_MAX_COLUMNS: number = 10;

/**
 * Select Content Component
 * Allows users to select content items for their channel
 */
@Component({
    selector: 'app-select-content',
    imports: [
        FormsModule,
        Button,
        Searchbar,
        Toast,
        ChannelLibraryGalleryComponent,
        UploaderComponent,
        Card,
    ],
    templateUrl: './select-content.component.html',
    styleUrl: './select-content.component.scss',
    changeDetection: ChangeDetectionStrategy.OnPush,
    standalone: true,
})
export class SelectContentComponent implements OnDestroy {
    /**Injected Services from channelLibrary */
    private readonly channelLibraryService = inject(ChannelLibraryService);

    /**Injected Services from channel */
    private readonly stateService = inject(ChannelCreationStateService);

    /**Injected Services from shared */
    private readonly sanitizer = inject(DomSanitizer);
    /** Cdr */
    private readonly cdr = inject(ChangeDetectorRef);
    /** Ng Zone */
    private readonly ngZone = inject(NgZone);
    /** Socket Service */
    private readonly socketService = inject(SocketService);
    /** Filestack Service */
    private readonly filestackUploadService = inject(FilestackUploadService);
    /** Platform Id */
    private readonly platformId = inject(PLATFORM_ID);

    /** Fills the step panel; scroll lives on the gallery grid (same pattern as channel-library) */
    public readonly galleryContentHeight = '100%';

    /** Most tiles per row; the SCSS `auto-fill` grid drops below it as the step narrows */
    public readonly galleryColumns = signal<number>(SELECT_CONTENT_MAX_COLUMNS);

    /** Thumbnail grid behavior — channel-library defaults, capped at the design's 10 columns */
    public readonly thumbnailConfig: ThumbnailConfig = {
        ...DEFAULT_THUMBNAIL_CONFIG,
        columns: SELECT_CONTENT_MAX_COLUMNS,
    };

    // Icons are sanitized once. As getters each returned a new `SafeHtml` on every
    // change-detection pass, so Angular treated `[innerHTML]` as changed and rewrote the DOM.

    /** Search icon (left side) from file-icons */
    public readonly searchIcon: SafeHtml = this.sanitizer.bypassSecurityTrustHtml(
        FILE_ICONS['SEARCH_SMALL'],
    );

    /** Reference to the create content modal */

    /** Whether this step is currently active/visible */
    public readonly isActive = input<boolean>(false);

    /** Selected items */
    public readonly selectedItems = signal<ThumbnailItem[]>([]);

    /** Error state for validation */
    public readonly showError = signal<boolean>(false);
    /** Upload filename validation error */
    public readonly uploadValidationError = signal<string>('');

    /** Loading state */
    public readonly isLoading = signal<boolean>(false);

    /** Initial load complete flag */
    public readonly initialLoadComplete = signal<boolean>(false);

    /** Media items to display */
    public readonly mediaItems = signal<ThumbnailItem[]>([]);

    /** All media items (for filtering) */
    private allMediaItems: ThumbnailItem[] = [];

    /** Search query */
    public searchQuery = '';

    /** Debounce timer for search keyup */
    private searchDebounceTimer: unknown;

    /**
     * @private
     * @definition Whether a media item matches the current search query (case-insensitive).
     * @description Whether a media item matches the current search query (case-insensitive).
     * Used to hide pending blob uploads that don't match the active search term.
     */
    private matchesSearchQuery(item: ThumbnailItem, query: string): boolean {
        const q = (query || '').trim().toLowerCase();
        if (!q) return true;

        const name = (item.name || '').toString().toLowerCase();
        const fileName = ((item as SelectContentMediaItem).metadata?.fileName || '')
            .toString()
            .toLowerCase();

        return name.includes(q) || fileName.includes(q);
    }

    /**
     * @private
     * @definition Whether the current view is in "search mode" (server-side search enabled)
     * @description Whether the current view is in "search mode" (server-side search enabled)
     */
    private isSearchActive(): boolean {
        return Boolean(this.searchQuery && this.searchQuery.trim().length >= 3);
    }

    /** Track if data has been loaded */
    private hasLoadedData = false;

    /** Items per page */
    private readonly itemsPerPage = 72;

    /** Current page number for server-side pagination */
    public currentPage = 1;

    /** Total count from server metadata (for hasMoreItems) */
    public serverTotalCount = 0;

    /** Snapshot of default-view pagination captured before the first search request */
    private preSearchPaginationState: PreSearchPaginationState | null = null;

    /** Monotonic token used to ignore stale search API responses */
    private searchRequestGeneration = 0;

    /** Loading state for "show more" */
    public isLoadingMore = false;

    /**
     * Flag to ignore selection events immediately after loading.
     * The gallery component re-initializes and emits stale/empty selection events
     * when it receives new items. We ignore events during this stabilization period.
     */
    private isStabilizing = false;

    /** Track last clicked item for deselection logic */
    private lastClickedId: string | null = null;
    /** Last Click Time */
    private lastClickTime = 0;

    /** Controls the visibility of the content uploader. */
    public readonly showUploader = signal<boolean>(false);

    /** Content Searchbar Ref */
    private readonly contentSearchbarRef = viewChild<Searchbar>('contentSearchbarRef');

    /**
     * Names already claimed by blobs this step is holding for a deferred upload.
     *
     * @remarks
     * The uploader resolves duplicates through `suggest-name`, which only knows persisted
     * rows — a blob held until submit is invisible to it, so without this a name could be
     * picked twice and land twice in the channel library. `fileName` carries the extension
     * so a manual rename onto a held blob is caught as well, not just a second pick.
     */
    public readonly reservedUploadNames = computed<ReservedUploadName[]>(() =>
        (this.stateService.selectContent().pendingUploadFiles ?? []).map((pending) => {
            const extension = getFileExtension(pending.file.name);
            const name = pending.item.name;
            return {
                name,
                mimeType: pending.file.type,
                fileName: extension ? `${name}.${extension}` : name,
            };
        }),
    );

    /**
     * @public
     * Skeleton tiles the gallery shows while the first page loads: full rows at the column cap.
     */
    public readonly skeletonCount = computed(
        () => this.galleryColumns() * SELECT_CONTENT_SKELETON_ROWS,
    );

    /** Reference to the gallery component */
    public readonly galleryComponent = viewChild(ChannelLibraryGalleryComponent);

    /**
     * Conversion UUIDs for videos still converting — enables gallery polling + failed overlay.
     */
    public readonly pendingConversionUuids = computed(
        () => {
            const pending = new Set<string>();
            for (const item of this.mediaItems()) {
                if (String(item.id ?? '').startsWith('pending-')) continue;
                if (item.type !== 'video') continue;
                if ((item as SelectContentMediaItem).isConverted !== false) continue;
                const uuid =
                    (item as SelectContentMediaItem).metadata?.uuid ||
                    (item as SelectContentMediaItem).uuid;
                if (uuid) pending.add(uuid);
            }
            return pending;
        },
        {
            // Compared by contents. A new Set on every `mediaItems` change — including every
            // selection toggle — re-ran the gallery's overlay pass and Filestack progress poll
            // across the whole grid on each click, freezing selection on large libraries.
            equal: (previous, next) =>
                previous.size === next.size && [...previous].every((uuid) => next.has(uuid)),
        },
    );

    /** WebSocket subscription for video conversion updates */
    private conversionCompleteSub: Subscription | null = null;

    /**
     * Set of contentIds that have completed conversion via WebSocket.
     * Used to override isConverted when API response lags behind WebSocket notification.
     */
    private readonly recentlyConvertedIds = new Set<string>();

    /** Ids whose poster is already being waited for, so the socket and gallery don't both wait */
    private readonly postersBeingAwaited = new Set<string>();

    /** Stops poster waits when the step is destroyed */
    private destroyRef = inject(DestroyRef);

    /** Set of IDs for newly uploaded content to show indicator */
    public newlyUploadedIds = new Set<string>();

    /**
     * @private
     * @definition Returns true when an item is newly uploaded in this session and should be ignored for pagination counters.
     * @description Returns true when an item is newly uploaded in this session and should be ignored for pagination counters.
     * @param item - Thumbnail item candidate
     * @returns boolean
     */
    private isSessionUploadedItem(item: ThumbnailItem): boolean {
        const itemId = String(item.id || '');
        const itemUuid = String(
            (item as SelectContentMediaItem).metadata?.uuid ||
                (item as SelectContentMediaItem).uuid ||
                '',
        );
        const isPending = itemId.startsWith('pending-');
        const metadataMarkedNew = Boolean((item as SelectContentMediaItem).metadata?.isNewUpload);
        const trackedAsNew =
            this.newlyUploadedIds.has(itemId) ||
            (!!itemUuid && this.newlyUploadedIds.has(itemUuid));
        return isPending || metadataMarkedNew || trackedAsNew;
    }

    /**
     * @private
     * @definition Counts visible items that should participate in pagination totals.
     * @description Counts visible items that should participate in pagination totals.
     * @returns number
     */
    private getCountableVisibleItemsCount(): number {
        return this.mediaItems().filter((item) => !this.isSessionUploadedItem(item)).length;
    }

    /**
     * @private
     * @definition Counts cached items that should participate in pagination totals.
     * @description Counts cached items that should participate in pagination totals.
     * @returns number
     */
    private getCountableCachedItemsCount(): number {
        return this.allMediaItems.filter((item) => !this.isSessionUploadedItem(item)).length;
    }

    constructor() {
        // Watch for when the step becomes active
        effect(() => {
            const active = this.isActive();
            if (active && !this.hasLoadedData) {
                this.initializeContent();
                this.setupVideoConversionWebSocket();
            }
        });

        // Pantry Searchbar v0.6.x exposes searchValue (signal), not searchValueChange output
        effect(() => {
            const searchbar = this.contentSearchbarRef();
            if (!searchbar) return;
            const value = searchbar.searchValue();
            untracked(() => {
                this.onSearchValueChange(value);
            });
        });

        // Reconciles local selection when something else — e.g. the "Preview Content" step's
        // remove overlay — drops an id from creation state's `selectedIds` without going through
        // this step's own selection handlers. Only handles shrinkage; this step's own selection
        // changes are what write `selectedIds` in the first place, so the common case is a no-op.
        effect(() => {
            const externalIds = new Set(
                (this.stateService.selectContent().selectedIds ?? []).map(String),
            );

            untracked(() => {
                const current = this.selectedItems();
                const hasRemoved = current.some((item) => !externalIds.has(String(item.id)));
                if (!hasRemoved) return;

                this.selectedItems.set(current.filter((item) => externalIds.has(String(item.id))));
                this.syncSelectionToItems();
                this.restoreGallerySelections();
            });
        });
    }

    /**
     * @public
     * @definition Cleanup subscriptions on destroy
     * @description Cleanup subscriptions on destroy
     * @returns void
     */
    public ngOnDestroy(): void {
        if (this.conversionCompleteSub) {
            this.conversionCompleteSub.unsubscribe();
            this.conversionCompleteSub = null;
        }
    }

    /**
     * @private
     * @definition Sets up WebSocket subscription for real-time video conversion updates
     * @description Sets up WebSocket subscription for real-time video conversion updates
     * @returns void
     */
    private setupVideoConversionWebSocket(): void {
        // Connect to WebSocket (the gallery child component will send the view-page action)
        this.socketService.connect();

        // Subscribe to conversion completion events to refresh the content list
        this.conversionCompleteSub = this.socketService.conversionComplete$.subscribe(
            (status: VideoConversionStatus) => {
                if (!status.success || !status.uuid) return;

                const matchesStatus = (item: ThumbnailItem): boolean => {
                    const itemUuid =
                        (item as SelectContentMediaItem).metadata?.uuid ||
                        (item as SelectContentMediaItem).uuid;
                    return String(item.id) === status.uuid || itemUuid === status.uuid;
                };

                const match = this.mediaItems().find(matchesStatus) as
                    SelectContentMediaItem | undefined;
                const videoUrl = match?.metadata?.posterUrl ?? match?.url;
                if (!videoUrl) {
                    // Not on screen — the next load maps it as converted
                    this.recentlyConvertedIds.add(status.uuid);
                    this.loadContents();
                    return;
                }

                this.showPosterWhenReady(status.uuid, matchesStatus, videoUrl);
            },
        );
    }

    /**
     * @private
     * @description Keeps a finished conversion "Converting" until its poster exists, then shows it.
     * @param convertedId - The content id or uuid that finished
     * @param matchesStatus - Whether a grid item is the converted one
     * @param videoUrl - The video URL
     * @returns void
     */
    private showPosterWhenReady(
        convertedId: string,
        matchesStatus: (item: ThumbnailItem) => boolean,
        videoUrl: string,
    ): void {
        // The socket and the gallery's own poll can both report the same conversion
        if (this.postersBeingAwaited.has(convertedId)) return;
        this.postersBeingAwaited.add(convertedId);

        waitForVideoPosterToBeReady(videoUrl)
            .pipe(takeUntilDestroyed(this.destroyRef))
            .subscribe((posterUrl) => {
                this.postersBeingAwaited.delete(convertedId);
                this.showConvertedItem(convertedId, matchesStatus, posterUrl);
            });
    }

    /**
     * @private
     * @description Swaps a converted tile from "Converting" to its now-existing poster.
     * @param convertedId - The content id or uuid the socket reported
     * @param matchesStatus - Whether a grid item is the converted one
     * @param cacheBustedUrl - The poster to show
     * @returns void
     */
    private showConvertedItem(
        convertedId: string,
        matchesStatus: (item: ThumbnailItem) => boolean,
        cacheBustedUrl: string,
    ): void {
        // Track this ID so subsequent API reloads show it as converted
        this.recentlyConvertedIds.add(convertedId);

        this.ngZone.run(() => {
            const currentItems = this.mediaItems();
            const itemIndex = currentItems.findIndex(matchesStatus);
            if (itemIndex === -1) {
                this.loadContents();
                return;
            }
            const item = currentItems[itemIndex];

            // Update item directly
            const updatedItem = {
                ...item,
                src: cacheBustedUrl,
                metadata: {
                    ...item.metadata,
                    ['thumbnail']: cacheBustedUrl,
                },
            } as ThumbnailItem;
            (updatedItem as SelectContentMediaItem).isConverted = true;
            (updatedItem as SelectContentMediaItem).thumbnail = cacheBustedUrl;
            (updatedItem as SelectContentMediaItem).thumbnailUrl = cacheBustedUrl;
            (updatedItem as SelectContentMediaItem).poster = cacheBustedUrl;

            // Update signal
            const updatedItems = currentItems.map((i, idx) =>
                idx === itemIndex ? updatedItem : i,
            );
            this.mediaItems.set(updatedItems);
            this.allMediaItems = this.allMediaItems.map((i) =>
                String(i.id) === convertedId ? updatedItem : i,
            );

            this.cdr.detectChanges();

            // Directly update DOM after Angular renders
            setTimeout(() => {
                this.updateThumbnailInDOM(convertedId, cacheBustedUrl);
            }, 100);

            // Also refresh from API in background
            this.loadContents();
        });
    }

    /**
     * @private
     * @definition Initialize content - called when step becomes active
     * Initialize content - called when step becomes active
     * Always loads fresh from API - no localStorage persistence
     */
    private initializeContent(): void {
        // Always load fresh content from API
        this.loadContents();
    }

    /**
     * @private
     * @definition Loads contents from the API
     * Loads contents from the API
     * @returns void
     */
    private loadContents(): void {
        this.isLoading.set(true);
        this.initialLoadComplete.set(false);
        this.currentPage = 1;

        this.channelLibraryService
            .getContents({
                page: 1,
                limit: this.itemsPerPage,
                sortBy: 'createdAt',
                sortOrder: this.isSearchActive() ? 'asc' : 'desc',
            })
            .subscribe({
                next: (response: ChannelLibraryContentsResponse) => {
                    this.handleContentsResponse(response);
                    this.hasLoadedData = true;
                },
                error: (error) => {
                    Logger.error('SelectContentComponent', 'Failed to load contents:', error);
                    this.mediaItems.set([]);
                    this.isLoading.set(false);
                    this.initialLoadComplete.set(true);
                    this.hasLoadedData = true;
                },
            });
    }

    /**
     * @private
     * Handles the contents API response
     * @param response - API response
     * @param options - { append: boolean }
     * @returns void
     */
    private handleContentsResponse(
        response: ChannelLibraryContentsResponse,
        options?: { append?: boolean },
    ): void {
        const append = options?.append ?? false;
        // Handle different response structures
        let contents: ChannelApiContent[] = [];
        let meta: ContentListApiMeta | undefined = undefined;

        if (Array.isArray(response)) {
            contents = response;
        } else if (response?.data && Array.isArray(response.data)) {
            contents = response.data;
            meta = response.meta;
        } else if (response?.contents && Array.isArray(response.contents)) {
            contents = response.contents;
            meta = response.meta;
        } else if (response?.items && Array.isArray(response.items)) {
            contents = response.items;
            meta = response.meta;
        }

        // Update serverTotalCount from metadata (for pagination / hasMoreItems)
        const totalCount =
            meta?.pagination?.totalCount ??
            meta?.totalCount ??
            meta?.totalContent ??
            (!Array.isArray(response) ? response?.total : undefined) ??
            meta?.total;

        // Pagination total count handling
        // - Prefer server-provided totalCount when available.
        // - When totalCount is missing, keep serverTotalCount = 0 (unknown) and allow Show More
        //   as long as we keep receiving full pages; once a page is shorter than itemsPerPage,
        //   we "cap" serverTotalCount to the loaded count so Show More stops at the real end.
        if (totalCount !== undefined && totalCount > 0) this.serverTotalCount = totalCount;
        else if (!append) this.serverTotalCount = 0;

        const newItems = this.mapContentsToThumbnails(contents);

        // Restore selection state from saved state
        const savedState = this.stateService.selectContent();
        // Ensure selectedIds are strings
        const selectedIds = (savedState.selectedIds || []).map((id) => String(id));

        // Mark items as selected if they were previously selected
        const itemsWithSelection = newItems.map((item) => {
            const isSelected = selectedIds.includes(String(item.id));
            return {
                ...item,
                selected: isSelected,
                isSelected: isSelected,
            };
        });

        const typedItems = itemsWithSelection as ThumbnailItem[];

        // Update selectedItems from saved state, but ONLY include items that are in selectedIds
        // This prevents stale items from being included
        const currentSelectedItems = savedState.selectedItems || [];
        const selectedIdSet = new Set(selectedIds);

        // 1. Keep old selected items that are still in selectedIds
        let activeSelectedItems = currentSelectedItems.filter((oldItem) =>
            selectedIdSet.has(String(oldItem.id)),
        );

        // 2. Update keys with fresh data from current page if available
        activeSelectedItems = activeSelectedItems.map((oldItem) => {
            const newItem = itemsWithSelection.find((ni) => String(ni.id) === String(oldItem.id));
            return newItem || oldItem;
        });

        // 3. Add any items from current page that are selected but not yet in the list
        // This catches newly selected items (like new uploads)
        itemsWithSelection
            .filter((item) => item.isSelected)
            .forEach((newItem) => {
                if (
                    !activeSelectedItems.some(
                        (existing) => String(existing.id) === String(newItem.id),
                    )
                )
                    activeSelectedItems.push(newItem);
            });

        this.selectedItems.set(activeSelectedItems);

        // Enable stabilization to ignore stale selection events during gallery re-render
        this.isStabilizing = true;

        if (append) {
            // Append mode (pagination)
            if (this.isSearchActive()) {
                // In search mode, append only to the current visible search results (plus matching pending items)
                const currentVisible = this.mediaItems();
                const currentPending = currentVisible.filter((item) =>
                    String(item.id).startsWith('pending-'),
                );
                const currentApi = currentVisible.filter(
                    (item) => !String(item.id).startsWith('pending-'),
                );

                const existingIds = new Set(currentApi.map((i) => String(i.id)));
                const appendedApi = [
                    ...currentApi,
                    ...typedItems.filter((i) => !existingIds.has(String(i.id))),
                ];

                this.mediaItems.set([...currentPending, ...appendedApi]);
                // Keep master cache updated for selection/session titles, but don't use it for search paging counts
                const itemMap = new Map(this.allMediaItems.map((item) => [String(item.id), item]));
                typedItems.forEach((item) => itemMap.set(String(item.id), item));
                this.allMediaItems = Array.from(itemMap.values());

                // If API doesn't provide totalCount, cap at loaded count once we hit the last page.
                if (contents.length < this.itemsPerPage && this.serverTotalCount === 0)
                    this.serverTotalCount = this.getCountableVisibleItemsCount();
            } else {
                // Default mode: merge into current list/cache
                const updatedItems = [...this.allMediaItems, ...typedItems];
                this.mediaItems.set(updatedItems);
                this.allMediaItems = updatedItems;

                // If API doesn't provide totalCount, cap at loaded count once we hit the last page.
                if (contents.length < this.itemsPerPage && this.serverTotalCount === 0)
                    this.serverTotalCount = this.getCountableVisibleItemsCount();
            }
        } else {
            // Search or Refresh mode:
            // 1. Preserve blob uploads (pending-* items) that aren't in API yet
            const pendingItemsAll = this.allMediaItems.filter((item) =>
                String(item.id).startsWith('pending-'),
            );
            const shouldFilterPending = Boolean(
                this.searchQuery && this.searchQuery.trim().length >= 3,
            );
            const pendingItemsForDisplay = shouldFilterPending
                ? pendingItemsAll.filter((item) => this.matchesSearchQuery(item, this.searchQuery))
                : pendingItemsAll;

            // 2. Merge API results with pending items for display
            // Pending items go first (they're the newest uploads)
            const displayItems = [...pendingItemsForDisplay, ...typedItems];
            this.mediaItems.set(displayItems);

            // 3. Merge into master cache: keep pending items + update/add API items
            const itemMap = new Map(this.allMediaItems.map((item) => [String(item.id), item]));
            typedItems.forEach((item) => itemMap.set(String(item.id), item));
            // Ensure pending items are preserved
            pendingItemsAll.forEach((item) => itemMap.set(String(item.id), item));
            this.allMediaItems = Array.from(itemMap.values());
        }

        this.isLoading.set(false);
        this.initialLoadComplete.set(true);
        this.finalizeGalleryUiAfterItemChange();

        // Cache the loaded items for future navigation
        this.stateService.updateSelectContent({
            cachedMediaItems: this.allMediaItems,
        });
    }

    /**
     * @private
     * @definition Syncs selection and gallery state after items change, with a stabilization window.
     * @description Syncs selection and gallery state after items change, with a stabilization window.
     * @returns void
     */
    private finalizeGalleryUiAfterItemChange(): void {
        this.isStabilizing = true;
        this.syncSelectionToItems();

        setTimeout(() => {
            this.syncSelectionToItems();
            this.restoreGallerySelections();
        }, 50);

        setTimeout(() => {
            this.syncSelectionToItems();
            this.restoreGallerySelections();
        }, 200);

        this.cdr.markForCheck();

        setTimeout(() => {
            this.isStabilizing = false;
        }, 200);
    }

    /**
     * @private
     * @definition Returns true when an item is a deferred blob upload not yet synced to the API.
     * @description Returns true when an item is a deferred blob upload not yet synced to the API.
     * @param item - Thumbnail item candidate
     * @returns boolean
     */
    private isPendingBlobItem(item: ThumbnailItem): boolean {
        return String(item.id).startsWith('pending-');
    }

    /**
     * @private
     * @description Merges pending uploads created during search, plus any already-persisted item
     * the user selected from search-only results, into a restored pagination snapshot.
     * @remarks
     * A search can surface API content that was never part of the pre-search snapshot's loaded
     * pages. If the user selects one of those search-only results and then clears the search, a
     * naive restore drops that item from `allMediaItems` entirely while leaving its id in
     * `selectedIds` - the selection survives, but {@link buildContentsSubmission} (in
     * `create-channel.service.ts`) can no longer resolve it from `cachedMediaItems` and silently
     * excludes it from the submission payload. If it was the only thing selected, the payload ends
     * up with zero contents and the channel is never actually created - with no error surfaced to
     * the user beyond a console log. Carrying the item forward here keeps the cache and the
     * selection in sync.
     * @param savedPaginationState - Snapshot captured before search mode began
     * @returns Restored master cache and visible media lists
     */
    private mergePendingUploadsIntoPaginationSnapshot(
        savedPaginationState: PreSearchPaginationState,
    ): {
        allMediaItems: ThumbnailItem[];
        mediaItems: ThumbnailItem[];
    } {
        const pendingUploadsDuringSearch = this.allMediaItems.filter((item) =>
            this.isPendingBlobItem(item),
        );
        const savedPendingUploadIds = new Set(
            savedPaginationState.allMediaItems
                .filter((item) => this.isPendingBlobItem(item))
                .map((item) => String(item.id)),
        );
        const newPendingUploads = pendingUploadsDuringSearch.filter(
            (item) => !savedPendingUploadIds.has(String(item.id)),
        );

        const selectedIds = new Set(
            (this.stateService.selectContent().selectedIds ?? []).map(String),
        );
        const savedIds = new Set(savedPaginationState.allMediaItems.map((item) => String(item.id)));
        const selectedSearchOnlyItems = this.allMediaItems.filter(
            (item) =>
                selectedIds.has(String(item.id)) &&
                !savedIds.has(String(item.id)) &&
                !this.isPendingBlobItem(item),
        );

        return {
            allMediaItems: [
                ...newPendingUploads,
                ...selectedSearchOnlyItems,
                ...savedPaginationState.allMediaItems,
            ],
            mediaItems: [
                ...newPendingUploads,
                ...selectedSearchOnlyItems,
                ...savedPaginationState.mediaItems,
            ],
        };
    }

    /**
     * @private
     * @definition Maps channel-library records to pantry thumbnail items.
     * @description Maps channel-library records to pantry thumbnail items.
     * @param contents - Array of channel-library content records
     * @returns ThumbnailItem[]
     */
    private mapContentsToThumbnails(contents: ChannelApiContent[]): ThumbnailItem[] {
        return contents.map((content, index) => {
            const isVideo = getContentType(content.fileType ?? '') === 'video';
            // API may return contentId or id; fallback to index only if both missing
            const rawId = content.contentId ?? (content as ContentItemWithExtras).id;
            const contentId =
                rawId != null && String(rawId).trim() !== ''
                    ? String(rawId).trim()
                    : `content-${index}`;

            // Extract UUID from content or metadata (needed for conversion tracking)
            let uuid = (content as ContentItemWithExtras).uuid;
            if (!uuid && content.metadata) {
                const meta =
                    typeof content.metadata === 'string'
                        ? JSON.parse(content.metadata)
                        : content.metadata;
                uuid = meta?.uuid;
            }

            // Check if this content was recently marked as converted via WebSocket
            // WebSocket sends ContentId, so check both contentId and uuid
            const hasContentId = this.recentlyConvertedIds.has(contentId);
            const hasUuid = uuid && this.recentlyConvertedIds.has(uuid);
            const wasRecentlyConverted = hasContentId || hasUuid;

            // Check if this item is newly uploaded
            const isNewUpload =
                this.newlyUploadedIds.has(contentId) ||
                (uuid ? this.newlyUploadedIds.has(uuid) : false);

            // Same conversion rule as every other content page (images are never converting)
            const effectiveIsConverted = wasRecentlyConverted || !isVideoStillConverting(content);

            // No poster while converting — it doesn't exist yet, and a 404 makes the pantry
            // hide the image for good
            let thumbnailUrl = effectiveIsConverted
                ? this.getValidThumbnailUrl(content, isVideo)
                : '';

            // Add cache-busting for recently converted videos to force thumbnail reload
            if (wasRecentlyConverted && thumbnailUrl) {
                const cacheBuster = `_cb=${Date.now()}`;
                thumbnailUrl = thumbnailUrl.includes('?')
                    ? `${thumbnailUrl}&${cacheBuster}`
                    : `${thumbnailUrl}?${cacheBuster}`;
            }

            const rawDuration = parseInt(
                String((content as ContentItemWithExtras).duration ?? '0'),
                10,
            );
            // Detect if duration is in milliseconds (heuristic: if it's > 10000, it's likely ms)
            const seconds = rawDuration > 10000 ? Math.floor(rawDuration / 1000) : rawDuration;

            // Format file size for both videos and images
            const formattedFileSize = content.fileSize
                ? this.formatFileSize(Number(content.fileSize))
                : undefined;

            const item: SelectContentMediaItem = {
                id: contentId, // Already a string
                name: content.title || content.fileName,
                type: isVideo ? 'video' : 'image',
                // For videos: src is thumbnail for initial display
                // For images: src is the image URL
                src: isVideo
                    ? thumbnailUrl
                    : thumbnailUrl || content.thumbnail || content.url || '',
                size: formattedFileSize, // Include fileSize for both videos and images
                fileSize: content.fileSize ? Number(content.fileSize) : undefined, // Keep raw fileSize
                duration: content.duration !== undefined ? String(content.duration) : undefined,
                modified: new Date(
                    (content as ContentItemWithExtras).updatedAt || content.createdAt,
                ),
                isConverted: effectiveIsConverted,
                isConvertingFailed: content.isConvertingFailed === true,
                uploadedBy: content.createdByName,
                uploadedAt: content.createdAt,
            };

            // url: for videos this is the actual video URL for hover autoplay
            // thumbnail: the static preview image
            if (isVideo) {
                item.url = content.url || ''; // Video URL for autoplay
                item.thumbnail = thumbnailUrl;
                item.imageUrl = thumbnailUrl;
                item.thumbnailUrl = thumbnailUrl;
                item.poster = thumbnailUrl; // For video poster

                const handleId = this.extractHandleId(content);
                if (uuid && handleId) {
                    this.filestackUploadService.registerConversionHandle(uuid, handleId);
                }

                item.metadata = {
                    thumbnail: thumbnailUrl, // Use cache-busted URL
                    posterUrl: this.getValidThumbnailUrl(content, isVideo) || undefined,
                    videoUrl: content.url || '',
                    uuid: uuid,
                    handleId: handleId ?? undefined,
                    duration: seconds > 0 ? String(seconds) : undefined,
                    fileSize: content.fileSize ? Number(content.fileSize) : undefined, // Add fileSize to metadata
                    isNewUpload: isNewUpload,
                    fileName: content.fileName || content.title,
                };
            } else {
                item.url = thumbnailUrl || content.url || ''; // Image URL
                // The tile only needs a small preview; `url` keeps the full-size original
                const tileThumbnailUrl = this.filestackUploadService.resizeThumbnailUrl(item.url);
                item.thumbnail = tileThumbnailUrl;
                item.metadata = {
                    thumbnail: tileThumbnailUrl,
                    uuid: uuid,
                    duration: seconds > 0 ? String(seconds) : undefined,
                    fileSize: content.fileSize ? Number(content.fileSize) : undefined, // Add fileSize to metadata
                    isNewUpload: isNewUpload,
                    fileName: content.fileName || content.title,
                };
            }

            return item;
        });
    }

    /**
     * @private
     * @definition Formats file size from bytes to human readable string
     * Formats file size from bytes to human readable string
     * @param bytes - File size in bytes
     * @returns string - Formatted file size (e.g., "1.5 MB")
     */
    private formatFileSize(bytes: number): string {
        if (bytes === 0) return '0 Bytes';
        const k = 1024;
        const sizes = ['Bytes', 'KB', 'MB', 'GB'];
        const i = Math.floor(Math.log(bytes) / Math.log(k));
        return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
    }

    /**
     * @public
     * @definition Refreshes a specific item's thumbnail by creating a new object reference
     * @description Refreshes a specific item's thumbnail by creating a new object reference
     * This forces the gallery to re-render that specific thumbnail
     * @param itemId - The contentId of the item to refresh
     */
    public refreshItemThumbnail(itemId: string): void {
        const currentItems = this.mediaItems();
        const index = currentItems.findIndex((item) => String(item.id) === itemId);

        if (index === -1) return;

        const item = currentItems[index];
        const currentThumbnail =
            item.metadata?.['thumbnail'] ||
            (item as SelectContentMediaItem).thumbnail ||
            (item as SelectContentMediaItem).src ||
            '';

        // Add timestamp cache-buster to force browser to reload the image
        const timestamp = Date.now();
        const cacheBustedUrl = currentThumbnail
            ? `${currentThumbnail.split('?')[0]}?t=${timestamp}`
            : '';
        // Create a NEW object reference with updated thumbnail URL
        const updatedItem = {
            ...item,
            src: cacheBustedUrl,
            metadata: {
                ...item.metadata,
                ['thumbnail']: cacheBustedUrl,
            },
        } as ThumbnailItem;
        (updatedItem as SelectContentMediaItem).isConverted = true;
        (updatedItem as SelectContentMediaItem).thumbnail = cacheBustedUrl;
        (updatedItem as SelectContentMediaItem).thumbnailUrl = cacheBustedUrl;
        (updatedItem as SelectContentMediaItem).poster = cacheBustedUrl;

        // Create a NEW array reference with the updated item
        const updatedItems = currentItems.map((i, idx) => (idx === index ? updatedItem : i));

        // Update the signal with new array
        this.mediaItems.set(updatedItems);

        // Also update allMediaItems cache
        this.allMediaItems = this.allMediaItems.map((i) =>
            String(i.id) === itemId ? updatedItem : i,
        );
        this.cdr.detectChanges();
    }

    /**
     * @private
     * @definition Directly updates DOM to remove overlay and set thumbnail
     * @description Directly updates DOM to remove overlay and set thumbnail
     * Simple, direct approach - no complex logic
     * @returns void
     */
    private updateThumbnailInDOM(itemId: string, posterUrl: string): void {
        if (!isPlatformBrowser(this.platformId)) return;

        // Strip the cache-bust query before routing through the BFF: its own cache key
        // is the plain poster URL, and the query would defeat that lookup.
        const thumbnailUrl = posterUrl ? toMediaThumbnailUrl(posterUrl.split('?')[0]) : '';

        // Find all thumbnail items
        const thumbnailItems = document.querySelectorAll(
            '.thumbnail-item, .thumbnail-item__container',
        );
        const currentItems = this.mediaItems();

        thumbnailItems.forEach((el, index) => {
            const htmlEl = el as HTMLElement;
            const item = currentItems[index];

            if (!item) return;

            // Check if this is the item we're looking for
            const itemIdStr = String(item.id);
            const itemUuid =
                (item as SelectContentMediaItem).metadata?.uuid ||
                (item as SelectContentMediaItem).uuid;
            if (itemIdStr !== itemId && itemUuid !== itemId) return;

            // Remove converting overlay class
            htmlEl.classList.remove('conversion-pending');

            // Find and remove/hide the overlay div
            const overlay = htmlEl.querySelector<HTMLElement>(
                '.thumbnail-item_overlay, .thumbnail-item__overlay',
            );
            if (overlay) overlay.style.display = 'none';

            // Update img src and make sure it's visible
            const img = htmlEl.querySelector<HTMLImageElement>('img');
            if (img && thumbnailUrl) {
                // Remove display: none if present (but keep other styles)
                if (img.style.display === 'none') img.style.display = '';
                // Set src
                img.src = thumbnailUrl;
            }

            // Update video poster
            const video = htmlEl.querySelector<HTMLVideoElement>('video');
            if (video && thumbnailUrl) video.poster = thumbnailUrl;
        });
    }

    /**
     * @public
     * @definition Forces the gallery to re-render by modifying item IDs temporarily
     * @description Forces the gallery to re-render by modifying item IDs temporarily
     * This is necessary because the third-party gallery component uses track-by-id
     * and won't re-render items even when their properties change
     * @returns void
     */
    public forceGalleryRerender(): void {
        const currentItems = this.mediaItems();

        // Find items with cache-busted URLs that need re-rendering
        const cacheBustedItemIds: string[] = [];
        currentItems.forEach((item) => {
            const thumb =
                item.metadata?.['thumbnail'] || (item as SelectContentMediaItem).thumbnail || '';
            if (thumb.includes('_cb=')) cacheBustedItemIds.push(String(item.id));
        });

        if (cacheBustedItemIds.length === 0) return;

        // Step 1: Temporarily modify the IDs of cache-busted items
        const tempSuffix = '_temp_' + Date.now();
        const tempItems = currentItems.map((item) => {
            if (cacheBustedItemIds.includes(String(item.id)))
                return { ...item, id: item.id + tempSuffix };
            return item;
        });
        this.mediaItems.set(tempItems);
        this.cdr.detectChanges();

        // Step 2: Restore original IDs
        setTimeout(() => {
            const restoredItems = this.mediaItems().map((item) => {
                if (String(item.id).includes(tempSuffix)) {
                    const originalId = String(item.id).replace(tempSuffix, '');
                    return { ...item, id: originalId };
                }
                return item;
            });
            this.mediaItems.set(restoredItems);
            this.cdr.detectChanges();
        }, 50);
    }

    /**
     * @public
     * @description Flag to control gallery visibility for force re-render
     *
     */
    public showGallery = true;

    /**
     * @public
     * @description Shows a tile's poster once the gallery's Filestack poll reports it converted,
     * even when the API still says unconverted.
     * @param event - The converted gallery item
     */
    public onGalleryConversionComplete(event: Partial<UIChannelLibraryItem>): void {
        if (event?.uuid === '_cache_busted_items_') {
            this.destroyAndRecreateGallery();
            return;
        }

        const convertedId = event?.id;
        const posterSource = event?.posterUrl ?? event?.url;
        if (!convertedId || !posterSource) return;

        this.showPosterWhenReady(
            convertedId,
            (item) => String(item.id) === convertedId,
            posterSource,
        );
    }

    /**
     * @public
     * @definition Handles Filestack conversion failures bubbled from the gallery component.
     * @description Handles Filestack conversion failures bubbled from the gallery component.
     */
    public onGalleryConversionFailed(_event: { uuid: string; errorMessage: string | null }): void {
        this.galleryComponent()?.refreshConversionOverlays();
        this.cdr.markForCheck();
    }

    /**
     * @private
     * @definition Destroys and recreates the gallery
     * @description Destroys and recreates the gallery
     * @returns void
     */
    private destroyAndRecreateGallery(): void {
        // Store items
        const items = this.mediaItems();

        // Destroy gallery
        this.showGallery = false;
        this.cdr.detectChanges();

        // Recreate after a tick
        setTimeout(() => {
            this.showGallery = true;
            this.mediaItems.set(items);
            this.cdr.detectChanges();
        }, 50);
    }

    /**
     * @private
     * @description Gets the valid thumbnail URL for the content
     * @param content - Content item
     * @param isVideo - Whether the content is a video
     * @returns string - The valid thumbnail URL
     */
    private getValidThumbnailUrl(
        content: ContentItemWithExtras & { thumbnail?: string; url?: string },
        isVideo: boolean,
    ): string {
        let resolved = '';

        if (content.thumbnail && content.thumbnail.trim() !== '') {
            resolved = content.thumbnail;
        } else if (isVideo) {
            const handleId = this.extractHandleId(content);
            if (handleId) resolved = `https://cdn.filestackcontent.com/${handleId}`;
        } else if (content.url && content.url.trim() !== '') {
            resolved = content.url;
        } else {
            const handleId = this.extractHandleId(content);
            if (handleId) resolved = `https://cdn.filestackcontent.com/${handleId}`;
        }

        return resolved || content.url || '';
    }

    /**
     * @private
     * @definition Extracts the handle ID from the content metadata
     * @description Extracts the handle ID from the content metadata
     * @param content - Content item
     * @returns string | null
     */
    private extractHandleId(content: { metadata?: unknown; url?: string }): string | null {
        try {
            let metadata = content.metadata;
            if (typeof metadata === 'string') metadata = JSON.parse(metadata);
            const parsed = metadata as { upload?: { handleId?: string } } | null | undefined;
            if (parsed?.upload?.handleId) return parsed.upload.handleId;

            const urlHandle = this.filestackUploadService.extractHandleFromAssetUrl(
                content.url || '',
            );
            if (urlHandle) return urlHandle;

            return null;
        } catch {
            return null;
        }
    }

    /**
     * @public
     * @description Projects the internally-held pantry items onto the shape the shared
     * channel-library gallery renders. Conversion fields are carried across so the gallery's
     * own progress polling and "Converting..." overlay keep working for pending uploads.
     * @returns Gallery-shaped items in display order
     */
    /**
     * Gallery-shaped view of {@link mediaItems}.
     *
     * @remarks
     * Compared field by field rather than by reference. Every selection toggle rewrites
     * `mediaItems` through {@link syncSelectionToItems}, but nothing mapped here depends on
     * `selected` — the gallery tracks selection in its own state. Without this, each click handed
     * the gallery a new array, which re-mapped every item, re-bound every tile, and re-ran the
     * gallery's conversion-overlay pass over the whole grid: the lag on this step.
     */
    public readonly galleryItems = computed<UIChannelLibraryItem[]>(
        () =>
            this.mediaItems().map((item) => {
                const media = item as SelectContentMediaItem;
                const isVideo = String(media.type ?? '')
                    .toLowerCase()
                    .startsWith('video');
                const duration = Number(media.duration ?? media.metadata?.duration ?? 0);

                return {
                    id: String(media.id),
                    title: String(media.name ?? ''),
                    thumbnailUrl: media.thumbnail ?? media.thumbnailUrl ?? media.src ?? '',
                    mediaType: isVideo ? 'video' : 'image',
                    duration: Number.isFinite(duration) && duration > 0 ? duration : undefined,
                    isConverted: media.isConverted,
                    isConvertingFailed: media.isConvertingFailed,
                    uuid: media.metadata?.uuid,
                    handleId: media.metadata?.['handleId'] as string | undefined,
                    url: media.url,
                    posterUrl: media.metadata?.posterUrl,
                };
            }),
        {
            equal: (previous, next) =>
                previous.length === next.length &&
                previous.every((item, index) => {
                    const other = next[index];
                    return (
                        item.id === other.id &&
                        item.title === other.title &&
                        item.thumbnailUrl === other.thumbnailUrl &&
                        item.mediaType === other.mediaType &&
                        item.duration === other.duration &&
                        item.isConverted === other.isConverted &&
                        item.isConvertingFailed === other.isConvertingFailed &&
                        item.uuid === other.uuid &&
                        item.handleId === other.handleId &&
                        item.url === other.url &&
                        item.posterUrl === other.posterUrl
                    );
                }),
        },
    );

    /**
     * @private
     * @description Resolves gallery-shaped selection entries back to the cached pantry items.
     * Falls back to a minimal item when an id isn't cached, so a selection is never dropped.
     * @param selection - Items the gallery reports as selected
     * @returns The matching cached items, in the gallery's order
     */
    private resolveGallerySelection(selection: UIChannelLibraryItem[]): ThumbnailItem[] {
        const byId = new Map<string, ThumbnailItem>();
        for (const item of [...this.allMediaItems, ...this.mediaItems()]) {
            byId.set(String(item.id), item);
        }

        return selection.map((item) => {
            const cached = byId.get(String(item.id));
            if (cached) return cached;

            const fallback: SelectContentMediaItem = {
                id: item.id,
                name: item.title,
                type: item.mediaType,
                src: item.thumbnailUrl,
                thumbnail: item.thumbnailUrl,
                url: item.url,
                isConverted: item.isConverted,
                isConvertingFailed: item.isConvertingFailed,
            };
            return fallback;
        });
    }

    /**
     * @public
     * Handles item click event
     * @param item - The clicked gallery item
     */
    public onItemClick(item: UIChannelLibraryItem): void {
        this.lastClickedId = String(item.id);
        this.lastClickTime = Date.now();
    }

    /**
     * @public
     * @definition Handles selection change event
     * Handles selection change event
     * @param selection - Items the gallery currently reports as selected
     */
    public onSelectionChange(selection: UIChannelLibraryItem[]): void {
        // Ignore selection changes while loading or stabilizing
        if (this.isLoading() || this.isStabilizing) return;

        // The gallery emits its own trimmed item shape; resolve back to the cached media items so
        // the rest of this flow keeps the url/src/metadata the preview step needs.
        const selectedItems = this.resolveGallerySelection(selection);

        // 1. Filter out converting VIDEO items only (isConverted === false). Images don't need
        // conversion and should always be selectable—API may return isConverted: false for images.
        const validSelectedItems = selectedItems.filter((item) => {
            const typeStr = ((item as SelectContentMediaItem).type || '').toLowerCase();
            const isVideo = typeStr === 'video' || typeStr.startsWith('video/');
            const isConverted = (item as SelectContentMediaItem).isConverted;

            if (isVideo && isConverted === false) return false;
            return true;
        });

        // 2. Get current selection state from the gallery event (only non-converting items)
        const eventSelectedIds = new Set(validSelectedItems.map((item) => String(item.id)));

        // 3. Identify which items are currently VISIBLE in the gallery (the ones the user can actually interact with)
        const visibleIds = new Set(this.mediaItems().map((item) => String(item.id)));

        // 3. Get currently saved selection state (before this update)
        const oldSelectedItems = this.selectedItems();
        const oldSelectedIds = oldSelectedItems.map((item) => String(item.id));

        // 4. Calculate the new ordered selection:
        //    - Keep items that are NOT visible in the gallery (preserve their selection state because the user couldn't have unmarked them)
        //    - Use the gallery event's truth for items that ARE visible
        let updatedOrderedIds = oldSelectedIds.filter((id) => {
            const isVisible = visibleIds.has(id);

            // Keep selection for items not currently visible (e.g., filtered out by search)
            if (!isVisible) return true;

            // For visible items, we trust the gallery's current selection state (the event)
            return eventSelectedIds.has(id);
        });

        // 5. Add any newly selected items that weren't in our list yet (maintain order)
        const currentSelectedIdSet = new Set(updatedOrderedIds);
        const freshlySelectedIds = Array.from(eventSelectedIds).filter(
            (id) => !currentSelectedIdSet.has(id),
        );
        updatedOrderedIds = [...updatedOrderedIds, ...freshlySelectedIds];

        // Check if selection actually changed to avoid infinite loops
        const hasChanges =
            updatedOrderedIds.length !== oldSelectedIds.length ||
            updatedOrderedIds.some((id, index) => id !== oldSelectedIds[index]);

        if (!hasChanges) return;

        // 6. Map IDs back to full item objects - PREFER allItemsMap for API content
        // so we always have url/src/thumbnail (gallery event items may lack these for existing content)
        const eventItemMap = new Map(validSelectedItems.map((item) => [String(item.id), item]));
        const currentSelectedMap = new Map(oldSelectedItems.map((item) => [String(item.id), item]));
        const allItemsMap = new Map(this.allMediaItems.map((item) => [String(item.id), item]));

        const updatedOrderedItems = updatedOrderedIds
            .map((id) => {
                const fromEvent = eventItemMap.get(id);
                const fromCache = allItemsMap.get(id);
                const fromCurrent = currentSelectedMap.get(id);

                let chosen: ThumbnailItem | undefined;

                // Prefer cache (allMediaItems) when it has url/src - ensures API images display in preview
                const cachedHasUrl =
                    fromCache &&
                    ((fromCache as SelectContentMediaItem).url ||
                        (fromCache as SelectContentMediaItem).src);
                if (fromCache && cachedHasUrl) chosen = fromCache;
                else if (fromEvent) chosen = fromEvent;
                else if (fromCurrent) chosen = fromCurrent;
                else chosen = fromCache ?? undefined;

                // Debug: log each item's URL data and source (determine why existing images don't show in preview)
                return chosen;
            })
            .filter((item): item is ThumbnailItem => !!item);

        // 7. Update all signals and state service
        this.selectedItems.set(updatedOrderedItems);

        // Update 'selected' property on all items to keep UI sync
        this.syncSelectionToItems();

        // Persist to service
        this.stateService.updateSelectContent({
            selectedItems: updatedOrderedItems,
            selectedIds: updatedOrderedIds,
            cachedMediaItems: this.allMediaItems,
        });

        if (updatedOrderedItems.length > 0) this.showError.set(false);
    }

    /**
     * @public
     * @definition Handles search button click
     * Handles search button click
     * @returns void
     */
    public onSearchButtonClick(): void {
        this.searchQuery = (this.searchQuery || '').trim();
        this.performSearch();
    }

    /**
     * @public
     * @definition Handle search value change - reset results when cleared
     * Handle search value change - reset results when cleared
     * @param value - The new search value
     */
    public onSearchValueChange(value: string): void {
        this.searchQuery = value;
        // Reset tracking state
        this.lastClickedId = null;

        if (value.trim().length >= 3) this.savePreSearchPaginationState();

        // Auto-reset when search is cleared
        if (!value || value.trim() === '') {
            if (this.searchDebounceTimer) clearTimeout(this.searchDebounceTimer as number);
            this.performSearch();
        }
    }

    /**
     * @public
     * @definition Debounced search trigger on keyup (search after user stops typing)
     * @description Debounced search trigger on keyup (search after user stops typing)
     * @param event - KeyboardEvent
     * @returns void
     */
    public onSearchKeyup(event: KeyboardEvent): void {
        // Search immediately on Enter
        if (event.key === 'Enter') {
            if (this.searchDebounceTimer) clearTimeout(this.searchDebounceTimer as number);
            this.searchQuery = (this.searchQuery || '').trim();
            this.performSearch();
            return;
        }

        if (this.searchDebounceTimer) clearTimeout(this.searchDebounceTimer as number);

        this.searchDebounceTimer = setTimeout(() => {
            this.searchQuery = (this.searchQuery || '').trim();
            this.performSearch();
        }, 500);
    }

    /**
     * @private
     * @definition Saves the current default-view pagination before the first search request.
     * @description Saves the current default-view pagination before the first search request.
     * @returns void
     */
    private savePreSearchPaginationState(): void {
        if (this.preSearchPaginationState) return;

        this.preSearchPaginationState = {
            mediaItems: [...this.mediaItems()],
            allMediaItems: [...this.allMediaItems],
            serverTotalCount: this.serverTotalCount,
            currentPage: this.currentPage,
        };
    }

    /**
     * @private
     * @definition Restores the default-view list and pagination after search is cleared.
     * @description Restores the default-view list and pagination after search is cleared.
     * @returns void
     */
    private restorePreSearchPaginationState(): void {
        const savedPaginationState = this.preSearchPaginationState;
        if (!savedPaginationState) return;

        this.preSearchPaginationState = null;

        const restoredLists = this.mergePendingUploadsIntoPaginationSnapshot(savedPaginationState);

        this.allMediaItems = restoredLists.allMediaItems;
        this.mediaItems.set(restoredLists.mediaItems);
        this.serverTotalCount = savedPaginationState.serverTotalCount;
        this.currentPage = savedPaginationState.currentPage;

        this.isLoading.set(false);
        this.initialLoadComplete.set(true);
        this.finalizeGalleryUiAfterItemChange();

        this.stateService.updateSelectContent({
            cachedMediaItems: this.allMediaItems,
        });
    }

    /**
     * @private
     * @definition Perform search on media items
     * Perform search on media items
     * @returns void
     */
    private performSearch(): void {
        // Reset tracking state on search
        this.lastClickedId = null;

        const trimmedQuery = (this.searchQuery || '').trim();
        this.searchQuery = trimmedQuery;

        if (trimmedQuery.length < 3) {
            // Reset to all items if search is cleared
            if (!trimmedQuery) {
                this.searchRequestGeneration += 1;
                this.restorePreSearchPaginationState();
            }
            return;
        }

        this.savePreSearchPaginationState();

        const requestGeneration = ++this.searchRequestGeneration;

        // Set loading state first to show skeleton immediately
        this.isLoading.set(true);
        this.initialLoadComplete.set(false);
        this.currentPage = 1;
        this.mediaItems.set([]);

        // Force immediate change detection to show loading skeleton before API call
        this.cdr.detectChanges();

        this.channelLibraryService
            .getContents({
                page: 1,
                limit: this.itemsPerPage,
                sortBy: 'createdAt',
                sortOrder: 'asc', // Always ascending while searching
                filters: {
                    title: { _ilike: trimmedQuery },
                },
            })
            .subscribe({
                next: (response: ChannelLibraryContentsResponse) => {
                    if (requestGeneration !== this.searchRequestGeneration) return;
                    if (!this.isSearchActive()) return;
                    this.handleContentsResponse(response, { append: false });
                },
                error: () => {
                    if (requestGeneration !== this.searchRequestGeneration) return;
                    this.ngZone.run(() => {
                        this.isLoading.set(false);
                        this.initialLoadComplete.set(true);
                        this.cdr.detectChanges();
                    });
                },
            });
    }

    /**
     * @private
     * Captures first frame of video as image data URL for thumbnail display
     * @param videoUrl - The URL of the video to capture the thumbnail from
     * @returns Promise<string> - The thumbnail URL
     * @returns string - The thumbnail URL
     */
    /**
     * @private
     * @definition Reads duration in seconds from a video URL (blob or remote) for preview / channel payload.
     * Reads duration in seconds from a video URL (blob or remote) for preview / channel payload.
     */
    private getVideoDurationSecondsFromUrl(videoUrl: string): Promise<number> {
        return new Promise((resolve) => {
            if (!isPlatformBrowser(this.platformId)) {
                resolve(0);
                return;
            }
            const video = document.createElement('video');
            video.preload = 'metadata';
            video.muted = true;
            video.playsInline = true;
            const done = (secs: number): void => {
                video.removeAttribute('src');
                video.load();
                resolve(secs);
            };
            video.onloadedmetadata = () => {
                const d = video.duration;
                if (typeof d === 'number' && Number.isFinite(d) && d > 0) done(Math.round(d));
                else done(0);
            };
            video.onerror = () => {
                done(0);
            };
            video.src = videoUrl;
        });
    }

    /**
     * @private
     * @definition Capture Video Thumbnail
     */
    private captureVideoThumbnail(videoUrl: string): Promise<string> {
        return new Promise((resolve) => {
            const video = document.createElement('video');
            video.muted = true;
            video.playsInline = true;
            video.preload = 'metadata';

            video.onloadeddata = () => {
                try {
                    video.currentTime = 0.1;
                } catch {
                    resolve(videoUrl);
                }
            };

            video.onseeked = () => {
                try {
                    const canvas = document.createElement('canvas');
                    canvas.width = video.videoWidth;
                    canvas.height = video.videoHeight;
                    const ctx = canvas.getContext('2d');
                    if (ctx) {
                        ctx.drawImage(video, 0, 0);
                        resolve(canvas.toDataURL('image/jpeg', 0.85));
                    } else {
                        resolve(videoUrl);
                    }
                } catch {
                    resolve(videoUrl);
                }
            };

            video.onerror = () => {
                resolve(videoUrl);
            };
            video.src = videoUrl;
        });
    }

    /**
     * Holds the files chosen in the uploader as pending blobs, so they render in the gallery
     * immediately. The physical upload is deferred to the wizard's final submit.
     *
     * @remarks
     * Mints its own blob URLs rather than reusing the uploader's `previewUrl`, so this step
     * owns their lifecycle — they are revoked only on success or reset. State lives in
     * `ChannelCreationStateService`. Type comes from the file's mime so the Step 3 carousel
     * renders video vs image correctly.
     *
     * @param files - The confirmed files, each carrying its local blob.
     */
    public async onFilesDeferred(files: UploadFile[]): Promise<void> {
        if (!files?.length) return;

        this.uploadValidationError.set('');
        const newThumbnailItems: ThumbnailItem[] = [];
        const pendingUploadFiles: PendingUploadFile[] = [];
        const invalidFileNames: string[] = [];

        for (let i = 0; i < files.length; i++) {
            const p = { file: files[i].file, name: files[i].currentName };
            const effectiveName = (p.name || getBaseFilename(p.file.name)).trim();
            const nameValidation = validateFilename(effectiveName);
            if (!nameValidation.valid) {
                invalidFileNames.push(p.file.name);
                continue;
            }
            const tempId = `pending-${Date.now()}-${i}`;
            const fileName = p.name || p.file.name;
            // Set type explicitly from file mime so carousel in Step 3 renders video vs image correctly
            const isVideo = p.file.type.startsWith('video/');
            const rawUrl = URL.createObjectURL(p.file);

            let duration = isVideo ? 0 : 20;
            if (isVideo && (!duration || duration <= 0))
                duration = await this.getVideoDurationSecondsFromUrl(rawUrl);

            const displayName = p.name;

            let thumbnailUrl: string = rawUrl;
            if (isVideo) {
                try {
                    thumbnailUrl = await this.captureVideoThumbnail(rawUrl);
                } catch {
                    thumbnailUrl = rawUrl;
                }
            }

            const item: SelectContentMediaItem = {
                id: tempId,
                name: displayName,
                uploadedAt: new Date().toISOString(),
                type: isVideo ? 'video' : 'image',
                src: thumbnailUrl,
                url: rawUrl,
                thumbnail: thumbnailUrl,
                // Raw/formatted byte size of the local file, mirroring what
                // mapContentsToThumbnails() stores for already-persisted content. Without this,
                // the channel-preview card's "Channel Size" reads undefined for a brand-new
                // upload and falls back to "0 Bytes" even though the real size is known locally.
                size: this.formatFileSize(p.file.size),
                fileSize: p.file.size,
                metadata: {
                    thumbnail: thumbnailUrl,
                    videoUrl: isVideo ? rawUrl : undefined,
                    duration: duration.toString(),
                    originalBlobUrl: rawUrl,
                    isNewUpload: true,
                    fileName: fileName,
                    fileSize: p.file.size,
                },
                selected: true,
                isSelected: true,
                isConverted: true,
            };

            newThumbnailItems.push(item);
            pendingUploadFiles.push({ file: p.file, tempId, item });
        }

        if (invalidFileNames.length > 0) {
            const fileLabel = invalidFileNames.length === 1 ? 'file' : 'files';
            this.uploadValidationError.set(
                `Cannot add ${invalidFileNames.length} ${fileLabel}: invalid filename. ${invalidFileNames.join(', ')}`,
            );
        }

        if (newThumbnailItems.length === 0) {
            this.cdr.detectChanges();
            return;
        }

        // Prepend to media items; merge new uploads with existing selections
        const currentMedia = this.mediaItems();
        const updatedMedia = [...newThumbnailItems, ...currentMedia];
        this.mediaItems.set(updatedMedia);
        this.allMediaItems = [...newThumbnailItems, ...this.allMediaItems];

        // Merge new items with existing selections (preserve existing selected content)
        const currentState = this.stateService.selectContent();
        const existingSelectedIds = currentState.selectedIds || [];
        const existingSelectedItems = currentState.selectedItems || [];

        const newIds = newThumbnailItems.map((i) => i.id);
        const mergedIds = [
            ...existingSelectedIds,
            ...newIds.filter((id) => !existingSelectedIds.includes(id)),
        ];
        const mergedItems = [
            ...existingSelectedItems.filter((item) => !newIds.includes(item.id)),
            ...newThumbnailItems,
        ];

        this.selectedItems.set(mergedItems);

        const currentPending = currentState.pendingUploadFiles || [];
        const updatedPending = [...pendingUploadFiles, ...currentPending];

        this.stateService.updateSelectContent({
            cachedMediaItems: this.allMediaItems,
            selectedItems: mergedItems,
            selectedIds: mergedIds,
            pendingUploadFiles: updatedPending,
        });

        this.syncSelectionToItems();
        setTimeout(() => {
            this.restoreGallerySelections();
        }, 100);
        this.cdr.detectChanges();
    }

    /**
     * @public
     * @definition Handles upload validation toast close
     * @description Handles upload validation toast close
     * @returns void
     */
    public onUploadValidationToastClosed(): void {
        this.uploadValidationError.set('');
    }

    /**
     * @public
     * @definition Validate the step
     * Validate the step
     * Sets error state if invalid
     * @returns void
     */
    public validate(): void {
        if (this.selectedItems().length === 0) this.showError.set(true);
    }

    /**
     * @private
     * @definition Syncs the 'selected' property on all media items with the current selection state
     * Syncs the 'selected' property on all media items with the current selection state
     * This ensures checkboxes remain checked across search and pagination
     * @returns void
     */
    private syncSelectionToItems(): void {
        const selectedIdSet = new Set(this.selectedItems().map((item) => String(item.id)));

        // Update currently visible items. Only write the signal when an item actually flips:
        // `map` always returns a new array, and a new array re-runs every consumer of
        // `mediaItems` — this is called on each toggle and several times per page load.
        const visibleItems = this.mediaItems();
        let visibleChanged = false;
        const syncedVisibleItems = visibleItems.map((item) => {
            const isSelected = selectedIdSet.has(String(item.id));
            if (item.selected === isSelected) return item;
            visibleChanged = true;
            return { ...item, selected: isSelected };
        });
        if (visibleChanged) this.mediaItems.set(syncedVisibleItems);

        // Update full media items cache
        this.allMediaItems = this.allMediaItems.map((item) => {
            const isSelected = selectedIdSet.has(String(item.id));
            // Optimization: Return same object reference if state hasn't changed
            if (item.selected === isSelected) return item;
            return { ...item, selected: isSelected };
        });
    }

    /**
     * @private
     * @definition Force the gallery component to restore its visual selections
     * Force the gallery component to restore its visual selections
     * This handles cases where just updating the 'selected' property on items isn't enough
     * @returns void
     */
    private restoreGallerySelections(): void {
        const comp = this.galleryComponent();
        if (!comp) return;

        // Access the signal to get the component instance
        const gallerySignal = comp.thumbnailGallery;
        const gallery: PantryThumbnailGallery | null | undefined =
            typeof gallerySignal === 'function'
                ? (gallerySignal() as PantryThumbnailGallery | null | undefined)
                : gallerySignal;

        const selectedCurrent = this.selectedItems();

        if (!gallery) return;

        // When in preview step and user cleared all the contents one by one
        // we must clear the gallery's selection state to avoid visual bugs
        if (selectedCurrent.length === 0) {
            if (typeof gallery.clearSelection === 'function') gallery.clearSelection();
            else if (
                gallery.selectedItems &&
                !Array.isArray(gallery.selectedItems) &&
                typeof gallery.selectedItems.set === 'function'
            )
                gallery.selectedItems.set(new Set());
            else if (typeof gallery.setSelectedItems === 'function') gallery.setSelectedItems([]);
            else if (gallery.selectedItems !== undefined) gallery.selectedItems = [];

            this.cdr.markForCheck();
            return;
        }

        const selectedIds = new Set(selectedCurrent.map((item) => String(item.id)));
        const visibleItems = this.mediaItems();
        const itemsToSelect = visibleItems.filter((item) => selectedIds.has(String(item.id)));

        // Method 0: Signal-based set (Newer component library version)
        if (
            gallery.selectedItems &&
            !Array.isArray(gallery.selectedItems) &&
            typeof gallery.selectedItems.set === 'function'
        )
            gallery.selectedItems.set(selectedIds);
        // Method 1: Use setSelectedItems method if available
        else if (typeof gallery.setSelectedItems === 'function')
            gallery.setSelectedItems(itemsToSelect);
        // Method 2: Set selectedItems property directly
        else if (gallery.selectedItems !== undefined) gallery.selectedItems = itemsToSelect;

        // Method 3: Trigger selection events for each item (fallback)
        if (typeof gallery.selectItem === 'function' && itemsToSelect.length > 0)
            itemsToSelect.forEach((item: ThumbnailItem) => {
                gallery.selectItem!(item);
            });

        this.cdr.markForCheck();
    }

    /**
     * @public
     * @definition Handles toast closed event
     * Handles toast closed event
     * Resets the error state
     * @returns void
     */
    public onToastClosed(): void {
        this.showError.set(false);
    }

    /**
     * @public
     * @definition Returns the array of selected IDs to pass to the gallery
     * Returns the array of selected IDs to pass to the gallery
     * This ensures the gallery's internal selection state is synced with our state
     * @returns string[]
     */
    public getSelectedIds(): string[] {
        return this.selectedItems().map((item) => String(item.id));
    }

    /**
     * @public
     * @definition Returns the total count to display in the footer
     * Returns the total count to display in the footer
     * @returns Total count rendered in the gallery footer
     */
    public get displayTotalCountLabel(): string {
        return String(this.displayTotalCount);
    }

    /**
     * @public
     * @definition Returns the total count to display in the footer
     * Returns the total count to display in the footer
     * @returns number
     */
    public get displayTotalCount(): number {
        if (this.serverTotalCount > 0) return this.serverTotalCount;
        const countableCachedItemsCount = this.getCountableCachedItemsCount();
        if (countableCachedItemsCount > 0) return countableCachedItemsCount;
        return 0;
    }

    /**
     * @public
     * @definition Checks if there are more items to load from server
     * Checks if there are more items to load from server
     * @returns boolean
     */
    public get hasMoreItems(): boolean {
        const loadedCount = this.getCountableVisibleItemsCount();

        if (this.serverTotalCount > 0) return loadedCount < this.serverTotalCount;

        // Unknown totalCount: allow Show More while we keep receiving full pages.
        if (loadedCount > 0 && loadedCount % this.itemsPerPage === 0) return true;
        return false;
    }

    /**
     * @public
     * @definition Count used by gallery footer current-items slot, excluding session uploads.
     * @description Count used by gallery footer current-items slot, excluding session uploads.
     * @returns number
     */
    public get paginationCountableItemsCount(): number {
        return this.getCountableVisibleItemsCount();
    }

    /**
     * @public
     * @definition Loads more items from the server (pagination)
     * Loads more items from the server (pagination)
     * @returns void
     */
    public showMoreItems(): void {
        if (this.isLoadingMore || !this.hasMoreItems) return;

        this.currentPage += 1;
        this.isLoadingMore = true;
        this.cdr.detectChanges();

        this.channelLibraryService
            .getContents({
                page: this.currentPage,
                limit: this.itemsPerPage,
                sortBy: 'createdAt',
                sortOrder: this.isSearchActive() ? 'asc' : 'desc',
                ...(this.isSearchActive()
                    ? {
                          filters: {
                              title: { _ilike: this.searchQuery.trim() },
                          },
                      }
                    : {}),
            })
            .subscribe({
                next: (response: ChannelLibraryContentsResponse) => {
                    this.handleContentsResponse(response, { append: true });
                    this.ngZone.run(() => {
                        this.isLoadingMore = false;
                        this.cdr.detectChanges();
                    });
                },
                error: (_error) => {
                    this.ngZone.run(() => {
                        this.isLoadingMore = false;
                        this.currentPage -= 1;
                        this.cdr.detectChanges();
                    });
                },
            });
    }
}
