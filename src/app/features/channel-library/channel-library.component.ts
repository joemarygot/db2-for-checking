/** Angular Imports */
import { isPlatformBrowser } from '@angular/common';
import {
    ChangeDetectionStrategy,
    Component,
    computed,
    DestroyRef,
    inject,
    OnDestroy,
    OnInit,
    PLATFORM_ID,
    Signal,
    signal,
    viewChild,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { Router } from '@angular/router';
import {
    catchError,
    debounceTime,
    distinctUntilChanged,
    EMPTY,
    filter,
    finalize,
    forkJoin,
    identity,
    map,
    of,
    Subscription,
} from 'rxjs';

/** Third Party Imports */
import {
    Button,
    Card,
    ErrorStates,
    Input,
    Modal,
    Skeleton,
    ThumbnailTag,
} from '@ntv360/component-pantry';

/** Core Imports */
import {
    ChannelLibrarySavedUpload,
    ChannelLibraryService,
    ChannelLibraryUploadService,
    ChannelService,
    SocketService,
} from '@core';
import { AuthUser } from '@core/services/auth/auth.interface';
import { AuthService } from '@core/services/auth/auth.service';

/** Shared Imports */
import {
    ChannelLibraryGalleryComponent,
    ChannelLibraryThumbnailConfig,
    ConfirmationModalComponent,
    EmptyComponent,
    SearchbarComponent,
} from '@shared/components';
import {
    FilterDropdownComponent,
    FilterOption,
} from '@shared/components/filter-dropdown/filter-dropdown.component';
import { StatsCardComponent } from '@shared/components/stats-card/stats-card.component';
import { STAT_FLAT_TREND_CLASS, STAT_ICON_COLORS, SVG_ICONS } from '@shared/constants';
import {
    BaseQueryParams,
    ClientTypeName,
    FilterOperator,
    PaginationLimit,
    Stats as StatRow,
    StatsData,
    UIChannelLibraryItem,
} from '@shared/interfaces';
import {
    createStatItem,
    createTrendStat,
    getFileTypes,
    getSkeletonArray,
    Logger,
    toMediaThumbnailUrl,
    waitForVideoPosterToBeReady,
    withMinimumDuration,
} from '@shared/utils';

/** Local Imports */
import { ModalCloseComponent } from '@shared/components/modal-close/modal-close.component';
import { MODAL_BUTTONS } from '@shared/constants/modal-buttons.constants';
import {
    emptyWeeklyMetric,
    getLoadErrorMessage,
    mapApiContentToUiItem,
    mapWeekStatToWeeklyMetric,
} from './channel-library.utils';
import {
    CHANNEL_LIBRARY_VIEW_PAGE,
    DUMMY_ASSOCIATED_CHANNELS,
    DUMMY_BULK_ASSOCIATED_CHANNELS,
    DUMMY_MEDIA_ITEMS,
    DUMMY_STATS,
    DUMMY_WEEKLY_STATS,
    GALLERY_RELOAD_MIN_LOADING_MS,
    GALLERY_SKELETON_COUNT,
    SHOW_MORE_TOLERANCE,
    SORT_OPTIONS,
    STAT_CARDS_COUNT,
    USE_DUMMY_DATA,
} from './constants';
import {
    AssociatedChannel,
    BulkAssociatedChannelGroup,
    ContentSort,
    ContentSortField,
    MediaTypeFilter,
    Stats,
    WeeklyMetric,
    WeeklyStats,
} from './interfaces';

@Component({
    selector: 'app-channel-library',
    imports: [
        Button,
        ConfirmationModalComponent,
        EmptyComponent,
        ErrorStates,
        FilterDropdownComponent,
        Input,
        Modal,
        ModalCloseComponent,
        Skeleton,
        ThumbnailTag,
        ReactiveFormsModule,
        ChannelLibraryGalleryComponent,
        SearchbarComponent,
        StatsCardComponent,
    ],
    templateUrl: './channel-library.component.html',
    styleUrl: './channel-library.component.scss',
    changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ChannelLibraryComponent implements OnInit, OnDestroy {
    /** Button looks shared by the modal footers. */
    public modalButtons = MODAL_BUTTONS;

    /** Shared video-conversion socket */
    protected socketService = inject(SocketService);

    /** Platform id, guards socket setup against SSR */
    protected platformId = inject(PLATFORM_ID);

    /** Auth service, used to scope destructive actions to non-dealer roles */
    protected authService = inject(AuthService);

    /** Channel library BFF client — contents, stats, create/update/delete */
    protected channelLibraryService = inject(ChannelLibraryService);

    /** Channel BFF client — associated-channel checks for delete confirmations */
    protected channelService = inject(ChannelService);

    /** Cleans up subscriptions on destroy */
    protected destroyRef = inject(DestroyRef);

    /** Router for navigating to a content's detail page */
    protected router = inject(Router);

    /** App-wide uploader and background uploads — survive navigation; both live in the main layout */
    private uploadService = inject(ChannelLibraryUploadService);

    /** The gallery instance, used to clear its selection when bulk-select mode is turned off */
    protected libraryGallery = viewChild<ChannelLibraryGalleryComponent>('libraryGallery');

    /** Icon sprite lookup */
    protected icons = SVG_ICONS;

    /** Path to the shared SVG icon sprite */
    protected spritePath = 'assets/icons/icons-sprite.svg';

    /** Number of stat-card skeletons rendered while stats are loading */
    protected statCardsCount = STAT_CARDS_COUNT;

    /** Whether the header stats are loading */
    protected isStatsLoading = signal(false);

    /** Header stat counts (Contents / Videos / Images) */
    protected stats = signal<Stats>({ contents: 0, videos: 0, images: 0 });

    /** Week-over-week trend for the header stats */
    protected weeklyStats = signal<WeeklyStats>({
        contents: emptyWeeklyMetric(),
        videos: emptyWeeklyMetric(),
        images: emptyWeeklyMetric(),
    });

    /** The Contents / Videos / Images KPI cards, built from the counts and the weekly trend */
    protected statCards = computed<StatsData[]>(() => {
        const counts = this.stats();
        const weekly = this.weeklyStats();
        const trend = (label: string, change: number, isUp: boolean): StatRow =>
            change === 0
                ? { label, value: '0%', colorClass: STAT_FLAT_TREND_CLASS }
                : createTrendStat(label, String(Math.abs(change)), isUp ? 'up' : 'down');
        const card = (
            title: string,
            description: string,
            iconKey: string,
            color: { iconColor: string; bgColor: string },
            total: number,
            metric: WeeklyMetric,
        ): StatsData =>
            createStatItem({
                title,
                description,
                iconKey,
                ...color,
                total: total.toLocaleString('en-US'),
                stats: [
                    trend('Last Week', metric.lastWeekPercentageChange, metric.lastWeekIsPositive),
                    trend('This Week', metric.thisWeekPercentageChange, metric.thisWeekIsPositive),
                ],
            });

        return [
            card(
                'Contents',
                'All uploaded media across categories.',
                this.icons['folder'],
                STAT_ICON_COLORS.redOrange,
                counts.contents,
                weekly.contents,
            ),
            card(
                'Videos',
                'Includes .mp4, .mov, and other video formats.',
                this.icons['videos'],
                STAT_ICON_COLORS.warning,
                counts.videos,
                weekly.videos,
            ),
            card(
                'Images',
                'Image assets used for ad displays.',
                this.icons['images'],
                STAT_ICON_COLORS.information,
                counts.images,
                weekly.images,
            ),
        ];
    });

    /** Filter bar sort state — newest first by default */
    /** Current sort of the content grid, set from the Sort by dropdown */
    protected sort = signal<ContentSort>({ field: 'createdAt', direction: 'desc' });

    /** Expand state of each Sort by group, keyed by field, so a collapsed group stays collapsed */
    protected sortExpandedMap = signal<Record<string, boolean>>({});

    /** Whether the filter FAB dropdown is open */
    protected isFilterDropdownOpen = signal(false);

    /** Currently applied media-type filter */
    protected selectedMediaType = signal<MediaTypeFilter>('all');

    /** Current debounced search query */
    protected searchQuery = signal('');

    /** Validation message shown under the search field, if any */
    protected searchErrorMessage = signal('');

    /** Error message shown in place of the gallery when the load fails */
    protected loadError = signal('');

    /** Height applied to the results container / gallery viewport */
    protected galleryContentHeight = 'calc(100vh - 380px)';

    /**
     * Height of the gallery's internal scroll area — shorter than {@link galleryContentHeight}
     * to reserve room for the footer / "Show More" control so it isn't clipped by the container.
     */
    protected galleryInnerHeight = 'calc(100vh - 440px)';

    /** Whether to render the skeleton grid instead of the gallery — any non-append (re)load */
    protected shouldShowSkeleton = computed<boolean>(() => this.isLoading());

    /** Placeholder tiles rendered in the skeleton grid, built once rather than on every check */
    protected readonly skeletonTiles: number[] = getSkeletonArray(GALLERY_SKELETON_COUNT);

    /** Whether the stats have finished loading at least once */
    private hasLoadedStats = signal<boolean>(false);

    /**
     * Whether the filter bar renders its skeleton instead of the live controls. First load
     * only — swapping it out on later refreshes (e.g. after a delete) would destroy the
     * searchbar and wipe the typed search term.
     */
    protected isFilterBarLoading = computed<boolean>(
        () => !this.hasLoadedStats() && (this.isStatsLoading() || this.shouldShowSkeleton()),
    );

    /** Whether to render the gallery (false while the skeleton grid is showing) */
    protected showGallery = signal(true);

    /** Gallery content items */
    protected mediaItems = signal<UIChannelLibraryItem[]>([]);

    /** Whether the initial page of items is loading */
    protected isLoading = signal(false);

    /** Whether an additional page is being appended */
    protected isLoadingMore = signal(false);

    /** Whether more items are available beyond the current page */
    protected hasMoreItems = signal(false);

    /** Current results page (1-indexed) */
    protected currentPage = 1;

    /** In-flight contents request, cancelled by the next load so a stale response never wins */
    private contentsRequest?: Subscription;

    /** Whether bulk-select mode is active */
    protected bulkSelectMode = signal(false);

    /** Total item count reported by the backend */
    protected totalItemsCount = signal(0);

    /** Total item count formatted for display, counting files still uploading */
    protected displayTotalCount = computed<string>(() =>
        String(this.totalItemsCount() + this.visibleUploadItems().length),
    );

    /** Display/layout configuration passed through to the gallery
     *  Had to set the thumbnailWidth to 100%, not a fix absolute value for better responsiveness
     */
    protected galleryThumbnailConfig: ChannelLibraryThumbnailConfig = { thumbnailWidth: '100%' };

    /** Whether to show item name labels in the gallery */
    protected showGalleryLabels = true;

    /** Whether to show item metadata (size, modified date) in the gallery */
    protected showGalleryMetadata = true;

    /**
     * Selected gallery items, keyed by id. Kept across search, filtering and paging — items
     * hidden by the current query stay selected (and in a bulk delete), just not drawn.
     */
    protected selectedItems = signal<Map<string, UIChannelLibraryItem>>(new Map());

    /** IDs of {@link selectedItems}, fed back to the gallery as its checked tiles */
    protected selectedItemIds = computed<Set<string>>(() => new Set(this.selectedItems().keys()));

    /** Whether at least one item is selected */
    protected hasSelectedItems = computed(() => this.selectedItemIds().size > 0);

    /** Number of currently selected items */
    protected selectedItemsCount = computed(() => this.selectedItemIds().size);

    /** ========================= Edit Content Modal ========================= */

    /** Whether the edit content modal is visible */
    protected editModal = signal(false);

    /** Reactive control bound to the edit content modal's name field */
    protected contentNameControl = new FormControl('', { nonNullable: true });

    /** The item currently being edited */
    protected editingItem: UIChannelLibraryItem | null = null;

    /** Whether the edit name field currently fails validation */
    protected shouldShowContentNameInvalidError = signal(false);

    /** Validation message shown under the edit name field */
    protected editNameErrorMessage = 'Content name is required.';

    /** Maximum number of characters allowed in the edit name field */
    protected readonly contentNameMaxLength = 254;

    /** Current character count of the edit name field */
    protected contentNameLength = signal(0);

    /** Whether the edit name field has reached {@link contentNameMaxLength} */
    protected shouldShowContentNameMaxLengthError = computed(
        () => this.contentNameLength() >= this.contentNameMaxLength,
    );

    /** Message shown once the edit name field hits the character limit */
    protected readonly editNameMaxLengthErrorMessage = `Content name cannot exceed ${this.contentNameMaxLength} characters.`;

    /** Whether the edit name currently duplicates another content item */
    protected shouldShowContentNameDuplicateError = signal(false);

    /** Whether edit-name validation has been triggered */
    protected showEditNameValidation = signal(false);

    /** Whether existing content titles are being checked for duplicates */
    protected isLoadingTitles = signal(false);

    /** Whether the edit-name save request is in flight */
    protected isEditLoading = signal(false);

    /** Current edit-name field value */
    protected get contentName(): string {
        return this.contentNameControl.value;
    }

    /** Whether the edit-name field is invalid */
    protected isContentNameInvalid = computed(() => this.shouldShowContentNameInvalidError());

    /** Whether the edit-name field duplicates another content item */
    protected isContentNameDuplicate = computed(() => this.shouldShowContentNameDuplicateError());

    /** ========================= Delete Content Modal ========================= */

    /** Whether the single-item delete-association modal is visible */
    protected showDeleteContentModal = signal(false);

    /** Whether associated channels are being fetched for {@link showDeleteContentModal} */
    protected isLoadingAssociatedChannels = signal(false);

    /** Channels associated with the item pending deletion */
    protected associatedChannels = signal<AssociatedChannel[]>([]);

    /** The item currently pending single deletion */
    protected itemPendingDelete: UIChannelLibraryItem | null = null;

    /** Whether the final delete-confirmation modal is visible */
    protected deleteModal = signal(false);

    /** Confirmation message shown in the final delete modal */
    protected deleteModalMessage = signal('');

    /** Whether a delete request is in flight */
    protected isDeleteLoading = signal(false);

    /** ========================= Bulk Delete Modal ========================= */

    /** Whether the bulk-delete review modal is visible */
    protected showBulkDeleteContentModal = signal(false);

    /** Whether associated channels are being fetched for the bulk-delete review */
    protected isLoadingBulkAssociatedChannels = signal(false);

    /** Per-content channel groupings shown in the bulk-delete review step */
    protected bulkAssociatedChannelsByContent = signal<BulkAssociatedChannelGroup[]>([]);

    /** ========================= Success / Background Uploads ========================= */

    /** Whether the generic result modal is visible */
    protected showSuccessModal = signal<boolean>(false);

    /** Result modal variant — success after an action, error when it failed */
    protected resultModalType = signal<'success' | 'error'>('success');

    /** Holds the result modal heading */
    protected successTitle = signal<string>('');

    /** Holds the result modal message */
    protected successMessage = signal<string>('');

    /** Uuids uploaded this session and still awaiting conversion, passed down to the gallery */
    protected pendingConversionUuids = signal<Set<string>>(new Set());

    /** Ids confirmed converted via socket — stops a stale API response from un-converting a tile */
    protected recentlyConvertedIds = new Set<string>();

    /** Content ids whose poster is already being waited for, so a second report doesn't wait twice */
    private postersBeingAwaited = new Set<string>();

    /** Live upload percentage per placeholder id */
    protected uploadProgress: Signal<ReadonlyMap<string, number>> =
        this.uploadService.uploadProgress;

    /** Upload placeholders shown in the grid — hidden while the open uploader shows them itself */
    protected visibleUploadItems = computed<UIChannelLibraryItem[]>(() =>
        this.uploadService.view() === 'modal' ? [] : this.uploadService.uploadItems(),
    );

    /** What the gallery renders — upload placeholders ahead of the loaded contents */
    protected displayedItems = computed<UIChannelLibraryItem[]>(() => [
        ...this.visibleUploadItems(),
        ...this.mediaItems(),
    ]);

    /**
     * Sort by dropdown tree: one radio group per field, each with its directions.
     *
     * @remarks Node ids are namespaced `field:direction` so {@link onSortChange} can recover both.
     */
    protected sortTree = computed<FilterOption[]>(() => {
        const current = this.sort();
        const expanded = this.sortExpandedMap();

        return SORT_OPTIONS.map((option) => ({
            id: option.value,
            label: option.label,
            isRadio: true,
            expanded: expanded[option.value] ?? true,
            children: option.directions.map(({ direction, label }) => ({
                id: `${option.value}:${direction}`,
                label,
                value: `${option.value}:${direction}`,
                checked: current.field === option.value && current.direction === direction,
            })),
        }));
    });

    /** Trigger text of the Sort by dropdown, naming the active field and direction */
    protected sortLabel = computed<string>(() => {
        const { field, direction } = this.sort();
        const option = SORT_OPTIONS.find((item) => item.value === field);
        const directionLabel = option?.directions.find((item) => item.direction === direction);
        return option && directionLabel ? `${option.label}: ${directionLabel.label}` : 'Sort by';
    });

    ngOnInit(): void {
        this.contentNameControl.valueChanges
            .pipe(takeUntilDestroyed(this.destroyRef))
            .subscribe((value) => {
                if (value.length > this.contentNameMaxLength) {
                    this.contentNameControl.setValue(value.slice(0, this.contentNameMaxLength), {
                        emitEvent: false,
                    });
                    this.contentNameLength.set(this.contentNameMaxLength);
                    return;
                }
                this.contentNameLength.set(value.length);
            });

        this.contentNameControl.valueChanges
            .pipe(debounceTime(400), distinctUntilChanged(), takeUntilDestroyed(this.destroyRef))
            .subscribe((value) => {
                if (this.editModal()) this.checkDuplicateContentName(value);
            });

        this.loadStats();
        this.loadContents(false);

        if (isPlatformBrowser(this.platformId)) {
            this.setupVideoConversionSocket();
        }

        this.uploadService.saved$
            .pipe(takeUntilDestroyed(this.destroyRef))
            .subscribe((saved) => this.onUploadSaved(saved));
    }

    ngOnDestroy(): void {
        this.socketService.disconnect();
    }

    /**
     * @protected
     * @description Opens the conversion socket, registers this page with the gateway, and
     * refreshes the grid whenever one of its videos finishes converting.
     * @returns void
     */
    protected setupVideoConversionSocket(): void {
        this.socketService.connect();
        this.socketService.sendViewPageAction(CHANNEL_LIBRARY_VIEW_PAGE);

        this.socketService.conversionComplete$
            .pipe(
                filter((status) => !!status.uuid),
                takeUntilDestroyed(this.destroyRef),
            )
            .subscribe((status) => {
                if (status.success) {
                    this.onConversionFinished(status.uuid);
                    return;
                }
                this.markConversionFailed(status.uuid);
            });
    }

    /**
     * @protected
     * @description Flags a content item as permanently failed so its tile swaps to the
     * conversion-failed UI. No REST round-trip — there is nothing to reload on failure.
     * @param contentId - The content id whose conversion failed
     * @returns void
     */
    protected markConversionFailed(contentId: string): void {
        this.pendingConversionUuids.update((current) => {
            const next = new Set(current);
            next.delete(contentId);
            return next;
        });
        this.mediaItems.update((items) =>
            items.map((item) =>
                item.id === contentId
                    ? { ...item, isConverted: false, isConvertingFailed: true }
                    : item,
            ),
        );
    }

    /**
     * @protected
     * @description Keeps a finished (or skipped) conversion "Converting" until its poster exists,
     * then shows it.
     * @param contentId - The content id (or Filestack uuid) that finished converting
     * @returns void
     */
    protected onConversionFinished(contentId: string): void {
        const item = this.mediaItems().find((mediaItem) => mediaItem.id === contentId);
        const posterSource = item?.posterUrl ?? item?.url;

        if (!posterSource) {
            this.showConvertedItem(contentId, item?.thumbnailUrl ?? '');
            return;
        }

        // The socket and the gallery poll can both report the same finished conversion
        if (this.postersBeingAwaited.has(contentId)) return;
        this.postersBeingAwaited.add(contentId);

        waitForVideoPosterToBeReady(posterSource)
            .pipe(takeUntilDestroyed(this.destroyRef))
            .subscribe((posterUrl) => {
                this.postersBeingAwaited.delete(contentId);
                this.showConvertedItem(contentId, posterUrl);
            });
    }

    /**
     * @private
     * @description Swaps a tile from "Converting" to its converted state and poster.
     * @param contentId - The content id that finished converting
     * @param thumbnailUrl - The poster to show
     * @returns void
     */
    private showConvertedItem(contentId: string, thumbnailUrl: string): void {
        // Added once the poster exists, so a refetch shows it converted but never too early
        this.recentlyConvertedIds.add(contentId);
        const item = this.mediaItems().find((mediaItem) => mediaItem.id === contentId);

        this.pendingConversionUuids.update((current) => {
            const next = new Set(current);
            next.delete(contentId);
            if (item?.uuid) next.delete(item.uuid);
            return next;
        });

        this.mediaItems.update((items) =>
            items.map((mediaItem) =>
                mediaItem.id === contentId
                    ? { ...mediaItem, isConverted: true, isConvertingFailed: false, thumbnailUrl }
                    : mediaItem,
            ),
        );
    }

    /**
     * @protected
     * @description Whether the current user's role is scoped to a single dealer (hides destructive actions).
     * @returns True when the current user is a dealer.
     */
    protected isDealerScopedRole(): boolean {
        return (
            this.authService.getUserTraits<AuthUser>()?.data.clientTypeName ===
            ClientTypeName.DEALER
        );
    }

    /**
     * @protected
     * @description Whether the "Upload Content" header button should be shown.
     * @returns True unless the current user is dealer-scoped.
     */
    protected showUploadContentHeaderButton(): boolean {
        return !this.isDealerScopedRole();
    }

    /**
     * @protected
     * @description Whether the bulk-select/bulk-delete controls should be shown.
     * @returns True unless the current user is dealer-scoped.
     */
    protected showBulkSelectActions(): boolean {
        return !this.isDealerScopedRole();
    }

    /**
     * @protected
     * @description Builds a fixed-length array for skeleton-loop rendering.
     * @param count - Number of skeleton placeholders to render.
     * @returns An array of `count` indices.
     */
    protected getSkeletonArray(count: number): number[] {
        return getSkeletonArray(count);
    }

    /** Opens the uploader, or reopens the minimized one instead of starting a second */
    protected openCreateContentModal(): void {
        this.uploadService.openUploader();
    }

    /**
     * @protected
     * @description Applies a field and direction picked in the Sort by dropdown and reloads from page 1.
     * @param event - The toggled node and its new checked state.
     */
    protected onSortChange(event: { node: FilterOption; checked: boolean }): void {
        const [field, direction] = (event.node.id ?? '').split(':');
        if (!field || (direction !== 'asc' && direction !== 'desc')) return;

        this.sort.set({ field: field as ContentSortField, direction });
        this.currentPage = 1;
        this.loadContents(false);
    }

    /** Records a Sort by group's expand/collapse state.
     * @param node - The group whose toggle was clicked.
     */
    protected onSortExpandToggle(node: FilterOption): void {
        if (!node.id) return;
        this.sortExpandedMap.update((map) => ({ ...map, [node.id as string]: !!node.expanded }));
    }

    /** @protected @description Opens the media-type filter dropdown. */
    protected toggleFilterDropdown(): void {
        this.isFilterDropdownOpen.update((current) => !current);
    }

    /** @protected @description Closes the media-type filter dropdown. */
    protected closeFilterDropdown(): void {
        this.isFilterDropdownOpen.set(false);
    }

    /**
     * @protected
     * @description Applies a media-type filter and reloads contents from page 1.
     * @param type - The media type to filter by, or `'all'` to clear the filter.
     */
    protected selectMediaType(type: MediaTypeFilter): void {
        this.selectedMediaType.set(type);
        this.currentPage = 1;
        this.loadContents(false);
    }

    /** Applies the debounced search term from the shared searchbar and reloads from page 1.
     * @param value - The search term emitted after debounce.
     */
    protected onSearchTriggered(value: string): void {
        const missing = 3 - value.length;
        this.searchErrorMessage.set(
            value.length > 0 && missing > 0
                ? `Type ${missing} more ${missing === 1 ? 'character' : 'characters'} to search`
                : '',
        );
        const appliedSearch = value.length >= 3 ? value : '';
        const isUnchanged = appliedSearch === this.searchQuery();
        this.searchQuery.set(appliedSearch);
        if (isUnchanged && value.length < 3) return;
        this.currentPage = 1;
        this.loadContents(false);
    }

    /** Clears the current selection from the Selected button. */
    protected clearSelection(): void {
        this.clearSelectedItems();
        this.bulkSelectMode.set(false);
    }

    /** @private @description Empties the saved selection and the gallery's checked tiles. */
    private clearSelectedItems(): void {
        this.selectedItems.set(new Map());
        this.libraryGallery()?.clearSelection();
    }

    /**
     * @protected
     * @description Opens the bulk-delete review modal for the current selection and loads
     * per-content associated channels.
     */
    protected bulkDelete(): void {
        if (!this.hasSelectedItems()) return;
        this.showBulkDeleteContentModal.set(true);
        this.isLoadingBulkAssociatedChannels.set(true);

        const selectedItems = Array.from(this.selectedItems().values());

        if (USE_DUMMY_DATA) {
            this.bulkAssociatedChannelsByContent.set(
                selectedItems.map((item, index) => ({
                    contentId: item.id,
                    contentName: item.title,
                    mediaType: item.mediaType,
                    thumbnailUrl: item.thumbnailUrl,
                    channels: index % 2 === 0 ? DUMMY_ASSOCIATED_CHANNELS : [],
                })),
            );
            this.isLoadingBulkAssociatedChannels.set(false);
            return;
        }

        forkJoin(
            selectedItems.map((item) =>
                this.channelService
                    .getAllChannelContents({ filters: { contentId: { _eq: item.id } }, limit: 999 })
                    .pipe(
                        map((res) => ({
                            item,
                            channels: res.data.map((channel) => ({
                                id: channel.channelId,
                                name: channel.channelName,
                            })),
                        })),
                        catchError(() => of({ item, channels: [] })),
                    ),
            ),
        ).subscribe((results) => {
            this.bulkAssociatedChannelsByContent.set(
                results.map((result) => ({
                    contentId: result.item.id,
                    contentName: result.item.title,
                    mediaType: result.item.mediaType,
                    thumbnailUrl: result.item.thumbnailUrl
                        ? toMediaThumbnailUrl(result.item.thumbnailUrl.split('?')[0])
                        : result.item.thumbnailUrl,
                    channels: result.channels,
                })),
            );
            this.isLoadingBulkAssociatedChannels.set(false);
        });
    }

    /** @protected @description Retries the initial content load after a failure. */
    protected retryLoad(): void {
        this.loadError.set('');
        this.currentPage = 1;
        this.loadContents(false);
    }

    /**
     * @protected
     * @description Navigates to the clicked content's detail page.
     * @param item - The clicked gallery item.
     */
    protected onItemClick(item: UIChannelLibraryItem): void {
        if (item.uploadStatus) return;
        this.router.navigate(['/channel-library', item.id]);
    }

    /**
     * @protected
     * @description Opens the edit-content modal for the given item.
     * @param item - The item to edit.
     */
    protected onEdit(item: UIChannelLibraryItem): void {
        if (item.uploadStatus) return;
        this.editingItem = item;
        this.contentNameControl.setValue(item.title);
        this.shouldShowContentNameInvalidError.set(false);
        this.shouldShowContentNameDuplicateError.set(false);
        this.showEditNameValidation.set(false);
        this.editModal.set(true);
    }

    /** Whether the edit-name value passes every check: not over the length limit, no
     * duplicate, and no duplicate check still in flight.
     *
     * @returns `true` when the name can be saved.
     */
    protected canSubmitContentName(): boolean {
        return (
            !!this.contentName.trim() &&
            !this.shouldShowContentNameMaxLengthError() &&
            !this.isContentNameDuplicate() &&
            !this.isLoadingTitles()
        );
    }

    /** @protected @description Closes the edit-content modal. */
    protected closeEditModal(): void {
        this.editModal.set(false);
        this.editingItem = null;
    }

    /** @protected @description Saves the edited content name and closes the modal. */
    protected saveContentName(): void {
        const name = this.contentName.trim();
        if (!name) {
            this.shouldShowContentNameInvalidError.set(true);
            return;
        }
        const item = this.editingItem;
        if (!item || !this.canSubmitContentName()) return;

        if (USE_DUMMY_DATA) {
            this.mediaItems.update((items) =>
                items.map((mediaItem) =>
                    mediaItem.id === item.id ? { ...mediaItem, title: name } : mediaItem,
                ),
            );
            this.closeEditModal();
            return;
        }

        this.isEditLoading.set(true);
        this.channelLibraryService
            .updateContent(item.id, { title: name })
            .pipe(
                catchError((error: unknown) => {
                    Logger.error('ChannelLibrary', 'error updating content', error);
                    this.isEditLoading.set(false);
                    return EMPTY;
                }),
            )
            .subscribe(() => {
                this.mediaItems.update((items) =>
                    items.map((mediaItem) =>
                        mediaItem.id === item.id ? { ...mediaItem, title: name } : mediaItem,
                    ),
                );
                this.isEditLoading.set(false);
                this.closeEditModal();
            });
    }

    /**
     * @protected
     * @description Opens the delete-association modal for a single item and loads its associated channels.
     * @param item - The item pending deletion.
     */
    protected onDelete(item: UIChannelLibraryItem): void {
        if (item.uploadStatus) {
            this.uploadService.remove(item.id);
            return;
        }

        this.itemPendingDelete = item;
        this.associatedChannels.set([]);
        this.showDeleteContentModal.set(true);
        this.isLoadingAssociatedChannels.set(true);

        if (USE_DUMMY_DATA) {
            this.associatedChannels.set(DUMMY_ASSOCIATED_CHANNELS);
            this.isLoadingAssociatedChannels.set(false);
            return;
        }

        this.channelService
            .getAllChannelContents({ filters: { contentId: { _eq: item.id } }, limit: 999 })
            .pipe(
                catchError((error: unknown) => {
                    Logger.error('ChannelLibrary', 'error fetching associated channels', error);
                    return of({
                        data: [],
                        meta: {
                            timestamp: '',
                            statusCode: 0,
                            pagination: {
                                totalCount: 0,
                                page: 1,
                                limit: 0,
                                totalPages: 0,
                                hasNextPage: false,
                                hasPreviousPage: false,
                            },
                        },
                    });
                }),
            )
            .subscribe((res) => {
                this.associatedChannels.set(
                    res.data.map((channel) => ({
                        id: channel.channelId,
                        name: channel.channelName,
                    })),
                );
                this.isLoadingAssociatedChannels.set(false);
            });
    }

    /**
     * @protected
     * @description Forwards non edit/delete overflow-menu actions. No-op placeholder.
     * @param event - The action and item emitted by the gallery.
     */
    protected onActionClick(event: { action: string; item: UIChannelLibraryItem }): void {
        void event;
    }

    /**
     * @protected
     * @description Adds or removes one tile from the saved selection. Checking a tile (from its
     * hover checkbox) enters bulk-select mode; unchecking the last one leaves it.
     * @param event - The toggled tile and its new checked state.
     *
     * @remarks
     * Per-tile rather than the gallery's `selectionChange` list — that list only holds the tiles
     * currently rendered, so adopting it would drop selections hidden by the search or filter.
     */
    protected onSelectionToggle(event: { item: UIChannelLibraryItem; selected: boolean }): void {
        if (event.item.uploadStatus) return;
        this.selectedItems.update((current) => {
            const next = new Map(current);
            if (event.selected) next.set(event.item.id, event.item);
            else next.delete(event.item.id);
            return next;
        });
        this.bulkSelectMode.set(this.hasSelectedItems());
    }

    /** @protected @description Loads the next page of gallery items. */
    protected showMoreItems(): void {
        if (!this.hasMoreItems() || this.isLoadingMore()) return;
        this.currentPage += 1;
        this.loadContents(true);
    }

    /** Loads the next page straight away when the loaded items leave no more than
     * {@link SHOW_MORE_TOLERANCE} behind, so the user never sees Show More for a tiny tail.
     */
    private loadTailIfSmall(): void {
        const remaining = this.totalItemsCount() - this.mediaItems().length;
        if (this.hasMoreItems() && remaining > 0 && remaining <= SHOW_MORE_TOLERANCE) {
            this.showMoreItems();
        }
    }

    /**
     * @protected
     * @description Reacts to the gallery's Filestack poll reporting a finished conversion by
     * reloading that row so its converted thumbnail replaces the placeholder.
     * @param item - The item whose conversion finished.
     */
    protected onGalleryConversionComplete(item: UIChannelLibraryItem): void {
        this.onConversionFinished(item.id);
    }

    /**
     * @protected
     * @description Opens a channel's detail page in a new browser tab.
     * @param channelId - The channel to open.
     */
    protected openChannelInNewTab(channelId: string): void {
        window.open(`/channels/${channelId}`, '_blank');
    }

    /**
     * @protected
     * @description Removes the pending item from a single associated channel, without deleting it.
     * @param channelId - The channel to remove the content from.
     */
    protected deleteContentFromChannel(channelId: string): void {
        const item = this.itemPendingDelete;
        if (!item) return;

        if (USE_DUMMY_DATA) {
            this.associatedChannels.update((channels) =>
                channels.filter((channel) => channel.id !== channelId),
            );
            return;
        }

        this.channelService
            .deleteChannelContent(channelId, item.id)
            .pipe(
                catchError((error: unknown) => {
                    Logger.error('ChannelLibrary', 'error removing content from channel', error);
                    return EMPTY;
                }),
            )
            .subscribe(() => {
                this.associatedChannels.update((channels) =>
                    channels.filter((channel) => channel.id !== channelId),
                );
            });
    }

    /** @protected @description Closes the single-item delete-association modal. */
    protected closeDeleteContentModal(): void {
        this.showDeleteContentModal.set(false);
        this.itemPendingDelete = null;
    }

    /** @protected @description Advances from the single-item association modal to the final delete confirmation. */
    protected confirmDeleteFromModal(): void {
        this.showDeleteContentModal.set(false);
        this.deleteModalMessage.set(
            `Are you sure you want to delete "${this.itemPendingDelete?.title}"? This cannot be undone.`,
        );
        this.deleteModal.set(true);
    }

    /** @protected @description Closes the bulk-delete review modal. */
    protected closeBulkDeleteContentModal(): void {
        this.showBulkDeleteContentModal.set(false);
    }

    /** @protected @description Confirms the bulk delete and shows the success modal. */
    protected confirmBulkDeleteFromModal(): void {
        if (USE_DUMMY_DATA) {
            this.mediaItems.update((items) =>
                items.filter((item) => !this.selectedItemIds().has(item.id)),
            );
            this.clearSelectedItems();
            this.showBulkDeleteContentModal.set(false);
            this.bulkSelectMode.set(false);
            this.showSuccess('Content Deleted', 'The selected content has been deleted.');
            return;
        }

        this.isDeleteLoading.set(true);
        this.channelLibraryService
            .bulkDeleteContents(Array.from(this.selectedItemIds()))
            .pipe(
                catchError((error: unknown) => {
                    Logger.error('ChannelLibrary', 'error bulk deleting contents', error);
                    this.isDeleteLoading.set(false);
                    this.showBulkDeleteContentModal.set(false);
                    this.showError(
                        'Delete Failed',
                        'The selected content could not be deleted. Please try again.',
                    );
                    return EMPTY;
                }),
            )
            .subscribe(() => {
                this.clearSelectedItems();
                this.isDeleteLoading.set(false);
                this.showBulkDeleteContentModal.set(false);
                this.bulkSelectMode.set(false);
                this.loadStats();
                this.reloadContents();
                this.showSuccess('Content Deleted', 'The selected content has been deleted.');
            });
    }

    /** @protected @description Closes the final delete-confirmation modal. */
    protected closeDeleteModal(): void {
        this.deleteModal.set(false);
        this.itemPendingDelete = null;
    }

    /** @protected @description Confirms the single-item delete and shows the success modal. */
    protected confirmDelete(): void {
        const item = this.itemPendingDelete;
        if (!item) return;

        if (USE_DUMMY_DATA) {
            this.mediaItems.update((items) =>
                items.filter((mediaItem) => mediaItem.id !== item.id),
            );
            this.deleteModal.set(false);
            this.itemPendingDelete = null;
            this.showSuccess('Content Deleted', 'The content has been deleted.');
            return;
        }

        this.isDeleteLoading.set(true);
        this.channelLibraryService
            .deleteContent(item.id)
            .pipe(
                catchError((error: unknown) => {
                    Logger.error('ChannelLibrary', 'error deleting content', error);
                    this.isDeleteLoading.set(false);
                    this.deleteModal.set(false);
                    this.itemPendingDelete = null;
                    this.showError(
                        'Delete Failed',
                        'The content could not be deleted. Please try again.',
                    );
                    return EMPTY;
                }),
            )
            .subscribe(() => {
                if (this.selectedItems().has(item.id)) {
                    this.onSelectionToggle({ item, selected: false });
                }
                this.isDeleteLoading.set(false);
                this.deleteModal.set(false);
                this.itemPendingDelete = null;
                this.loadStats();
                this.reloadContents();
                this.showSuccess('Content Deleted', 'The content has been deleted.');
            });
    }

    /** @private @description Reloads the grid from page 1, behind the skeleton. */
    private reloadContents(): void {
        this.currentPage = 1;
        this.loadContents(false);
    }

    /**  Dismisses the result modal. */
    protected onSuccessModalContinue(): void {
        this.showSuccessModal.set(false);
    }

    /**
     * Retries a failed upload from the step that failed.
     *
     * @param item - The failed placeholder.
     */
    protected onUploadRetry(item: UIChannelLibraryItem): void {
        this.uploadService.retry(item.id);
    }

    /**
     * Swaps a saved upload's placeholder for its content tile and tracks its conversion.
     *
     * @param saved - The created content record and its Filestack processing result.
     */
    private onUploadSaved(saved: ChannelLibrarySavedUpload): void {
        const { content, media } = saved;

        this.mediaItems.update((items) => [
            {
                ...mapApiContentToUiItem(content, this.recentlyConvertedIds),
                // No guessed poster until it exists — a 404 hides the pantry's <img> for good
                ...(media.isPosterPending ? { thumbnailUrl: '' } : {}),
            },
            ...items,
        ]);
        this.totalItemsCount.update((count) => count + 1);

        // A skipped conversion still waits for its poster job, same as a finished one
        if (media.isPosterPending) {
            const contentId = content.contentId;
            this.pendingConversionUuids.update((current) => new Set(current).add(contentId));
            this.onConversionFinished(contentId);
        }

        // A started transcode — register it so the gateway reports back when done
        const conversionUuid = media.conversionUuid;
        if (conversionUuid) {
            this.pendingConversionUuids.update((current) => new Set(current).add(conversionUuid));
            this.socketService.sendVideoConversionUuid(conversionUuid);
        }

        this.loadStats();
    }

    /**
     * @protected
     * @description Shows the success modal with the given title/message.
     * @param title - Success modal heading.
     * @param message - Success modal body message.
     */
    protected showSuccess(title: string, message: string): void {
        this.resultModalType.set('success');
        this.successTitle.set(title);
        this.successMessage.set(message);
        this.showSuccessModal.set(true);
    }

    /** Shows the result modal in its error variant with the given title/message.
     * @param title - Error modal heading.
     * @param message - Error modal body message.
     */
    protected showError(title: string, message: string): void {
        this.resultModalType.set('error');
        this.successTitle.set(title);
        this.successMessage.set(message);
        this.showSuccessModal.set(true);
    }

    /**
     * @protected
     * @description Loads the header stat cards (Contents/Videos/Images) with weekly trend.
     */
    protected loadStats(): void {
        if (USE_DUMMY_DATA) {
            this.stats.set(DUMMY_STATS);
            this.weeklyStats.set(DUMMY_WEEKLY_STATS);
            this.isStatsLoading.set(false);
            this.hasLoadedStats.set(true);
            return;
        }

        this.isStatsLoading.set(true);
        this.channelLibraryService
            .getContentsStats()
            .pipe(
                finalize(() => this.hasLoadedStats.set(true)),
                catchError((error: unknown) => {
                    Logger.error('ChannelLibrary', 'error fetching contents stats', error);
                    this.isStatsLoading.set(false);
                    return EMPTY;
                }),
            )
            .subscribe((res) => {
                const data = res.data;
                this.stats.set({
                    contents: data.totalContents.overall,
                    videos: data.totalVideos.overall,
                    images: data.totalImages.overall,
                });
                this.weeklyStats.set({
                    contents: mapWeekStatToWeeklyMetric(data.totalContents),
                    videos: mapWeekStatToWeeklyMetric(data.totalVideos),
                    images: mapWeekStatToWeeklyMetric(data.totalImages),
                });
                this.isStatsLoading.set(false);
            });
    }

    /**
     * @protected
     * @description Loads the paginated/filtered/searched content list for the main grid.
     * @param append - When `true`, appends results to {@link mediaItems} instead of replacing them.
     */
    protected loadContents(append: boolean): void {
        if (USE_DUMMY_DATA) {
            this.loadDummyContents(append);
            return;
        }

        // A newer sort/filter/search supersedes whatever is still in flight
        this.contentsRequest?.unsubscribe();
        this.isLoading.set(!append);
        this.isLoadingMore.set(append);
        this.loadError.set('');

        const filters: Record<string, FilterOperator> = {};
        const trimmedSearch = this.searchQuery().trim();
        if (trimmedSearch.length >= 3) {
            filters['title'] = { _ilike: trimmedSearch };
        }
        if (this.selectedMediaType() !== 'all') {
            filters['fileType'] = {
                _in: getFileTypes(this.selectedMediaType() === 'image' ? 'images' : 'videos'),
            };
        }

        const params: BaseQueryParams = {
            page: this.currentPage,
            limit: PaginationLimit.XLARGE,
            sortBy: this.sort().field === 'name' ? 'title' : 'createdAt',
            sortOrder: this.sort().direction,
            filters,
        };

        this.contentsRequest = this.channelLibraryService
            .getContents(params)
            .pipe(
                append ? identity : withMinimumDuration(GALLERY_RELOAD_MIN_LOADING_MS),
                catchError((error: unknown) => {
                    Logger.error('ChannelLibrary', 'error fetching contents', error);
                    this.loadError.set(getLoadErrorMessage(error));
                    this.isLoading.set(false);
                    this.isLoadingMore.set(false);
                    return EMPTY;
                }),
                takeUntilDestroyed(this.destroyRef),
            )
            .subscribe((res) => {
                const mapped = res.data.map((content) =>
                    mapApiContentToUiItem(content, this.recentlyConvertedIds),
                );
                this.mediaItems.update((items) => (append ? [...items, ...mapped] : mapped));
                this.totalItemsCount.set(res.meta.pagination.totalCount);
                this.hasMoreItems.set(res.meta.pagination.hasNextPage);
                this.isLoading.set(false);
                this.isLoadingMore.set(false);
                this.loadTailIfSmall();
            });
    }

    /**
     * @protected
     * @description Simulates {@link loadContents} over {@link DUMMY_MEDIA_ITEMS} — applies the
     * same search/media-type filter/sort/pagination locally, in place of the real API call.
     * @param append - When `true`, appends results to {@link mediaItems} instead of replacing them.
     */
    protected loadDummyContents(append: boolean): void {
        if (append) {
            this.isLoadingMore.set(true);
        } else {
            this.isLoading.set(true);
        }
        this.loadError.set('');

        const trimmedSearch = this.searchQuery().trim().toLowerCase();
        let filtered = DUMMY_MEDIA_ITEMS.filter((item) => {
            const matchesSearch =
                trimmedSearch.length < 3 || item.title.toLowerCase().includes(trimmedSearch);
            const matchesType =
                this.selectedMediaType() === 'all' || item.mediaType === this.selectedMediaType();
            return matchesSearch && matchesType;
        });
        const { field, direction } = this.sort();
        filtered =
            field === 'name'
                ? [...filtered].sort(
                      (a, b) => a.title.localeCompare(b.title) * (direction === 'asc' ? 1 : -1),
                  )
                : direction === 'asc'
                  ? filtered
                  : [...filtered].reverse();

        const start = (this.currentPage - 1) * PaginationLimit.XLARGE;
        const page = filtered.slice(start, start + PaginationLimit.XLARGE);

        this.mediaItems.set(append ? [...this.mediaItems(), ...page] : page);
        this.totalItemsCount.set(filtered.length);
        this.hasMoreItems.set(start + PaginationLimit.XLARGE < filtered.length);
        this.isLoading.set(false);
        this.isLoadingMore.set(false);
        this.loadTailIfSmall();
    }

    /**
     * @protected
     * @description Checks whether the current edit-name value duplicates another content item.
     * @param name - The candidate content name.
     */
    protected checkDuplicateContentName(name: string): void {
        const trimmed = name.trim();
        if (!trimmed || trimmed === this.editingItem?.title) {
            this.shouldShowContentNameDuplicateError.set(false);
            this.showEditNameValidation.set(false);
            return;
        }

        this.showEditNameValidation.set(true);

        if (USE_DUMMY_DATA) {
            this.isLoadingTitles.set(false);
            this.shouldShowContentNameDuplicateError.set(
                this.mediaItems().some(
                    (item) => item.title === trimmed && item.id !== this.editingItem?.id,
                ),
            );
            return;
        }

        this.isLoadingTitles.set(true);
        this.channelLibraryService
            .getContents({ filters: { title: { _eq: trimmed } }, limit: 1 })
            .pipe(catchError(() => EMPTY))
            .subscribe((res) => {
                this.isLoadingTitles.set(false);
                this.shouldShowContentNameDuplicateError.set(
                    res.data.length > 0 && res.data[0].contentId !== this.editingItem?.id,
                );
            });
    }
}
