/** Angular Imports */
import {
    CdkDrag,
    CdkDragDrop,
    CdkDragHandle,
    CdkDropList,
    moveItemInArray,
} from '@angular/cdk/drag-drop';
import { CdkScrollable } from '@angular/cdk/scrolling';
import { DatePipe, isPlatformBrowser, NgTemplateOutlet } from '@angular/common';
import {
    afterNextRender,
    Component,
    computed,
    DestroyRef,
    effect,
    ElementRef,
    inject,
    Injector,
    linkedSignal,
    OnInit,
    output,
    PLATFORM_ID,
    Signal,
    signal,
    untracked,
    viewChild,
} from '@angular/core';
import { takeUntilDestroyed, toObservable, toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router } from '@angular/router';

/** Third Party Imports */
import {
    Button,
    Popover,
    Skeleton,
    ThumbnailItem,
    ThumbnailItemComponent,
    ToggleButton,
} from '@ntv360/component-pantry';
import {
    catchError,
    combineLatest,
    debounceTime,
    distinctUntilChanged,
    EMPTY,
    finalize,
    forkJoin,
    map,
    Observable,
    of,
    shareReplay,
    switchMap,
    take,
} from 'rxjs';

/** Core Imports */
import { ChannelLibraryService, ChannelService, CollectionService } from '@core';
import { ChannelQueryParams } from '@core/services/channels/channel.interfaces';
import {
    CollectionChannelOrder,
    CollectionChannelWrapper,
    CollectionDetails,
    UpdateCollectionRequest,
} from '@core/services/channels/collection.interfaces';
import { EnvironmentService } from '@core/services/environment/environment.service';
import { ApiGetAllResponse } from '@core/services/interfaces';
import { UsersService } from '@core/services/users/users.service';

/** Shared Imports */
import { AddChannelsModalComponent, EmptyComponent, SearchbarComponent } from '@shared/components';
import { enrichThumbnailItemForGallery } from '@shared/components/channel-gallery/channel-gallery.utils';
import {
    FilterDropdownComponent,
    FilterOption,
} from '@shared/components/filter-dropdown/filter-dropdown.component';
import { ConfirmationModalComponent } from '@shared/components/modals/confirmation-modal/confirmation-modal.component';
import { SVG_ICONS } from '@shared/constants';
import {
    escapeHtml,
    fetchAllBatch,
    getContentType,
    getFilterChipBackground,
    getFilterChipColor,
    Logger,
    toMediaThumbnailUrl,
    withLoading,
} from '@shared/utils';

/** Local Imports */
import { GenreObject } from '@features/channels/components/channel/channels-list/channels-list.interfaces';
import { mapChannelsToGalleryItems } from '@features/channels/utils';
import {
    ACCENT_OUTLINE_COLOR,
    CHANNEL_NAME_FIELD,
    CHANNEL_REMOVED_TITLE,
    CHANNEL_SEARCH_SORT_BY,
    CHANNELS_PER_ROW_PAGE,
    COLLECTION_CARD_SKELETONS,
    COLLECTION_DELETED_TITLE,
    COLLECTION_DETAIL_ROW_SKELETONS,
    COLLECTION_DRAG_AUTO_SCROLL_STEP,
    COLLECTION_ID_QUERY_PARAM,
    COLLECTION_NAME_FIELD,
    COLLECTION_ROW_SKELETONS,
    COLLECTION_SKELETON_BARS,
    COLLECTION_SKELETON_MAX_ROWS,
    COLLECTION_UPDATED_TITLE,
    COLLECTIONS_PER_PAGE,
    COLLECTIONS_SORT_BY,
    COLLECTIONS_TABLE_COLUMNS,
    COLLECTIONS_TABLE_SKELETON_CELLS,
    DELETE_CONFIRM_COLOR,
    DETAIL_ACTION_SKELETONS,
    DETAIL_CHANNELS_PAGE_SIZE,
    DETAIL_SEARCH_DEBOUNCE_MS,
    GENRE_POPOVER_GAP_PX,
    GENRE_POPOVER_HIDE_DELAY_MS,
    GENRE_POPOVER_MARGIN_PX,
    GENRE_POPOVER_MAX_HEIGHT_PX,
    GENRE_POPOVER_WIDTH_PX,
    HERO_IMAGE_DURATION_MS,
    HERO_MAX_CONTENTS,
    HERO_REORDER_CONFIRM_MESSAGE,
    HERO_REORDER_CONFIRM_TITLE,
    HERO_REORDER_ERROR_TITLE,
    HERO_REORDER_SAVE_ERROR,
    HERO_REORDERED_MESSAGE,
    HERO_REORDERED_TITLE,
    HERO_SAVE_ERROR,
    HERO_SAVE_ERROR_TITLE,
    HERO_SAVED_MESSAGE,
    HERO_THUMBNAIL_WIDTH,
    HERO_VISIBLE_COUNT,
    NEUTRAL_BUTTON_COLOR,
    NEUTRAL_BUTTON_TEXT_COLOR,
    ROW_MOVE_DURATION_MS,
    SCROLL_COLLAPSE_OFFSET,
    SECONDARY_OUTLINE_COLOR,
    VIEW_OPTIONS,
    VISIBILITY_FILTER_CHIP_GROUP,
    VISIBILITY_FILTER_OPTIONS,
} from './collections.constants';
import {
    CollectionDetailStat,
    CollectionsChannelMove,
    CollectionsGenrePopover,
    CollectionsSkeletonBar,
    CollectionsSkeletonBars,
    CollectionsSuccessModal,
    CollectionsTableColumn,
    CollectionsTableSkeletonCell,
    CollectionsViewMode,
    CollectionsViewOption,
    CollectionVisibilityFilter,
    UICollection,
    UICollectionChannel,
    UIHeroContent,
} from './collections.interfaces';
import {
    applyCollectionEdit,
    formatHeroDuration,
    isCreatorIdLookup,
    isHeroContentVisible,
    sanitizePositionInput,
    toCollectionChannel,
    toCollectionChannelRows,
    toCollectionListResponse,
    toGenreList,
    toUserDisplayName,
} from './collections.utils';
import {
    ChannelOverviewComponent,
    EditCollectionModalComponent,
    EditHeroModalComponent,
    ShowcasePreviewModalComponent,
} from './components';

/**
 * Collections tab of `/channels`: the hero contents strip, the collection rows with their
 * channel carousels, and the details panel.
 */
@Component({
    selector: 'app-collections',
    standalone: true,
    imports: [
        AddChannelsModalComponent,
        Button,
        CdkDrag,
        CdkDragHandle,
        CdkDropList,
        CdkScrollable,
        ChannelOverviewComponent,
        ConfirmationModalComponent,
        DatePipe,
        EditCollectionModalComponent,
        EditHeroModalComponent,
        EmptyComponent,
        NgTemplateOutlet,
        FilterDropdownComponent,
        SearchbarComponent,
        ShowcasePreviewModalComponent,
        Skeleton,
        ThumbnailItemComponent,
        ToggleButton,
    ],
    templateUrl: './collections.component.html',
    styleUrl: './collections.component.scss',
})
export class CollectionsComponent implements OnInit {
    /** Collections API — list, visibility, delete, channel add/reorder */
    private collectionService = inject(CollectionService);

    /** Channels API — the genre lookup for the channel cards */
    private channelService = inject(ChannelService);

    /** Channel Library API — loads, saves and reorders the hero contents */
    private channelLibraryService = inject(ChannelLibraryService);

    /** The collections "Filter by" dropdown, closed on scroll */
    private collectionsFilter = viewChild<FilterDropdownComponent>('collectionsFilter');

    /** Teardown for every subscription */
    private destroyRef = inject(DestroyRef);

    /** Platform id, so the hero timer only runs in the browser */
    private platformId = inject(PLATFORM_ID);

    /** Router for channel links and the selection query param */
    private router = inject(Router);

    /** Current route, the base for the selection query param */
    private route = inject(ActivatedRoute);

    /** Runtime config — the showcase URL the Preview modal frames */
    private environmentService = inject(EnvironmentService);

    /** Users API — resolves each collection's `createdBy` id to a name */
    private usersService = inject(UsersService);

    /** Host element, to measure grid rows for the reorder slide */
    private host: ElementRef<HTMLElement> = inject(ElementRef);

    /** Injector for `afterNextRender` outside the constructor */
    private injector = inject(Injector);

    /**
     * Emits `true` once the tab scrolls down past {@link SCROLL_COLLAPSE_OFFSET} and `false` when
     * it's back at the top, so the page can fold its title and tab bar away.
     */
    public scrolledChange = output<boolean>();

    /** Last state sent through {@link scrolledChange}, so each change emits once */
    private isScrolled = false;

    /** Creator names resolved through the users endpoint, keyed by user id */
    private creatorNames = signal<Record<string, string>>({});

    /** Creator ids already looked up (or in flight), so each is fetched once */
    private requestedCreatorIds = new Set<string>();

    /** Whether the Hero Contents showcase preview modal is open */
    public showShowcasePreview = signal<boolean>(false);

    /** Whether the Edit Hero modal is open */
    public showEditHero = signal<boolean>(false);

    /** Whether the Edit Hero save is in flight */
    public isSavingHero = signal<boolean>(false);

    /** Showcase URL framed by the preview modal; empty until it is opened */
    public showcaseUrl = signal<string>('');

    /** Sprite-based icon ids */
    public svgIcons: typeof SVG_ICONS = SVG_ICONS;

    /** Relative path to the SVG sprite asset */
    public spritePath: string = 'assets/icons/icons-sprite.svg';

    /** Fill of the delete confirmation's Delete button */
    public deleteConfirmColor: string = DELETE_CONFIRM_COLOR;

    /** Slate outline of the secondary (outlined) buttons */
    public secondaryOutlineColor: string = SECONDARY_OUTLINE_COLOR;

    /** Accent outline of the details panel's Reorder / Edit */
    public accentOutlineColor: string = ACCENT_OUTLINE_COLOR;

    /** Grey fill of the neutral buttons (reorder Cancel, disabled hero Edit) */
    public neutralButtonColor: string = NEUTRAL_BUTTON_COLOR;

    /** Label colour of the neutral reorder Cancel */
    public neutralButtonTextColor: string = NEUTRAL_BUTTON_TEXT_COLOR;

    /** Grid / list view toggle segments */
    public viewOptions: CollectionsViewOption[] = VIEW_OPTIONS;

    /** List-view table columns */
    public tableColumns: CollectionsTableColumn[] = COLLECTIONS_TABLE_COLUMNS;

    /** One skeleton table row's cells */
    public tableSkeletonCells: CollectionsTableSkeletonCell[] = COLLECTIONS_TABLE_SKELETON_CELLS;

    /** Details skeleton header actions */
    public detailActionSkeletons: CollectionsSkeletonBar[] = DETAIL_ACTION_SKELETONS;

    /** Sibling skeleton bars per loading placeholder, rendered by the `#skeletonBars` template */
    public skeletonBarSets: CollectionsSkeletonBars = COLLECTION_SKELETON_BARS;

    /** Skeleton cards shown inside each loading row */
    public cardSkeletons: number[] = COLLECTION_CARD_SKELETONS;

    /** Hero contents in carousel order */
    public heroContents = signal<UIHeroContent[]>([]);

    /** Whether hero contents are loading */
    public isHeroLoading = signal<boolean>(false);

    /** Index (within {@link heroTiles}) of the tile currently expanded and playing */
    public featuredHeroIndex = signal<number>(0);

    /** How far the featured hero video has played, from 0 to 1 — fills its row's progress bar */
    public heroVideoProgress = signal<number>(0);

    /** Hero tiles in their fixed API order, capped at {@link HERO_VISIBLE_COUNT} */
    public heroTiles = computed<UIHeroContent[]>(() =>
        this.heroContents().slice(0, HERO_VISIBLE_COUNT),
    );

    /** Number of contents the hero endpoints take — Reorder needs a full hero */
    public heroMaxContents: number = HERO_MAX_CONTENTS;

    /** Whether the hero strip is in drag-to-reorder mode; pauses the carousel */
    public isReorderingHero = signal<boolean>(false);

    /** Whether the hero order save is in flight */
    public isSavingHeroOrder = signal<boolean>(false);

    /** Whether the save-new-order confirmation modal is open */
    public showHeroOrderConfirm = signal<boolean>(false);

    /** Title of the save-new-order confirmation modal */
    public heroOrderConfirmTitle: string = HERO_REORDER_CONFIRM_TITLE;

    /** Message of the save-new-order confirmation modal */
    public heroOrderConfirmMessage: string = HERO_REORDER_CONFIRM_MESSAGE;

    /** Copy of the hero error modal (Edit Hero save or reorder), or `null` while it's closed */
    public heroError = signal<CollectionsSuccessModal | null>(null);

    /** Working tile order while reordering; committed by {@link finishHeroReorder} */
    public heroReorderDraft = signal<UIHeroContent[]>([]);

    /** The expanded tile, or `undefined` while there are no hero contents */
    public featuredHero = computed<UIHeroContent | undefined>(
        () => this.heroTiles()[this.featuredHeroIndex()],
    );

    /** Rows of the slide list: the dragged draft while reordering, else the tiles in order */
    public heroRows = computed<UIHeroContent[]>(() =>
        this.isReorderingHero() ? this.heroReorderDraft() : this.heroTiles(),
    );

    /** One entry per free slide, drawn as an "Add slide" row */
    public heroEmptySlots = computed<number[]>(() =>
        Array.from(
            { length: Math.max(0, HERO_MAX_CONTENTS - this.heroTiles().length) },
            (_, i) => i,
        ),
    );

    /** Placeholder rows shown beside the slide while the hero loads */
    public readonly heroSkeletonRows: number[] = [1, 2, 3, 4, 5];

    /** How long a still image holds before the next slide, in ms — drives the progress bar */
    public readonly heroImageDurationMs: number = HERO_IMAGE_DURATION_MS;

    /** Collection rows loaded so far (search and visibility filter applied), with their channels */
    private allCollections = signal<UICollection[]>([]);

    /** Collection rows on screen — every page loaded so far */
    public collections: Signal<UICollection[]> = this.allCollections.asReadonly();

    /**
     * Pages of {@link COLLECTIONS_PER_PAGE} rows loaded so far. Back to 1 whenever the search or
     * Filter by selection changes; "Show More" adds one, and a refresh reloads that many.
     */
    private collectionsPage = linkedSignal<unknown[], number>({
        source: () => [this.searchTerm(), this.visibilityFilter()],
        computation: () => 1,
    });

    /** Whether the API has rows past the loaded pages (`pagination.hasNextPage`) */
    public hasMoreCollections = signal<boolean>(false);

    /** Whether a "Show More" page request is in flight */
    public isLoadingMoreCollections = signal<boolean>(false);

    /** Rows matching the current search and filter (`pagination.totalCount`), for the pagination footer */
    public matchingCollections = signal<number>(0);

    /** Whether list view is loading the pages not on screen yet — a reorder needs every collection */
    public isPreparingReorder = signal<boolean>(false);

    /** Total collections from the list's `pagination.totalCount`, for the "All collections (N)" label and the Edit Collection Position options */
    public totalCollections = signal<number>(0);

    /** Whether the collection list is loading */
    public isLoading = signal<boolean>(false);

    /** Search term from the collections searchbar */
    public searchTerm = signal<string>('');

    /** Whether the collection search request is in flight */
    public isSearchingCollections = signal<boolean>(false);

    /** Whether a Filter by change is reloading the list */
    public isFiltering = signal<boolean>(false);

    /**
     * Whether the list shows its skeleton — first load, a filter change, or a search running.
     * Refreshes after a save keep the rows on screen instead.
     */
    public isListLoading = computed<boolean>(
        () =>
            (this.isLoading() && this.allCollections().length === 0) ||
            this.isFiltering() ||
            this.isSearchingCollections(),
    );

    /**
     * Skeleton rows to draw — as many as are on screen now (so the list doesn't jump), the
     * default count on first load, capped at {@link COLLECTION_SKELETON_MAX_ROWS}.
     */
    public skeletonRows = computed<number[]>(() => {
        // Re-counted each time loading starts, while the old rows are still the ones on screen.
        this.isListLoading();
        const visible: number = untracked(() => this.collections().length);
        const count: number = Math.min(
            visible > 0 ? visible : COLLECTION_ROW_SKELETONS.length,
            COLLECTION_SKELETON_MAX_ROWS,
        );
        return Array.from({ length: count }, (_, index) => index);
    });

    /** `isVisible` values checked in the Filter by dropdown */
    public visibilityFilter = signal<boolean[]>([]);

    /** Grid shows each row's channel carousel; list collapses every row to its header */
    public viewMode = signal<CollectionsViewMode>('grid');

    /**
     * Row currently selected for the details panel.
     *
     * @remarks
     * Read from the `collectionId` query param so a selection survives a reload and can be
     * deep-linked. The Channels shell clears that param when the user switches back to the
     * Channel tab.
     */
    public selectedCollectionId: Signal<string | null> = toSignal(
        this.route.queryParamMap.pipe(map((params) => params.get(COLLECTION_ID_QUERY_PARAM))),
        { initialValue: null },
    );

    /**
     * Row drawn as selected — the selected collection, unless a channel's overview has taken
     * over the details panel; then the collection that channel was clicked from.
     */
    public highlightedCollectionId = computed<string | null>(() =>
        this.overviewChannel() ? this.overviewCollectionId() : this.selectedCollectionId(),
    );

    /** The collection shown in the details panel, or `null` when none is selected */
    public selectedCollection = linkedSignal<
        { id: string | null; rows: UICollection[] },
        UICollection | null
    >({
        source: () => ({ id: this.selectedCollectionId(), rows: this.allCollections() }),
        computation: ({ id, rows }, previous) => {
            if (!id) return null;
            // A search or filter that drops the row from the list keeps its last copy on screen.
            const kept: UICollection | null = previous?.value?.id === id ? previous.value : null;
            return rows.find((row) => row.id === id) ?? kept;
        },
    });

    /**
     * Whether the details panel shows its skeleton — a collection is selected (e.g. from a
     * deep link) but the list it lives in hasn't loaded yet.
     */
    public isDetailLoading = computed<boolean>(
        () => !!this.selectedCollectionId() && !this.selectedCollection() && this.isLoading(),
    );

    /** Placeholder channel rows in the details skeleton */
    public detailRowSkeletons: number[] = COLLECTION_DETAIL_ROW_SKELETONS;

    /** Ids of the selected collection's channels, kept out of the Add Channels picker */
    public selectedChannelIds = computed<string[]>(
        () => this.selectedCollection()?.channels.map((channel) => channel.id) ?? [],
    );

    /** Whether the Add Channels modal is open */
    public showAddChannels = signal<boolean>(false);

    /** Whether the add-channels request is in flight */
    public isAddingChannels = signal<boolean>(false);

    /**
     * Title and message of the success modal, or `null` while it's closed. Both are bound
     * through the modal's `innerHTML`, so collection names are escaped before going in.
     */
    public successModal = signal<CollectionsSuccessModal | null>(null);

    /** Whether the details panel's channel list is in drag-to-reorder mode */
    public isReorderingChannels = signal<boolean>(false);

    /** Working order while reordering; committed by {@link saveChannelOrder} */
    public reorderDraft = signal<UICollectionChannel[]>([]);

    /** Whether the draft differs from the saved order; Save Order stays disabled until it does */
    public hasChannelOrderChanged = computed<boolean>(() => {
        const saved: UICollectionChannel[] = this.selectedCollection()?.channels ?? [];
        const draft: UICollectionChannel[] = this.reorderDraft();
        return (
            draft.length !== saved.length ||
            draft.some((channel, index) => channel.id !== saved[index]?.id)
        );
    });

    /** Whether the reorder request is in flight */
    public isSavingOrder = signal<boolean>(false);

    /** Channel move awaiting confirmation, or `null` while the Move Channel modal is closed */
    public pendingChannelMove = signal<CollectionsChannelMove | null>(null);

    /** Body of the Move Channel modal; bound through `innerHTML`, so the name is escaped */
    public channelMoveMessage = computed<string>(() => {
        const move: CollectionsChannelMove | null = this.pendingChannelMove();
        return move ? `Move ‘${escapeHtml(move.channelName)}’ to position ${move.position}?` : '';
    });

    /** Draft order before the pending move — restored when the move is cancelled */
    private orderBeforeChannelMove: UICollectionChannel[] = [];

    /** Ids of channels the user moved (confirmed) this reorder session — the only ones saved */
    private movedChannelIds = new Set<string>();

    /** Rows the details list renders — the draft while reordering, else the searched channels */
    public visibleDetailChannels = computed<UICollectionChannel[]>(() =>
        this.isReorderingChannels() ? this.reorderDraft() : this.detailChannels(),
    );

    /** Totals strip of the details panel */
    public detailStats = computed<CollectionDetailStat[]>(() => {
        const collection: UICollection | null = this.selectedCollection();
        if (!collection) return [];
        return [
            { label: 'Total Channels', iconKey: SVG_ICONS.globe, value: collection.totalChannels },
            {
                label: 'Total Contents',
                iconKey: SVG_ICONS.gridViewGlyph,
                value: collection.totalContents,
            },
        ];
    });

    /** Term typed into the details panel's "Search Channels" box */
    public detailSearchTerm = signal<string>('');

    /**
     * Channels matching {@link detailSearchTerm}, from `GET /api/collections/:id/channels`;
     * `null` while no search is active
     */
    public detailSearchResults = signal<UICollectionChannel[] | null>(null);

    /** Bumped to re-run an active channel search, e.g. after channels are added */
    private detailSearchRefresh = signal<number>(0);

    /** Whether the channel search request is in flight */
    public isDetailSearching = signal<boolean>(false);

    /** Zero-based page of the details panel's channel list; each "Show More" adds one */
    public detailPage = signal<number>(0);

    /**
     * The selected collection's channels loaded so far — the row cache once a page past the
     * list response has been fetched (shared with the row carousel), else the embedded ones.
     */
    private detailLoadedChannels = computed<UICollectionChannel[]>(() => {
        const collection: UICollection | null = this.selectedCollection();
        if (!collection) return [];
        return this.rowChannels()[collection.id] ?? collection.channels;
    });

    /** Channel count of the selected collection — `totalChannels`, or more if more arrived */
    public detailTotalChannels = computed<number>(() =>
        Math.max(this.selectedCollection()?.totalChannels ?? 0, this.detailLoadedChannels().length),
    );

    /** The selected collection's revealed channels, or the API's matches while searching */
    public detailChannels = computed<UICollectionChannel[]>(() => {
        const results: UICollectionChannel[] | null = this.detailSearchResults();
        if (this.detailSearchTerm().trim() && results) return results;
        // A page that failed to load leaves gaps; show what arrived rather than holes.
        return this.detailLoadedChannels()
            .slice(0, (this.detailPage() + 1) * DETAIL_CHANNELS_PAGE_SIZE)
            .filter((channel): channel is UICollectionChannel => !!channel);
    });

    /**
     * Whether the details channel list shows its pagination footer — hidden while searching or
     * reordering
     */
    public showDetailPagination = computed<boolean>(
        () =>
            !this.detailSearchTerm().trim() &&
            !this.isReorderingChannels() &&
            this.detailChannels().length > 0,
    );

    /** Whether the selected collection has channels past the revealed ones */
    public hasMoreDetailChannels = computed<boolean>(
        () => this.detailChannels().length < this.detailTotalChannels(),
    );

    /** Whether the selected collection's next page of channels is being fetched */
    public isLoadingMoreDetailChannels = computed<boolean>(() => {
        const id: string | null = this.selectedCollection()?.id ?? null;
        return !!id && this.rowLoadingIds().has(id);
    });

    /**
     * Whether the list could be reordered: no search or filter narrowing it (the save sends the
     * whole ordering, which a partial list can't express) and more than one collection.
     */
    public canReorderCollections = computed<boolean>(
        () =>
            !this.searchTerm() &&
            this.visibilityFilter().length === 0 &&
            !this.isLoading() &&
            this.collections().length > 1,
    );

    /**
     * Whether the order can be edited right now — reorderable, every page loaded, and no save in
     * flight. Gates both the table's drag and the grid's position inputs.
     */
    public canEditCollectionOrder = computed<boolean>(
        () =>
            this.canReorderCollections() &&
            !this.hasMoreCollections() &&
            !this.isPreparingReorder() &&
            !this.isSavingCollectionOrder(),
    );

    /**
     * Whether table rows can be dragged — list view is always draggable, no Reorder button. Only
     * the pages on screen are reordered; "Show More" stays available to bring more rows in.
     */
    public isCollectionDragEnabled = computed<boolean>(
        () =>
            this.viewMode() === 'list' &&
            this.canReorderCollections() &&
            !this.isPreparingReorder() &&
            !this.isSavingCollectionOrder(),
    );

    /**
     * Whether grid view is in position-input reorder mode, entered with its Reorder button;
     * each row header then carries a position number to type into.
     */
    public isGridReorder = signal<boolean>(false);

    /** Why a typed position was rejected, shown in the Invalid Position modal; `null` while closed */
    public positionError = signal<string | null>(null);

    /** Pixels the pane scrolls per frame while a dragged row nears its top or bottom edge */
    public dragAutoScrollStep: number = COLLECTION_DRAG_AUTO_SCROLL_STEP;

    /**
     * Unsaved order dragged in the table; empty while it matches the saved order. Committed by
     * {@link saveCollectionOrder}, dropped by {@link cancelCollectionReorder}.
     */
    public collectionsReorderDraft = signal<UICollection[]>([]);

    /** Whether the list holds an unsaved order — what Save commits */
    public isReorderingCollections = computed<boolean>(
        () => this.collectionsReorderDraft().length > 0,
    );

    /**
     * Whether the order is being edited — grid reorder mode or an unsaved table order. Shows
     * Save / Cancel and locks the view toggle, Filter by and Show toggles.
     */
    public isCollectionOrderEditing = computed<boolean>(
        () => this.isGridReorder() || this.isReorderingCollections(),
    );

    /** Whether the collections reorder request is in flight */
    public isSavingCollectionOrder = signal<boolean>(false);

    /** Rows the list renders (grid and table) — the unsaved order while there is one, else the loaded list */
    public tableCollections = computed<UICollection[]>(() =>
        this.isReorderingCollections() ? this.collectionsReorderDraft() : this.collections(),
    );

    /** Id of the card being dragged in grid reorder mode, or `null` */
    public draggedCardId = signal<string | null>(null);

    /** Whether cards can be dragged: grid reorder mode with every collection loaded */
    public canDragCards = computed<boolean>(
        () => this.isGridReorder() && this.canEditCollectionOrder(),
    );

    /** No tile is ever selected; the pantry tile still needs a set to read */
    public readonly noSelection: Set<string> = new Set<string>();

    /** Tile height, the same token the Channel tab's thumbnails use */
    public readonly tileHeight: string =
        'var(--channels-thumbnail-tile-height, clamp(6.5rem, 9dvh, 10.75rem))';

    /** Tile width: the card's own column */
    public readonly tileWidth: string = '100%';

    /**
     * The pantry tile each collection card draws, by collection id — the tile the Channel tab
     * draws for a channel, with the first channel's picture, "N channels" in the tag, and the
     * running time and content count in the stats row. The running time is only shown when
     * {@link hasRunningTime} says every channel is loaded.
     */
    public collectionTiles = computed<Record<string, ThumbnailItem>>(() => {
        const tiles: Record<string, ThumbnailItem> = {};
        for (const collection of this.tableCollections()) {
            const channelLabel: string = collection.totalChannels === 1 ? 'channel' : 'channels';
            const seconds: number = collection.channels.reduce(
                (sum, channel) => sum + channel.durationSeconds,
                0,
            );
            tiles[collection.id] = enrichThumbnailItemForGallery({
                id: collection.id,
                name: collection.name,
                type: 'image',
                src: collection.channels[0]?.thumbnail ?? '',
                duration: String(seconds),
                totalContents: collection.totalContents,
                showThumbnailInfoTag: true,
                infoTagText: `${collection.totalChannels} ${channelLabel}`,
                infoTagMaxWidth: '120px',
            });
        }
        return tiles;
    });

    /** Ids of rows whose visibility toggle is saving */
    public savingVisibilityIds = signal<Set<string>>(new Set<string>());

    /**
     * Each row's channels once a page beyond the list response has been fetched, by
     * collection id — index-aligned with the collection's channel order. Absent means the
     * embedded channels are all the row has needed so far.
     */
    private rowChannels = signal<Record<string, UICollectionChannel[]>>({});

    /** Ids of rows whose next page of channels is being fetched */
    private rowLoadingIds = signal<Set<string>>(new Set<string>());

    /** Collection queued for deletion; drives the confirmation modal */
    public pendingDelete = signal<UICollection | null>(null);

    /** Whether the delete request is in flight */
    public isDeleting = signal<boolean>(false);

    /** Delete confirmation message naming the collection */
    public deleteMessage = computed<string>(() => {
        const name: string = escapeHtml(this.pendingDelete()?.name ?? '');
        return `Are you sure you want to delete collection ‘${name}’?`;
    });

    /** Channel queued for removal from a collection row; drives the Remove Channel confirmation */
    public pendingChannelRemoval = signal<{
        collection: UICollection;
        channel: UICollectionChannel;
    } | null>(null);

    /** Whether the remove-channel request is in flight */
    public isRemovingChannel = signal<boolean>(false);

    /** Remove Channel confirmation message naming the channel and its collection */
    public removeChannelMessage = computed<string>(() => {
        const pending = this.pendingChannelRemoval();
        if (!pending) return '';
        return (
            `Remove ‘${escapeHtml(pending.channel.name)}’ from ` +
            `‘${escapeHtml(pending.collection.name)}’? The channel itself isn't deleted.`
        );
    });

    /** Collection whose Show toggle was switched off; drives the Hide confirmation */
    public pendingHide = signal<UICollection | null>(null);

    /** Collection whose Show toggle was switched on; drives the Show confirmation */
    public pendingShow = signal<UICollection | null>(null);

    /** Whether a show or hide request is in flight */
    public isSavingVisibility = signal<boolean>(false);

    /** Collection open in the Edit Collection modal */
    public editingCollection = signal<UICollection | null>(null);

    /** Whether the edit request is in flight */
    public isSavingEdit = signal<boolean>(false);

    /** Save failure shown inside the Edit Collection modal */
    public editError = signal<string | null>(null);

    /** Filter by dropdown rows (Figma "Option List"): a flat Shown / Hidden pick */
    public filterOptions = computed<FilterOption[]>(() => {
        const active: boolean[] = this.visibilityFilter();
        return VISIBILITY_FILTER_OPTIONS.map((option) => ({
            id: option.id,
            label: option.label,
            value: option.id,
            checked: active.includes(option.isVisible),
        }));
    });

    /** Picked Filter by row, shown as the active-filter chip; `null` while unfiltered */
    public activeVisibilityFilter = computed<FilterOption | null>(
        () => this.filterOptions().find((option) => option.checked) ?? null,
    );

    /** Group label on the active-filter chip */
    public visibilityChipGroup: string = VISIBILITY_FILTER_CHIP_GROUP;

    /** Active-filter chip label and border colour, from the shared chip palette */
    public visibilityChipColor: string = getFilterChipColor(VISIBILITY_FILTER_CHIP_GROUP);

    /** Active-filter chip background tint, from the shared chip palette */
    public visibilityChipBackground: string = getFilterChipBackground(VISIBILITY_FILTER_CHIP_GROUP);

    /**
     * Channel whose overview fills the details panel, from a card click in a collection row;
     * `null` shows the selected collection instead. Cleared whenever a collection is selected.
     */
    public overviewChannel = signal<UICollectionChannel | null>(null);

    /** Collection the overview channel was clicked from — highlighted while its overview shows */
    public overviewCollectionId = signal<string | null>(null);

    /** The "+N" genres popover, or `null` while closed */
    public genrePopover = signal<CollectionsGenrePopover | null>(null);

    /** Pending close of {@link genrePopover}, cancelled when the pointer reaches it */
    private genrePopoverHideTimer: ReturnType<typeof setTimeout> | null = null;

    /** Bumped to refetch the collection list after a mutation */
    private refreshTrigger = signal<number>(0);

    /** Genre lookup, shared across every collection reload */
    private genres$: Observable<GenreObject[]> = this.channelService.getGenres().pipe(
        map(toGenreList),
        catchError((err: unknown) => {
            Logger.error('CollectionsComponent', 'Failed to load genres:', err);
            return of<GenreObject[]>([]);
        }),
        shareReplay(1),
    );

    constructor() {
        this.initCollectionsStream();
        this.initDetailSearchStream();

        // A featured image holds for HERO_IMAGE_DURATION_MS, then the carousel advances. Videos
        // advance from their `ended` event instead. Re-runs (and restarts the timer) whenever the
        // featured tile changes, including a click on a slim tile.
        effect((onCleanup) => {
            const featured: UIHeroContent | undefined = this.featuredHero();
            const isTimedImage: boolean =
                isPlatformBrowser(this.platformId) &&
                !this.isReorderingHero() &&
                !!featured &&
                !featured.isVideo;
            if (!isTimedImage) return;

            const timer: ReturnType<typeof setTimeout> = setTimeout(
                () => this.advanceHero(),
                HERO_IMAGE_DURATION_MS,
            );
            onCleanup(() => clearTimeout(timer));
        });

        // A new selection starts with an empty channel search (the searchbar itself is
        // re-created per collection in the template).
        effect(() => {
            this.selectedCollectionId();
            untracked(() => {
                this.detailSearchTerm.set('');
                this.detailPage.set(0);
                this.overviewChannel.set(null);
                this.isReorderingChannels.set(false);
                this.reorderDraft.set([]);
            });
        });

        // The list response embeds fewer channels than a details page holds, so a newly
        // selected collection fetches whatever its first page is missing.
        effect(() => {
            const collection: UICollection | null = this.selectedCollection();
            if (!collection) return;
            untracked(() => {
                if (this.rowLoadingIds().has(collection.id) || this.detailPage() > 0) return;
                this.revealDetailPage(collection, 0);
            });
        });

        // Rows the API sent without a creator name get theirs from the users endpoint.
        effect(() => {
            const rows: UICollection[] = [...this.collections(), ...this.tableCollections()];
            const selected: UICollection | null = this.selectedCollection();
            if (selected) rows.push(selected);
            untracked(() => this.resolveCreatorNames(rows));
        });

        // Grid reorder mode types positions across the whole list, so the pages not on screen
        // yet are loaded in. List view keeps its pagination — see saveCollectionOrder.
        effect(() => {
            const needsAll: boolean =
                this.isGridReorder() &&
                this.canReorderCollections() &&
                this.hasMoreCollections() &&
                !this.isPreparingReorder();
            if (needsAll) untracked(() => this.loadAllCollections());
        });
    }

    /**
     * Creator label for a collection — the API's own name, else the one resolved by user id.
     *
     * @param collection - The collection row.
     * @returns The creator's name, or `''` while unknown.
     */
    public creatorName(collection: UICollection): string {
        if (collection.createdByName) return collection.createdByName;
        const createdBy: string = collection.createdBy.trim();
        if (!isCreatorIdLookup(createdBy)) return createdBy;
        return this.creatorNames()[createdBy] ?? '';
    }

    /**
     * Handles the tab's own scroll: closes the floating panels and reports whether the tab has
     * left its top. Collapses past {@link SCROLL_COLLAPSE_OFFSET} but only expands again at the
     * very top — folding the header grows this scroller, which can pull `scrollTop` back a few
     * pixels, and a single threshold would bounce between the two states.
     *
     * @param event - The scroll event of `.collections`.
     */
    public onCollectionsScroll(event: Event): void {
        this.closeFloatingPanels();

        const top: number = (event.target as HTMLElement).scrollTop;
        const next: boolean = this.isScrolled ? top > 0 : top > SCROLL_COLLAPSE_OFFSET;
        if (next === this.isScrolled) return;

        this.isScrolled = next;
        this.scrolledChange.emit(next);
    }

    /** Loads the hero contents. */
    public ngOnInit(): void {
        this.loadHeroContents();
    }

    /**
     * Applies the debounced searchbar term, reloading the list filtered by name. An unsaved
     * order is dropped first — the searched list is a partial one, which it can't be saved from.
     *
     * @param term - The search term emitted by `app-searchbar`.
     */
    public onSearch(term: string): void {
        const next: string = term.trim();
        if (next === this.searchTerm()) return;
        this.collectionsReorderDraft.set([]);
        this.isGridReorder.set(false);
        this.isSearchingCollections.set(true);
        this.searchTerm.set(next);
    }

    /**
     * Applies the Shown / Hidden pick from the Filter by dropdown; an empty value (the trigger's
     * clear button) drops it, and the list reloads. The dropdown is disabled while an unsaved
     * order is pending.
     *
     * @param value - The picked option's id, or `''` when cleared.
     */
    public onFilterChange(value: string): void {
        const option: CollectionVisibilityFilter | undefined = VISIBILITY_FILTER_OPTIONS.find(
            (o) => o.id === value,
        );
        const next: boolean[] = option ? [option.isVisible] : [];

        this.isFiltering.set(true);
        this.visibilityFilter.set(next);
    }

    /**
     * Switches between the carousel grid and the list table. Locked while the table holds an
     * unsaved order, so it isn't lost by leaving.
     *
     * @param mode - The view to show.
     */
    public setViewMode(mode: CollectionsViewMode): void {
        if (this.isCollectionOrderEditing()) return;
        this.viewMode.set(mode);
    }

    /**
     * Whether a collection's running time can be shown: the list reply embeds only the first
     * page of channels, so the sum is only right when every channel is loaded.
     *
     * @param collection - The collection.
     * @returns True when every channel of the collection is loaded.
     */
    public hasRunningTime(collection: UICollection): boolean {
        return collection.channels.length >= collection.totalChannels;
    }

    /**
     * Opens Edit Collection from a tile's pencil.
     *
     * @param item - The tile whose edit button was clicked.
     */
    public onTileEdit(item: ThumbnailItem): void {
        const collection: UICollection | undefined = this.collections().find(
            (row) => row.id === item.id,
        );
        if (collection) this.requestEdit(collection);
    }

    /**
     * Opens the delete confirmation from a tile's trash.
     *
     * @param item - The tile whose delete button was clicked.
     */
    public onTileDelete(item: ThumbnailItem): void {
        const collection: UICollection | undefined = this.collections().find(
            (row) => row.id === item.id,
        );
        if (collection) this.requestDelete(collection);
    }

    /**
     * Selects a collection for the details panel. Clicking the selected one again clears the
     * selection.
     *
     * @param id - The collection id.
     */
    public selectCollection(id: string): void {
        // From a channel overview, the selected collection's header just returns to its overview.
        if (this.overviewChannel()) {
            this.overviewChannel.set(null);
            if (this.selectedCollectionId() === id) return;
        }

        if (this.selectedCollectionId() !== id) {
            this.setSelectedCollection(id);
            return;
        }

        this.setSelectedCollection(null);
    }

    /**
     * Appends the picked channels to the selected collection, after its current ones, then
     * reloads the list so the row and the details panel pick them up.
     *
     * @param channelIds - Channels picked in the Add Channels modal, in pick order.
     */
    public onAddChannels(channelIds: string[]): void {
        const collection: UICollection | null = this.selectedCollection();
        if (!collection || channelIds.length === 0) return;

        this.collectionService
            .addChannelsToCollection(collection.id, channelIds, collection.channels.length)
            .pipe(
                withLoading(this.isAddingChannels),
                catchError((err: unknown) => {
                    Logger.error('CollectionsComponent', 'Failed to add channels:', err);
                    return EMPTY;
                }),
                takeUntilDestroyed(this.destroyRef),
            )
            .subscribe(() => {
                this.showAddChannels.set(false);
                this.successModal.set({
                    title: COLLECTION_UPDATED_TITLE,
                    message: `Added Channel successfully in ‘${escapeHtml(collection.name)}’.`,
                });
                this.refreshTrigger.update((n) => n + 1);
                // An active search re-runs so newly added matches join its results.
                if (this.detailSearchTerm().trim()) this.detailSearchRefresh.update((n) => n + 1);
            });
    }

    /**
     * Fetches the next page of collections and appends it to the list — and to the unsaved
     * table order, when there is one, so the new rows can be dragged too.
     */
    public showMoreCollections(): void {
        const isBusy: boolean = this.isLoadingMoreCollections() || this.isSavingCollectionOrder();
        if (!this.hasMoreCollections() || isBusy) return;

        const nextPage: number = this.collectionsPage() + 1;
        combineLatest([
            this.collectionService.getAllCollections({
                ...this.collectionListParams(),
                page: nextPage,
                limit: COLLECTIONS_PER_PAGE,
            }),
            this.genres$,
        ])
            .pipe(
                take(1),
                withLoading(this.isLoadingMoreCollections),
                catchError((err: unknown) => {
                    Logger.error('CollectionsComponent', 'Failed to load more collections:', err);
                    return EMPTY;
                }),
                takeUntilDestroyed(this.destroyRef),
            )
            .subscribe(([response, genres]) => {
                const list: ApiGetAllResponse<CollectionDetails> =
                    toCollectionListResponse(response);
                const loaded: Set<string> = new Set(this.allCollections().map((row) => row.id));
                const added: UICollection[] = list.data
                    .filter((collection) => !loaded.has(collection.collectionId))
                    .map((collection) => this.mapCollection(collection, genres));

                this.allCollections.update((rows) => [...rows, ...added]);
                if (this.isReorderingCollections())
                    this.collectionsReorderDraft.update((rows) => [...rows, ...added]);
                this.collectionsPage.set(nextPage);
                this.hasMoreCollections.set(!!list.meta?.pagination?.hasNextPage);
            });
    }

    /**
     * Loads every page of the list in one go, so list view can be dragged — a reorder sends the
     * whole ordering. Runs from the effect in the constructor whenever list view is reorderable
     * but pages are still missing.
     */
    private loadAllCollections(): void {
        combineLatest([
            fetchAllBatch<CollectionDetails, ChannelQueryParams>(
                (params) =>
                    this.collectionService
                        .getAllCollections(params)
                        .pipe(map(toCollectionListResponse)),
                this.collectionListParams(),
            ),
            this.genres$,
        ])
            .pipe(
                take(1),
                withLoading(this.isPreparingReorder),
                catchError((err: unknown) => {
                    Logger.error(
                        'CollectionsComponent',
                        'Failed to load every collection for reorder:',
                        err,
                    );
                    return EMPTY;
                }),
                takeUntilDestroyed(this.destroyRef),
            )
            .subscribe(([collections, genres]) => {
                const rows: UICollection[] = collections.map((collection) =>
                    this.mapCollection(collection, genres),
                );
                this.allCollections.set(rows);
                this.collectionsPage.set(Math.ceil(rows.length / COLLECTIONS_PER_PAGE));
                this.hasMoreCollections.set(false);
            });
    }

    /** Enters grid reorder mode — each row header gets a position input. */
    public startCollectionReorder(): void {
        if (!this.canReorderCollections()) return;
        this.isGridReorder.set(true);
    }

    /** Drops the unsaved order and leaves grid reorder mode, back to the saved order. */
    public cancelCollectionReorder(): void {
        if (this.isSavingCollectionOrder()) return;
        this.collectionsReorderDraft.set([]);
        this.isGridReorder.set(false);
    }

    /**
     * Moves a dragged row within the table's order.
     *
     * @param event - The CDK drop event.
     */
    public onCollectionDrop(event: CdkDragDrop<UICollection[]>): void {
        if (event.previousIndex === event.currentIndex) return;

        const next: UICollection[] = [...this.tableCollections()];
        moveItemInArray(next, event.previousIndex, event.currentIndex);
        this.applyCollectionOrder(next);
    }

    /**
     * Starts dragging a card. From here the grid previews the card at whichever spot it hovers.
     *
     * @param event - The drag event.
     * @param collection - The collection whose card is dragged.
     */
    public onCardDragStart(event: DragEvent, collection: UICollection): void {
        if (!this.canDragCards() || !event.dataTransfer) {
            event.preventDefault();
            return;
        }
        event.dataTransfer.effectAllowed = 'move';
        event.dataTransfer.setData('text/plain', collection.id);
        event.dataTransfer.setDragImage(event.currentTarget as HTMLElement, 20, 20);
        this.draggedCardId.set(collection.id);
    }

    /** Ends a card drag, dropped or not; the order shown stays as it was last previewed. */
    public onCardDragEnd(): void {
        this.draggedCardId.set(null);
    }

    /**
     * Moves the dragged card to the spot under the pointer: before the card it is over on that
     * card's left half, after it on the right half.
     *
     * @param event - The drag event over the grid.
     */
    public onGridDragOver(event: DragEvent): void {
        const draggedId: string | null = this.draggedCardId();
        if (draggedId === null) return;
        event.preventDefault();

        const cell: HTMLElement | null =
            (event.target as HTMLElement | null)?.closest<HTMLElement>('[data-collection-id]') ??
            null;
        if (!cell) return;

        const next: UICollection[] = [...this.tableCollections()];
        const current: number = next.findIndex((row) => row.id === draggedId);
        const hovered: number = next.findIndex((row) => row.id === cell.dataset['collectionId']);
        if (current < 0 || hovered < 0 || hovered === current) return;

        const box: DOMRect = cell.getBoundingClientRect();
        const trailing: boolean = event.clientX > box.left + box.width / 2;
        const to: number = (hovered > current ? hovered - 1 : hovered) + (trailing ? 1 : 0);
        if (to === current) return;

        moveItemInArray(next, current, to);
        this.applyCollectionOrder(next);
    }

    /**
     * Keeps the position input numeric as it's typed or pasted: strips letters and symbols,
     * leaving digits plus one leading `-` and one `.` — so a negative or decimal still reaches
     * {@link onPositionChange} and gets its own Invalid Position message.
     *
     * @param event - The input's `input` event.
     */
    public onPositionInput(event: Event): void {
        const input: HTMLInputElement = event.target as HTMLInputElement;
        const cleaned: string = sanitizePositionInput(input.value);
        if (cleaned !== input.value) input.value = cleaned;
    }

    /**
     * Moves a row to the position typed into its header input (1-based). A blank entry snaps
     * back quietly; anything else that isn't a position from 1 to the collection count snaps
     * back and opens {@link positionError} explaining what was wrong with it.
     *
     * @param collection - The row whose input changed.
     * @param event - The input's `change` event.
     */
    public onPositionChange(collection: UICollection, event: Event): void {
        const input: HTMLInputElement = event.target as HTMLInputElement;
        const next: UICollection[] = [...this.tableCollections()];
        const from: number = next.findIndex((row) => row.id === collection.id);
        const raw: string = input.value.trim();

        if (from < 0) return;
        if (!raw) {
            input.value = String(from + 1);
            return;
        }

        const error: string | null = this.positionErrorFor(raw, next.length);
        if (error) {
            input.value = String(from + 1);
            this.positionError.set(error);
            return;
        }

        const typed: number = Number(raw);

        const to: number = typed - 1;
        if (to === from) return;

        const before: Map<string, { left: number; top: number }> = this.measureRowTops();
        moveItemInArray(next, from, to);
        this.applyCollectionOrder(next);
        afterNextRender(() => this.slideRows(before, collection.id), {
            injector: this.injector,
        });
    }

    /**
     * Why a typed position is rejected, or `null` when it's a valid one. Text, negatives,
     * decimals and out-of-range numbers each get their own explanation.
     *
     * @param raw - The trimmed input value (never empty).
     * @param total - How many rows there are, the highest valid position.
     * @param noun - What the rows are, for the out-of-range message.
     * @returns The Invalid Position modal message, or `null`.
     */
    private positionErrorFor(
        raw: string,
        total: number,
        noun: string = 'collections',
    ): string | null {
        const shown: string = escapeHtml(raw);
        const range: string = `Enter a whole number from 1 to ${total}.`;
        const value: number = Number(raw);

        if (!Number.isFinite(value)) {
            return `Position must be a number — ‘${shown}’ isn't one. ${range}`;
        }
        if (value < 0) {
            return `Position can't be negative — ‘${shown}’ is below 1. ${range}`;
        }
        if (!Number.isInteger(value)) {
            return `Position must be a whole number — ‘${shown}’ has a decimal. ${range}`;
        }
        if (value < 1 || value > total) {
            return (
                `Position must be from 1 to ${total}. There are ${total} ${noun} in total, ` +
                `so ‘${shown}’ isn't a valid position.`
            );
        }
        return null;
    }

    /**
     * Current top-left corner of each grid card, by collection id — the "first" frame of the move.
     *
     * @returns Viewport corners keyed by collection id.
     */
    private measureRowTops(): Map<string, { left: number; top: number }> {
        const rows: NodeListOf<HTMLElement> =
            this.host.nativeElement.querySelectorAll<HTMLElement>('[data-collection-id]');
        return new Map(
            Array.from(rows, (row) => {
                const rect: DOMRect = row.getBoundingClientRect();
                return [row.dataset['collectionId'] ?? '', { left: rect.left, top: rect.top }];
            }),
        );
    }

    /**
     * Slides every grid card from where it was to where the new order put it (FLIP), then brings
     * the moved card into view. `@for` tracks cards by id, so each keeps its element and only its
     * position changes.
     *
     * @param before - Card corners measured before the order changed.
     * @param movedId - The card whose position was typed in.
     */
    private slideRows(before: Map<string, { left: number; top: number }>, movedId: string): void {
        const rows: NodeListOf<HTMLElement> =
            this.host.nativeElement.querySelectorAll<HTMLElement>('[data-collection-id]');

        rows.forEach((row) => {
            const id: string = row.dataset['collectionId'] ?? '';
            const from: { left: number; top: number } | undefined = before.get(id);
            const rect: DOMRect = row.getBoundingClientRect();
            const dx: number = (from?.left ?? rect.left) - rect.left;
            const dy: number = (from?.top ?? rect.top) - rect.top;
            if (!from || (Math.abs(dx) < 1 && Math.abs(dy) < 1)) return;

            row.animate([{ transform: `translate(${dx}px, ${dy}px)` }, { transform: 'none' }], {
                duration: ROW_MOVE_DURATION_MS,
                easing: 'cubic-bezier(0.2, 0, 0, 1)',
            });
            if (id === movedId) row.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
        });
    }

    /**
     * Stores a new order as the unsaved draft, which brings up Save; an order back to the saved
     * one clears it again.
     *
     * @param next - The full list in its new order.
     */
    private applyCollectionOrder(next: UICollection[]): void {
        const saved: UICollection[] = this.collections();
        const isSavedOrder: boolean = next.every((row, index) => row.id === saved[index]?.id);
        this.collectionsReorderDraft.set(isSavedOrder ? [] : next);
    }

    /**
     * Saves the unsaved order in one request, then reloads the list and confirms with the
     * success modal. Keeps the order on screen if the save fails, so the user can retry.
     *
     * @remarks
     * The reorder endpoint takes the whole ordering, but the table only holds the pages loaded
     * so far. While pages are still missing, their ids are fetched and sent after the reordered
     * rows, in their saved order — the list on screen keeps its pagination.
     */
    public saveCollectionOrder(): void {
        const draft: UICollection[] = this.collectionsReorderDraft();
        if (draft.length === 0) return;

        const draftIds: string[] = draft.map((row) => row.id);
        const orderedIds$: Observable<string[]> = this.hasMoreCollections()
            ? fetchAllBatch<CollectionDetails, ChannelQueryParams>(
                  (params) =>
                      this.collectionService
                          .getAllCollections(params)
                          .pipe(map(toCollectionListResponse)),
                  this.collectionListParams(),
              ).pipe(
                  map((collections) => {
                      const inDraft: Set<string> = new Set(draftIds);
                      const rest: string[] = collections
                          .map((collection) => collection.collectionId)
                          .filter((id) => !inDraft.has(id));
                      return [...draftIds, ...rest];
                  }),
              )
            : of(draftIds);

        orderedIds$
            .pipe(
                take(1),
                switchMap((orderedIds) => this.collectionService.reorderCollections(orderedIds)),
                withLoading(this.isSavingCollectionOrder),
                catchError((err: unknown) => {
                    Logger.error('CollectionsComponent', 'Failed to reorder collections:', err);
                    return EMPTY;
                }),
                takeUntilDestroyed(this.destroyRef),
            )
            .subscribe(() => {
                this.allCollections.set(draft);
                this.collectionsReorderDraft.set([]);
                this.isGridReorder.set(false);
                this.successModal.set({
                    title: COLLECTION_UPDATED_TITLE,
                    message: 'The collection order has been updated successfully.',
                });
                this.refreshTrigger.update((n) => n + 1);
            });
    }

    /** Enters drag-to-reorder mode, starting from the collection's full, unsearched order. */
    public startReorder(): void {
        const collection: UICollection | null = this.selectedCollection();
        if (!collection) return;

        this.reorderDraft.set([...collection.channels]);
        this.movedChannelIds.clear();
        this.isReorderingChannels.set(true);
    }

    /** Leaves reorder mode, discarding the draft order. */
    public cancelReorder(): void {
        if (this.isSavingOrder()) return;
        this.isReorderingChannels.set(false);
        this.reorderDraft.set([]);
        this.movedChannelIds.clear();
    }

    /**
     * Moves a dragged channel within the draft order, pending confirmation.
     *
     * @param event - The CDK drop event.
     */
    public onChannelDrop(event: CdkDragDrop<UICollectionChannel[]>): void {
        if (event.previousIndex === event.currentIndex) return;
        this.moveChannel(event.previousIndex, event.currentIndex);
    }

    /**
     * Applies a move to the draft so the row lands where it was dropped or typed, then opens the
     * Move Channel modal — confirming keeps it, cancelling puts the row back.
     *
     * @param from - Current index of the channel in the draft.
     * @param to - Index to move it to.
     */
    private moveChannel(from: number, to: number): void {
        const previous: UICollectionChannel[] = this.reorderDraft();
        const channel: UICollectionChannel | undefined = previous[from];
        if (!channel) return;

        const next: UICollectionChannel[] = [...previous];
        moveItemInArray(next, from, to);
        this.orderBeforeChannelMove = previous;
        this.reorderDraft.set(next);
        this.pendingChannelMove.set({
            channelId: channel.id,
            channelName: channel.name,
            position: to + 1,
        });
    }

    /** Keeps the pending move in the draft, marks the channel as moved, and closes the modal. */
    public confirmChannelMove(): void {
        const move: CollectionsChannelMove | null = this.pendingChannelMove();
        if (move) this.movedChannelIds.add(move.channelId);
        this.orderBeforeChannelMove = [];
        this.pendingChannelMove.set(null);
    }

    /** Puts the pending move's row back where it was and closes the Move Channel modal. */
    public cancelChannelMove(): void {
        if (!this.pendingChannelMove()) return;
        this.reorderDraft.set(this.orderBeforeChannelMove);
        this.orderBeforeChannelMove = [];
        this.pendingChannelMove.set(null);
    }

    /**
     * Moves a channel to the position typed into its row input (1-based) within the draft order,
     * pending confirmation. Same rules as {@link onPositionChange}: a blank entry snaps back
     * quietly, anything else that isn't a position from 1 to the channel count snaps back and
     * opens {@link positionError}.
     *
     * @param channel - The channel whose input changed.
     * @param event - The input's `change` event.
     */
    public onChannelPositionChange(channel: UICollectionChannel, event: Event): void {
        const input: HTMLInputElement = event.target as HTMLInputElement;
        const next: UICollectionChannel[] = [...this.reorderDraft()];
        const from: number = next.findIndex((row) => row.id === channel.id);
        const raw: string = input.value.trim();

        if (from < 0) return;
        if (!raw) {
            input.value = String(from + 1);
            return;
        }

        const error: string | null = this.positionErrorFor(raw, next.length, 'channels');
        if (error) {
            input.value = String(from + 1);
            this.positionError.set(error);
            return;
        }

        const to: number = Number(raw) - 1;
        if (to === from) return;

        this.moveChannel(from, to);
    }

    /**
     * Saves the draft order, applies it to the row locally, confirms with the success modal, then
     * reloads the list so the rows and details panel show the order the server stored.
     *
     * @remarks
     * Only the channels the user moved are sent, each with its final 1-based slot — neighbours
     * that merely shifted are left to the server. A moved channel that ended back on its saved
     * slot is skipped.
     */
    public saveChannelOrder(): void {
        const collection: UICollection | null = this.selectedCollection();
        const draft: UICollectionChannel[] = this.reorderDraft();
        if (!collection || draft.length === 0 || !this.hasChannelOrderChanged()) return;

        const saved: UICollectionChannel[] = collection.channels;
        const moved: CollectionChannelOrder[] = draft
            .map((channel, index) => ({ channel, index }))
            .filter(
                ({ channel, index }) =>
                    this.movedChannelIds.has(channel.id) && saved[index]?.id !== channel.id,
            )
            .map(({ channel, index }) => ({ channelId: channel.id, order: index + 1 }));
        if (moved.length === 0) return;

        this.collectionService
            .reorderCollectionChannels(collection.id, moved)
            .pipe(
                withLoading(this.isSavingOrder),
                catchError((err: unknown) => {
                    Logger.error('CollectionsComponent', 'Failed to reorder channels:', err);
                    return EMPTY;
                }),
                takeUntilDestroyed(this.destroyRef),
            )
            .subscribe(() => {
                this.patchCollection(collection.id, { channels: draft });
                this.applyChannelOrder(collection.id, draft);
                this.isReorderingChannels.set(false);
                this.reorderDraft.set([]);
                this.movedChannelIds.clear();
                this.successModal.set({
                    title: COLLECTION_UPDATED_TITLE,
                    message: `Collection ‘${escapeHtml(collection.name)}’ has been updated successfully.`,
                });
                this.refreshTrigger.update((n) => n + 1);
            });
    }

    /**
     * Carries a saved channel order into the row cache and any active search results, which
     * the details list reads ahead of the collection's embedded channels.
     *
     * @param collectionId - The reordered collection.
     * @param order - The saved order.
     */
    private applyChannelOrder(collectionId: string, order: UICollectionChannel[]): void {
        const ids: Set<string> = new Set(order.map((channel) => channel.id));
        const position: Map<string, number> = new Map(
            order.map((channel, index) => [channel.id, index]),
        );

        this.rowChannels.update((rows) => {
            const cached: UICollectionChannel[] | undefined = rows[collectionId];
            if (!cached) return rows;
            // Reordered channels lead, in their new order; cached ones outside the draft follow.
            const rest: UICollectionChannel[] = cached.filter((row) => !!row && !ids.has(row.id));
            return { ...rows, [collectionId]: [...order, ...rest] };
        });

        this.detailSearchResults.update((results) =>
            results
                ? [...results].sort(
                      (a, b) =>
                          (position.get(a.id) ?? Number.MAX_SAFE_INTEGER) -
                          (position.get(b.id) ?? Number.MAX_SAFE_INTEGER),
                  )
                : results,
        );
    }

    /**
     * Builds a channel's single channel page URL.
     *
     * @param channelId - The channel id.
     * @returns The app URL, e.g. `/channels/<id>`.
     */
    public channelUrl(channelId: string): string {
        return this.router.serializeUrl(this.router.createUrlTree(['/channels', channelId]));
    }

    /**
     * Shows a channel's overview in the details panel, from its card in a collection row or its
     * row in the collection overview's channel list.
     *
     * @param channel - The clicked channel.
     * @param collectionId - The collection it was clicked from, highlighted alongside it.
     */
    public showChannelOverview(channel: UICollectionChannel, collectionId: string): void {
        this.closeGenrePopover();
        this.overviewCollectionId.set(collectionId);
        this.overviewChannel.set(channel);
    }

    /**
     * Opens the genres popover against a "+N" tag: right-aligned to it, below it when there's
     * room for the full popover (or more room than above), else above it. Flipped above, it's
     * pinned by its bottom edge, so it hugs the tag whatever its real height.
     *
     * @param trigger - The hovered "+N" tag.
     * @param channel - The tag's channel.
     */
    public openGenrePopover(trigger: HTMLElement, channel: UICollectionChannel): void {
        this.cancelGenrePopoverHide();
        if (channel.genres.length < 2) return;

        const rect: DOMRect = trigger.getBoundingClientRect();
        const x: number = Math.min(
            Math.max(GENRE_POPOVER_MARGIN_PX, rect.right - GENRE_POPOVER_WIDTH_PX),
            window.innerWidth - GENRE_POPOVER_WIDTH_PX - GENRE_POPOVER_MARGIN_PX,
        );
        const spaceBelow: number =
            window.innerHeight - rect.bottom - GENRE_POPOVER_GAP_PX - GENRE_POPOVER_MARGIN_PX;
        const spaceAbove: number = rect.top - GENRE_POPOVER_GAP_PX - GENRE_POPOVER_MARGIN_PX;
        const openBelow: boolean =
            spaceBelow >= GENRE_POPOVER_MAX_HEIGHT_PX || spaceBelow >= spaceAbove;

        this.genrePopover.set({
            channelId: channel.id,
            genres: channel.genres,
            x,
            top: openBelow ? rect.bottom + GENRE_POPOVER_GAP_PX : null,
            bottom: openBelow ? null : window.innerHeight - rect.top + GENRE_POPOVER_GAP_PX,
            maxHeight: Math.min(GENRE_POPOVER_MAX_HEIGHT_PX, openBelow ? spaceBelow : spaceAbove),
        });
    }

    /** Closes the genres popover after a short grace period, so the pointer can reach it. */
    public scheduleGenrePopoverHide(): void {
        this.cancelGenrePopoverHide();
        this.genrePopoverHideTimer = setTimeout(
            () => this.genrePopover.set(null),
            GENRE_POPOVER_HIDE_DELAY_MS,
        );
    }

    /** Keeps the genres popover open (pointer is back on the tag or over the popover). */
    public cancelGenrePopoverHide(): void {
        if (this.genrePopoverHideTimer === null) return;
        clearTimeout(this.genrePopoverHideTimer);
        this.genrePopoverHideTimer = null;
    }

    /** Closes the genres popover right away. */
    public closeGenrePopover(): void {
        this.cancelGenrePopoverHide();
        this.genrePopover.set(null);
    }

    /**
     * Closes the genres popover and the "Filter by" panel. Both float outside the scroller, so
     * scrolling would otherwise leave them behind, detached from their trigger.
     */
    public closeFloatingPanels(): void {
        this.closeGenrePopover();
        this.closeFilterPanel();
    }

    /**
     * Hides the "Filter by" panel if it is open.
     *
     * @remarks
     * The dropdown exposes no close method and keeps its pantry popover `protected`, so it is
     * reached through bracket access rather than changing the shared component.
     */
    private closeFilterPanel(): void {
        const popover: Popover | undefined = this.collectionsFilter()?.['filterByPopover']();
        if (popover?.isVisible()) popover.hide();
    }

    /** Expands the next hero tile, wrapping back to the first. */
    public advanceHero(): void {
        const count: number = this.heroTiles().length;
        if (count < 2) return;
        this.heroVideoProgress.set(0);
        this.featuredHeroIndex.update((index) => (index + 1) % count);
    }

    /**
     * Tracks how far the featured hero video has played.
     *
     * @param event - The video's `timeupdate` event.
     */
    public onHeroVideoTime(event: Event): void {
        const video: EventTarget | null = event.target;
        if (!(video instanceof HTMLVideoElement) || !video.duration) return;
        this.heroVideoProgress.set(Math.min(1, video.currentTime / video.duration));
    }

    /**
     * Starts a hero video once it can play. `[muted]` binds after the element is created, which
     * can be too late for the browser's autoplay check, so it's re-applied before `play()`.
     *
     * @param event - The video's `canplay` event.
     */
    public playHeroVideo(event: Event): void {
        const video: EventTarget | null = event.target;
        if (!(video instanceof HTMLVideoElement) || !video.paused) return;
        video.muted = true;
        video.play().catch((err: unknown) => {
            Logger.warn('CollectionsComponent', 'Hero video autoplay was blocked:', err);
        });
    }

    /**
     * Saves the Edit Hero selection as the hero contents, in preview order.
     *
     * @param contentIds - One to {@link HERO_MAX_CONTENTS} content ids.
     */
    public confirmHeroChange(contentIds: string[]): void {
        const count: number = contentIds.length;
        if (this.isSavingHero() || count === 0 || count > HERO_MAX_CONTENTS) return;

        this.channelLibraryService
            .setHeroContents(contentIds)
            .pipe(
                withLoading(this.isSavingHero),
                catchError((err: unknown) => {
                    Logger.error('CollectionsComponent', 'Failed to save the hero:', err);
                    this.showEditHero.set(false);
                    this.heroError.set({ title: HERO_SAVE_ERROR_TITLE, message: HERO_SAVE_ERROR });
                    return EMPTY;
                }),
                takeUntilDestroyed(this.destroyRef),
            )
            .subscribe(() => {
                this.showEditHero.set(false);
                this.successModal.set({
                    title: COLLECTION_UPDATED_TITLE,
                    message: HERO_SAVED_MESSAGE,
                });
                this.refreshHero();
            });
    }

    /**
     * Takes a content out of the hero and saves the rest in their order, without the success
     * modal. The last slide can't be removed.
     *
     * @param content - The slide to remove.
     */
    public removeHeroContent(content: UIHeroContent): void {
        const remaining: string[] = this.heroTiles()
            .filter((tile) => tile.id !== content.id)
            .map((tile) => tile.id);
        if (this.isSavingHero() || remaining.length === 0) return;

        this.channelLibraryService
            .setHeroContents(remaining)
            .pipe(
                withLoading(this.isSavingHero),
                catchError(() => {
                    this.heroError.set({ title: HERO_SAVE_ERROR_TITLE, message: HERO_SAVE_ERROR });
                    return EMPTY;
                }),
                takeUntilDestroyed(this.destroyRef),
            )
            .subscribe(() => this.refreshHero());
    }

    /** Drops cached hero data and reloads the hero row. */
    private refreshHero(): void {
        this.channelLibraryService.clearCache();
        this.loadHeroContents();
    }

    /**
     * Opens the showcase preview modal on the showcase URL from runtime config
     * (`/api/config` → `showcaseUrl`). An unavailable config opens it on its empty state.
     */
    public openShowcasePreview(): void {
        let showcaseUrl: string = '';
        try {
            showcaseUrl = this.environmentService.config.showcaseUrl;
        } catch (err: unknown) {
            Logger.error('CollectionsComponent', 'Showcase URL unavailable:', err);
        }

        this.showcaseUrl.set(showcaseUrl ?? '');
        this.showShowcasePreview.set(true);
    }

    /** Closes the showcase preview modal. */
    public closeShowcasePreview(): void {
        this.showShowcasePreview.set(false);
    }

    /** Enters hero reorder mode, starting from the tiles' current order. */
    public startHeroReorder(): void {
        this.heroReorderDraft.set([...this.heroTiles()]);
        this.isReorderingHero.set(true);
    }

    /**
     * Moves a dragged hero tile within the draft order.
     *
     * @param event - The CDK drop event.
     */
    public onHeroDrop(event: CdkDragDrop<UIHeroContent[]>): void {
        if (event.previousIndex === event.currentIndex) return;
        this.heroReorderDraft.update((tiles) => {
            const next: UIHeroContent[] = [...tiles];
            moveItemInArray(next, event.previousIndex, event.currentIndex);
            return next;
        });
    }

    /**
     * Asks to confirm the dragged hero order before saving it. An unchanged order just leaves
     * reorder mode.
     */
    public finishHeroReorder(): void {
        if (this.isSavingHeroOrder()) return;

        const ordered: UIHeroContent[] = this.heroReorderDraft();
        if (ordered.length !== HERO_MAX_CONTENTS) return;
        const isUnchanged: boolean = ordered.every(
            (content, index) => content.id === this.heroContents()[index]?.id,
        );
        if (isUnchanged) {
            this.endHeroReorder();
            return;
        }

        this.showHeroOrderConfirm.set(true);
    }

    /** Closes the save-new-order confirmation, keeping reorder mode and the dragged order. */
    public cancelHeroOrderConfirm(): void {
        if (this.isSavingHeroOrder()) return;
        this.showHeroOrderConfirm.set(false);
    }

    /**
     * Saves the dragged hero order through `PATCH /api/channel-library/hero/reorder`, with all
     * {@link HERO_MAX_CONTENTS} content ids in their new order, then applies it and restarts the
     * carousel from the first tile. A failed save shows the error modal and stays in reorder mode
     * so the user can retry.
     */
    public confirmHeroOrder(): void {
        if (this.isSavingHeroOrder()) return;

        const ordered: UIHeroContent[] = this.heroReorderDraft();

        this.channelLibraryService
            .reorderHeroContents(ordered.map((content) => content.id))
            .pipe(
                withLoading(this.isSavingHeroOrder),
                catchError((err: unknown) => {
                    Logger.error('CollectionsComponent', 'Failed to reorder hero contents:', err);
                    this.showHeroOrderConfirm.set(false);
                    this.heroError.set({
                        title: HERO_REORDER_ERROR_TITLE,
                        message: HERO_REORDER_SAVE_ERROR,
                    });
                    return EMPTY;
                }),
                takeUntilDestroyed(this.destroyRef),
            )
            .subscribe(() => {
                this.showHeroOrderConfirm.set(false);
                this.heroContents.set(ordered);
                this.endHeroReorder();
                this.successModal.set({
                    title: HERO_REORDERED_TITLE,
                    message: HERO_REORDERED_MESSAGE,
                });
            });
    }

    /** Leaves hero reorder mode without saving, discarding the dragged order. */
    public cancelHeroReorder(): void {
        if (this.isSavingHeroOrder()) return;
        this.endHeroReorder();
    }

    /** Leaves hero reorder mode and restarts the carousel from the first tile. */
    private endHeroReorder(): void {
        this.featuredHeroIndex.set(0);
        this.heroReorderDraft.set([]);
        this.isReorderingHero.set(false);
    }

    /**
     * Expands a clicked slim tile, restarting the carousel from it.
     *
     * @param index - The tile's position in {@link heroTiles}.
     */
    public featureHeroContent(index: number): void {
        this.heroVideoProgress.set(0);
        this.featuredHeroIndex.set(index);
    }

    /**
     * Handles a Show toggle. Either direction asks for confirmation first — Hide when switched
     * off, Show when switched on. The toggle is controlled, so it keeps its old state until the
     * save lands.
     *
     * @param collection - The row being toggled.
     * @param isVisible - The requested visibility.
     */
    public onVisibilityChange(collection: UICollection, isVisible: boolean): void {
        if (isVisible) this.pendingShow.set(collection);
        else this.pendingHide.set(collection);
    }

    /** Hides the collection queued by the Hide confirmation. */
    public confirmHide(): void {
        const collection: UICollection | null = this.pendingHide();
        if (!collection) return;
        this.saveVisibility(collection, false);
    }

    /** Closes the Hide confirmation, leaving the collection shown. */
    public cancelHide(): void {
        if (this.isSavingVisibility()) return;
        this.pendingHide.set(null);
    }

    /** Shows the collection queued by the Show confirmation. */
    public confirmShow(): void {
        const collection: UICollection | null = this.pendingShow();
        if (!collection) return;
        this.saveVisibility(collection, true);
    }

    /** Closes the Show confirmation, leaving the collection hidden. */
    public cancelShow(): void {
        if (this.isSavingVisibility()) return;
        this.pendingShow.set(null);
    }

    /**
     * Opens the Edit Collection modal.
     *
     * @param collection - The row to edit.
     */
    public requestEdit(collection: UICollection): void {
        this.editError.set(null);
        this.editingCollection.set(collection);
    }

    /** Closes the Edit Collection modal without saving. */
    public closeEdit(): void {
        if (this.isSavingEdit()) return;
        this.editingCollection.set(null);
        this.editError.set(null);
    }

    /**
     * Saves the Edit Collection form. A new name or position shows in the list (and in the
     * reorder draft, when reordering) as soon as the save succeeds; the list then reloads to pick
     * up the server's final order.
     *
     * @param changes - Only the fields that changed.
     */
    public onEditSave(changes: UpdateCollectionRequest): void {
        const collection: UICollection | null = this.editingCollection();
        if (!collection) return;

        this.editError.set(null);
        this.collectionService
            .editCollection(collection.id, changes)
            .pipe(
                withLoading(this.isSavingEdit),
                catchError((err: unknown) => {
                    Logger.error('CollectionsComponent', 'Failed to edit collection:', err);
                    this.editError.set(`Failed to update ‘${collection.name}’. Please try again.`);
                    return EMPTY;
                }),
                takeUntilDestroyed(this.destroyRef),
            )
            .subscribe(() => {
                const name: string = changes.collectionName ?? collection.name;
                this.allCollections.update((rows) =>
                    applyCollectionEdit(rows, collection.id, name, changes.position),
                );
                if (this.isReorderingCollections()) {
                    this.collectionsReorderDraft.update((rows) =>
                        applyCollectionEdit(rows, collection.id, name, changes.position),
                    );
                }
                this.editingCollection.set(null);
                this.successModal.set({
                    title: COLLECTION_UPDATED_TITLE,
                    message: `Collection ‘${escapeHtml(name)}’ has been updated successfully.`,
                });
                this.refreshTrigger.update((n) => n + 1);
            });
    }

    /**
     * Opens the delete confirmation for a collection.
     *
     * @param collection - The row to delete.
     */
    public requestDelete(collection: UICollection): void {
        this.pendingDelete.set(collection);
    }

    /** Closes the delete confirmation without deleting. */
    public cancelDelete(): void {
        if (this.isDeleting()) return;
        this.pendingDelete.set(null);
    }

    /**
     * Deletes the queued collection, drops its row right away, confirms with the success modal,
     * then reloads the list.
     */
    public confirmDelete(): void {
        const collection: UICollection | null = this.pendingDelete();
        if (!collection) return;

        this.collectionService
            .deleteCollection(collection.id)
            .pipe(
                withLoading(this.isDeleting),
                catchError((err: unknown) => {
                    Logger.error('CollectionsComponent', 'Failed to delete collection:', err);
                    return EMPTY;
                }),
                takeUntilDestroyed(this.destroyRef),
            )
            .subscribe(() => {
                if (this.selectedCollectionId() === collection.id) this.setSelectedCollection(null);
                this.removeCollection(collection.id);
                this.pendingDelete.set(null);
                this.successModal.set({
                    title: COLLECTION_DELETED_TITLE,
                    message: `Collection ‘${escapeHtml(collection.name)}’ has been deleted successfully.`,
                });
                this.refreshTrigger.update((n) => n + 1);
            });
    }

    /**
     * Opens the Remove Channel confirmation for a channel card's delete button.
     *
     * @param collection - The row the card sits in.
     * @param channel - The channel to remove.
     * @param event - The click, kept from also opening the channel overview.
     */
    public requestRemoveChannel(
        collection: UICollection,
        channel: UICollectionChannel,
        event: Event,
    ): void {
        event.stopPropagation();
        this.closeGenrePopover();
        this.pendingChannelRemoval.set({ collection, channel });
    }

    /** Closes the Remove Channel confirmation without removing. */
    public cancelRemoveChannel(): void {
        if (this.isRemovingChannel()) return;
        this.pendingChannelRemoval.set(null);
    }

    /**
     * Detaches the queued channel from its collection, drops its card and the counts right away,
     * confirms with the success modal, then reloads the list. The channel itself is kept.
     */
    public confirmRemoveChannel(): void {
        const pending = this.pendingChannelRemoval();
        if (!pending) return;
        const { collection, channel } = pending;

        this.collectionService
            .removeChannelFromCollection(collection.id, channel.id)
            .pipe(
                withLoading(this.isRemovingChannel),
                catchError((err: unknown) => {
                    Logger.error('CollectionsComponent', 'Failed to remove channel:', err);
                    return EMPTY;
                }),
                takeUntilDestroyed(this.destroyRef),
            )
            .subscribe(() => {
                this.dropChannelFromCollection(collection.id, channel);
                this.pendingChannelRemoval.set(null);
                this.successModal.set({
                    title: CHANNEL_REMOVED_TITLE,
                    message:
                        `Channel ‘${escapeHtml(channel.name)}’ has been removed from ` +
                        `‘${escapeHtml(collection.name)}’ successfully.`,
                });
                this.refreshTrigger.update((n) => n + 1);
            });
    }

    /**
     * Takes a removed channel out of its collection on screen — the card, the details panel
     * and the channel / content totals — before the reload confirms it.
     *
     * @param collectionId - The collection the channel left.
     * @param channel - The removed channel.
     */
    private dropChannelFromCollection(collectionId: string, channel: UICollectionChannel): void {
        const collection: UICollection | undefined = this.allCollections().find(
            (row) => row.id === collectionId,
        );
        if (collection) {
            this.patchCollection(collectionId, {
                channels: collection.channels.filter((row) => row.id !== channel.id),
                totalChannels: Math.max(collection.totalChannels - 1, 0),
                totalContents: Math.max(collection.totalContents - channel.totalContents, 0),
            });
        }
        this.rowChannels.update((rows) => {
            const fetched: UICollectionChannel[] | undefined = rows[collectionId];
            if (!fetched) return rows;
            return {
                ...rows,
                [collectionId]: fetched.filter((row) => row?.id !== channel.id),
            };
        });
        // An active channel search in the details panel holds its own copy of the matches.
        if (this.selectedCollectionId() === collectionId) {
            this.detailSearchResults.update(
                (results) => results?.filter((row) => row.id !== channel.id) ?? results,
            );
        }
        if (
            this.overviewChannel()?.id === channel.id &&
            this.overviewCollectionId() === collectionId
        ) {
            this.overviewChannel.set(null);
        }
    }

    /**
     * "Show More" in the details panel reveals the selected collection's next page of channels,
     * fetching any of it (or gaps in the current page) the row cache doesn't hold yet.
     */
    public showMoreDetailChannels(): void {
        const collection: UICollection | null = this.selectedCollection();
        if (!collection || this.isLoadingMoreDetailChannels() || !this.hasMoreDetailChannels()) {
            return;
        }

        this.revealDetailPage(collection, this.detailPage() + 1);
    }

    /**
     * Moves the details channel list to a page, first fetching any of it — or gaps in the pages
     * before it — the row cache doesn't hold yet.
     *
     * @param collection - The selected collection.
     * @param page - Zero-based page to show.
     */
    private revealDetailPage(collection: UICollection, page: number): void {
        const missing: number[] = Array.from({ length: page + 1 }, (_, index) => index).filter(
            (index) => !this.isRowPageLoaded(collection, index, DETAIL_CHANNELS_PAGE_SIZE),
        );
        if (missing.length === 0) {
            this.detailPage.set(page);
            return;
        }

        this.loadRowPages(
            collection,
            missing,
            () => {
                if (this.selectedCollectionId() === collection.id) this.detailPage.set(page);
            },
            DETAIL_CHANNELS_PAGE_SIZE,
        );
    }

    /**
     * Whether every channel of a row page is already loaded.
     *
     * @param collection - The row.
     * @param page - Zero-based page to check.
     * @param pageSize - Channels per page — the row's, or the details panel's.
     * @returns `true` when no fetch is needed to show it.
     */
    private isRowPageLoaded(
        collection: UICollection,
        page: number,
        pageSize: number = CHANNELS_PER_ROW_PAGE,
    ): boolean {
        const loaded: UICollectionChannel[] =
            this.rowChannels()[collection.id] ?? collection.channels;
        const start: number = page * pageSize;
        const end: number = Math.min(start + pageSize, collection.totalChannels);

        for (let index: number = start; index < end; index++) {
            if (!loaded[index]) return false;
        }
        return true;
    }

    /**
     * Fetches pages of a row's channels from `GET /api/collections/:id/channels`, slots each in
     * at its position, then calls `onLoaded`.
     *
     * @param collection - The row to page.
     * @param pages - Zero-based pages to fetch.
     * @param onLoaded - Runs once they land, e.g. to move the row or details list to its new page.
     * @param pageSize - Channels per page — the row's, or the details panel's.
     *
     * @remarks
     * Paged rows may leave out `duration` / `totalContents`, so a channel the list response
     * already carried keeps its fuller card. The cache is index-aligned, so either page size
     * slots into the same array.
     */
    private loadRowPages(
        collection: UICollection,
        pages: number[],
        onLoaded: () => void,
        pageSize: number = CHANNELS_PER_ROW_PAGE,
    ): void {
        this.rowLoadingIds.update((ids) => new Set(ids).add(collection.id));

        this.genres$
            .pipe(
                take(1),
                switchMap((genres) =>
                    forkJoin(
                        pages.map((page) =>
                            this.collectionService
                                .getCollectionChannels(collection.id, {
                                    page: page + 1,
                                    limit: pageSize,
                                    sortBy: CHANNEL_SEARCH_SORT_BY,
                                    sortOrder: 'ASC',
                                })
                                .pipe(
                                    map((response) =>
                                        mapChannelsToGalleryItems(
                                            toCollectionChannelRows(response),
                                            genres,
                                        ).map(toCollectionChannel),
                                    ),
                                ),
                        ),
                    ),
                ),
                catchError((err: unknown) => {
                    Logger.error('CollectionsComponent', 'Failed to load row channels:', err);
                    return of<UICollectionChannel[][]>([]);
                }),
                finalize(() =>
                    this.rowLoadingIds.update((ids) => {
                        const next: Set<string> = new Set(ids);
                        next.delete(collection.id);
                        return next;
                    }),
                ),
                takeUntilDestroyed(this.destroyRef),
            )
            .subscribe((pageChannels) => {
                if (!pageChannels.some((channels) => channels.length)) return;

                const embedded: Map<string, UICollectionChannel> = new Map(
                    collection.channels.map((channel) => [channel.id, channel]),
                );
                this.rowChannels.update((rows) => {
                    const merged: UICollectionChannel[] = [
                        ...(rows[collection.id] ?? collection.channels),
                    ];
                    pageChannels.forEach((channels, index) => {
                        const start: number = pages[index] * pageSize;
                        channels.forEach((channel, offset) => {
                            merged[start + offset] = embedded.get(channel.id) ?? channel;
                        });
                    });
                    return { ...rows, [collection.id]: merged };
                });
                onLoaded();
            });
    }

    /**
     * Sort and filters for the collection list — the Filter by selection plus the search term
     * as a name filter. Shared by the list reload, "Show More" and the reorder prefetch.
     *
     * @returns Query params without `page` / `limit`.
     */
    private collectionListParams(): ChannelQueryParams {
        const visibility: boolean[] = this.visibilityFilter();
        const term: string = this.searchTerm();
        const filters: ChannelQueryParams['filters'] = {
            // Both or neither checked means no filter.
            ...(visibility.length === 1 ? { isVisible: { _eq: visibility[0] } } : {}),
            ...(term ? { [COLLECTION_NAME_FIELD]: { _ilike: term } } : {}),
        };
        return {
            sortBy: COLLECTIONS_SORT_BY,
            sortOrder: 'ASC',
            ...(Object.keys(filters ?? {}).length > 0 ? { filters } : {}),
        };
    }

    /**
     * Wires the collection list to the search, filter and refresh signals. One request per
     * change; a newer change cancels the one in flight. Loads the first page after a search or
     * filter change, and every page already on screen after a refresh.
     */
    private initCollectionsStream(): void {
        combineLatest([
            this.genres$,
            toObservable(this.visibilityFilter),
            toObservable(this.searchTerm),
            toObservable(this.refreshTrigger),
        ])
            .pipe(
                switchMap(([genres]) =>
                    this.collectionService
                        .getAllCollections({
                            ...this.collectionListParams(),
                            page: 1,
                            limit: untracked(() => this.collectionsPage()) * COLLECTIONS_PER_PAGE,
                        })
                        .pipe(
                            withLoading(this.isLoading),
                            map((response) => {
                                const list: ApiGetAllResponse<CollectionDetails> =
                                    toCollectionListResponse(response);
                                return {
                                    collections: list.data,
                                    totalCount: list.meta?.pagination?.totalCount,
                                    hasNextPage: !!list.meta?.pagination?.hasNextPage,
                                    genres,
                                };
                            }),
                            catchError((err: unknown) => {
                                Logger.error(
                                    'CollectionsComponent',
                                    'Failed to load collections:',
                                    err,
                                );
                                return of<{
                                    collections: CollectionDetails[];
                                    totalCount?: number;
                                    hasNextPage: boolean;
                                    genres: GenreObject[];
                                }>({ collections: [], hasNextPage: false, genres });
                            }),
                        ),
                ),
                takeUntilDestroyed(this.destroyRef),
            )
            .subscribe(({ collections, totalCount, hasNextPage, genres }) => {
                const rows: UICollection[] = collections.map((collection) =>
                    this.mapCollection(collection, genres),
                );
                this.allCollections.set(rows);
                // Fetched pages belong to the previous list; a reload starts each row afresh.
                this.rowChannels.set({});
                this.hasMoreCollections.set(hasNextPage);
                this.matchingCollections.set(totalCount ?? rows.length);
                // A search or Filter by pick narrows the list, not the tab's own total.
                if (!this.searchTerm() && this.visibilityFilter().length === 0) {
                    this.totalCollections.set(totalCount ?? rows.length);
                }
                this.isFiltering.set(false);
                this.isSearchingCollections.set(false);
            });
    }

    /**
     * Wires "Search Channels" to `GET /api/collections/:id/channels`, filtered by `channelName`.
     * Debounced; a new term or selection cancels the request in flight, and an empty term falls
     * back to the collection's own channel list.
     */
    private initDetailSearchStream(): void {
        combineLatest([
            toObservable(this.detailSearchTerm).pipe(
                map((term) => term.trim()),
                debounceTime(DETAIL_SEARCH_DEBOUNCE_MS),
                distinctUntilChanged(),
            ),
            toObservable(this.selectedCollectionId),
            this.genres$,
            toObservable(this.detailSearchRefresh),
        ])
            .pipe(
                switchMap(([search, collectionId, genres]) => {
                    if (!search || !collectionId) return of(null);

                    // No `page` / `limit`, e.g. `/collections/:id/channels?sortBy=sequenceOrder
                    // &sortOrder=ASC&filters={"channelName":{"_ilike":"news"}}`
                    const searchParams: ChannelQueryParams = {
                        sortBy: CHANNEL_SEARCH_SORT_BY,
                        sortOrder: 'ASC',
                        filters: { [CHANNEL_NAME_FIELD]: { _ilike: search } },
                    };
                    return this.collectionService
                        .getCollectionChannels(collectionId, searchParams)
                        .pipe(
                            map((response) => {
                                // Search rows leave out `duration` / `totalContents`, so a match
                                // reuses the collection's already-loaded card for that channel.
                                const loaded: Map<string, UICollectionChannel> = new Map(
                                    (this.selectedCollection()?.channels ?? []).map((channel) => [
                                        channel.id,
                                        channel,
                                    ]),
                                );
                                return mapChannelsToGalleryItems(
                                    toCollectionChannelRows(response),
                                    genres,
                                )
                                    .map(toCollectionChannel)
                                    .map((match) => loaded.get(match.id) ?? match);
                            }),
                            withLoading(this.isDetailSearching),
                            catchError((err: unknown) => {
                                Logger.error(
                                    'CollectionsComponent',
                                    'Failed to search channels:',
                                    err,
                                );
                                return of<UICollectionChannel[]>([]);
                            }),
                        );
                }),
                takeUntilDestroyed(this.destroyRef),
            )
            .subscribe((results) => this.detailSearchResults.set(results));
    }

    /** Loads the hero contents strip. */
    private loadHeroContents(): void {
        this.channelLibraryService
            .getHeroContents()
            .pipe(
                map((response) => response.data.filter(isHeroContentVisible)),
                withLoading(this.isHeroLoading),
                catchError((err: unknown) => {
                    Logger.error('CollectionsComponent', 'Failed to load hero contents:', err);
                    return EMPTY;
                }),
                takeUntilDestroyed(this.destroyRef),
            )
            .subscribe((visible) => {
                this.heroContents.set(
                    visible.map((content) => ({
                        id: content.contentId,
                        title: content.title || content.fileName,
                        url: content.url || content.thumbnail || '',
                        thumbnail: toMediaThumbnailUrl(
                            content.thumbnail ?? '',
                            HERO_THUMBNAIL_WIDTH,
                        ),
                        isVideo: getContentType(content.fileType) === 'video',
                        durationLabel: formatHeroDuration(
                            getContentType(content.fileType) === 'video' && content.duration
                                ? content.duration
                                : HERO_IMAGE_DURATION_MS / 1000,
                        ),
                    })),
                );
                this.featuredHeroIndex.set(0);
            });
    }

    /**
     * Looks up the creators of the given rows that the API left as bare user ids, once per id,
     * and stores the names in {@link creatorNames}. A failed lookup stores `''`, so the cell
     * falls back to the em dash.
     *
     * @param rows - Collections on screen.
     */
    private resolveCreatorNames(rows: UICollection[]): void {
        const ids: string[] = [
            ...new Set(
                rows
                    .filter((row) => !row.createdByName)
                    .map((row) => row.createdBy.trim())
                    .filter((id) => isCreatorIdLookup(id) && !this.requestedCreatorIds.has(id)),
            ),
        ];
        if (ids.length === 0) return;
        ids.forEach((id) => this.requestedCreatorIds.add(id));

        forkJoin(
            ids.map((id) =>
                this.usersService.getUserById(id).pipe(
                    map((response) => toUserDisplayName(response.data)),
                    catchError((err: unknown) => {
                        Logger.error(
                            'CollectionsComponent',
                            `Failed to resolve creator ${id}:`,
                            err,
                        );
                        return of('');
                    }),
                ),
            ),
        )
            .pipe(takeUntilDestroyed(this.destroyRef))
            .subscribe((names) => {
                this.creatorNames.update((current) => {
                    const next: Record<string, string> = { ...current };
                    ids.forEach((id, index) => (next[id] = names[index]));
                    return next;
                });
            });
    }

    /**
     * Maps a collection row from the API to the shape the template renders.
     *
     * @param collection - The collection with its channels expanded.
     * @param genres - Genre lookup for the channel cards.
     * @returns The mapped row.
     */
    private mapCollection(collection: CollectionDetails, genres: GenreObject[]): UICollection {
        const wrappers: CollectionChannelWrapper[] = [...(collection.channels ?? [])].sort(
            (a, b) =>
                (a.collectionMeta?.sequenceOrder ?? 0) - (b.collectionMeta?.sequenceOrder ?? 0),
        );
        // Rows normally wrap each channel as `{ channel, collectionMeta }`; tolerate bare rows.
        const rawChannels: unknown[] = wrappers.map((wrapper) => wrapper.channel ?? wrapper);
        const channels: UICollectionChannel[] = mapChannelsToGalleryItems(rawChannels, genres).map(
            toCollectionChannel,
        );

        return {
            id: collection.collectionId,
            name: collection.collectionName,
            isVisible: !!collection.isVisible,
            position: Number(collection.position) || 0,
            totalChannels: collection.totalChannels ?? channels.length,
            totalContents:
                collection.totalContents ??
                channels.reduce((sum, channel) => sum + channel.totalContents, 0),
            createdBy: collection.createdBy ?? '',
            createdByName: collection.createdByName ?? '',
            createdAt: collection.createdAt ?? '',
            channels,
        };
    }

    /**
     * Writes the selection to the `collectionId` query param, keeping `tab=collections`.
     *
     * @param id - The collection to select, or `null` to clear the selection.
     */
    private setSelectedCollection(id: string | null): void {
        this.router.navigate([], {
            relativeTo: this.route,
            queryParams: { [COLLECTION_ID_QUERY_PARAM]: id },
            queryParamsHandling: 'merge',
            replaceUrl: true,
        });
    }

    /**
     * Saves a collection's visibility, applies it to the row once the API confirms, and shows the
     * success modal. Hiding runs inside the Hide confirmation, which closes on success.
     *
     * @param collection - The row being saved.
     * @param isVisible - The new visibility.
     */
    private saveVisibility(collection: UICollection, isVisible: boolean): void {
        this.savingVisibilityIds.update((ids) => new Set(ids).add(collection.id));

        this.collectionService
            .editCollection(collection.id, { isVisible })
            .pipe(
                withLoading(this.isSavingVisibility),
                catchError((err: unknown) => {
                    Logger.error('CollectionsComponent', 'Failed to update visibility:', err);
                    return EMPTY;
                }),
                takeUntilDestroyed(this.destroyRef),
            )
            .subscribe({
                next: () => {
                    this.patchCollection(collection.id, { isVisible });
                    this.dropIfFilteredOut(collection.id, isVisible);
                    this.pendingHide.set(null);
                    this.pendingShow.set(null);
                    this.successModal.set(
                        isVisible
                            ? {
                                  title: 'Collection Displayed',
                                  message:
                                      'The collection is now displayed in the Channel Showcase.',
                              }
                            : {
                                  title: 'Collection Hidden',
                                  message:
                                      'The collection has been hidden from the Channel Showcase.',
                              },
                    );
                },
                complete: () =>
                    this.savingVisibilityIds.update((ids) => {
                        const next: Set<string> = new Set(ids);
                        next.delete(collection.id);
                        return next;
                    }),
            });
    }

    /**
     * Applies a partial change to one collection row — in the loaded list and, while
     * reordering, in the drag order the table renders — so the table and details panel agree.
     *
     * @param id - The collection id.
     * @param changes - Fields to overwrite.
     */
    private patchCollection(id: string, changes: Partial<UICollection>): void {
        const patch = (rows: UICollection[]): UICollection[] =>
            rows.map((row) => (row.id === id ? { ...row, ...changes } : row));
        this.allCollections.update(patch);
        this.collectionsReorderDraft.update(patch);
    }

    /**
     * Drops a row from the loaded list once its new visibility no longer matches the Filter by
     * pick (e.g. hiding a collection under "Shown"). The list is filtered server-side, so a patch
     * alone would leave it on screen.
     *
     * @param id - The collection whose visibility just saved.
     * @param isVisible - Its new visibility.
     */
    private dropIfFilteredOut(id: string, isVisible: boolean): void {
        const filter: boolean[] = this.visibilityFilter();
        if (filter.length === 0 || filter.includes(isVisible)) return;
        // Read the selection first so the details panel keeps the patched copy, not a stale one
        this.selectedCollection();
        this.allCollections.update((rows) => rows.filter((row) => row.id !== id));
        this.matchingCollections.update((total) => Math.max(total - 1, 0));
    }

    /**
     * Drops a deleted collection from the loaded list, the drag order and the totals.
     *
     * @param id - The deleted collection's id.
     */
    private removeCollection(id: string): void {
        const remove = (rows: UICollection[]): UICollection[] =>
            rows.filter((row) => row.id !== id);
        this.allCollections.update(remove);
        this.collectionsReorderDraft.update(remove);
        this.totalCollections.update((total) => Math.max(total - 1, 0));
        this.matchingCollections.update((total) => Math.max(total - 1, 0));
    }
}
