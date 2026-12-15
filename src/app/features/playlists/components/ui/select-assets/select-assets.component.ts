/** Angular imports */
import { NgTemplateOutlet } from '@angular/common';
import {
    afterNextRender,
    ChangeDetectionStrategy,
    Component,
    computed,
    DestroyRef,
    effect,
    ElementRef,
    inject,
    Injector,
    input,
    linkedSignal,
    output,
    signal,
    untracked,
    viewChild,
} from '@angular/core';
import {
    catchError,
    debounceTime,
    distinctUntilChanged,
    EMPTY,
    map,
    Observable,
    skip,
    Subscription,
} from 'rxjs';

/** Component imports */
import { TabsComponent } from '@features/playlists/components/single-playlist/shared/tabs/tabs.component';
import { Skeleton, ThumbnailItemComponent, ThumbnailTag } from '@ntv360/component-pantry';
// Direct path, not the `@shared/components` barrel — see the note at the top of this file.
import { ThumbnailSkeletonComponent } from '@shared/components/thumbnail-skeleton/thumbnail-skeleton.component';

/** Local imports */
import { takeUntilDestroyed, toObservable } from '@angular/core/rxjs-interop';
import { AddContentStepsService, AuthService, ChannelService, MediaLibraryService } from '@core';
import { FolderContentsService } from '@core/services/folder-contents/folder-contents.service';
import { ApiFolder } from '@core/services/folders/folders.interfaces';
import { FoldersService } from '@core/services/folders/folders.service';
import { ApiContent } from '@core/services/media-library/media-library.interface';
import { ApiVendor } from '@core/services/programmatic/programmatic.interfaces';
import { ProgrammaticService } from '@core/services/programmatic/programmatic.service';
import { ApiWidgetFeed, WidgetKind } from '@core/services/widgets/widgets.interfaces';
import { WidgetsService } from '@core/services/widgets/widgets.service';
import { Channel } from '@features/channels/interfaces';
import { UiThumbnailContent } from '@features/media-library/interfaces';
import {
    ADD_CONTENT_ASSIGNED_TO_DEALER_TAB_ID,
    ADD_CONTENT_CHANNELS_TAB_ID,
    ADD_CONTENT_FLOATING_TAB_ID,
    ADD_CONTENT_PAGE_LIMIT,
    ADD_CONTENT_PROGRAMMATIC_TAB_ID,
    ADD_CONTENT_SELECT_ASSETS_TAB,
    ADD_CONTENT_WIDGETS_TAB_ID,
    PROGRAMMATIC_VENDOR_ID_KEY,
    WIDGET_FEED_ID_KEY,
    WIDGET_KIND_KEY,
} from '@features/playlists/constants';
import { ClientTypeName, PaginationInfoComponent, SearchbarComponent } from '@shared';
import { FileSizePipe } from '@shared/pipes';
import {
    getContentType,
    getUserTraits,
    hasTriggeredConversion,
    isConversionPending,
    withLoading,
} from '@shared/utils';

/** Folders fetched per request — the first page, then one more page per "Show More..." click */
const FOLDERS_PAGE_LIMIT = 10;

/** One tab's fetched list, held so returning to that tab costs no request */
interface TabContentsCache {
    contents: UiThumbnailContent[];
    page: number;
    hasMore: boolean;
    total: number;
}

/** The fields a channel's tile reads its name and thumbnail from */
type ChannelDisplay = Pick<
    UiThumbnailContent,
    'name' | 'title' | 'fileName' | 'src' | 'url' | 'thumbnail'
>;

/**
 * Maps a channel's name and thumbnail onto the fields its tile reads.
 *
 * @param channelName - The channel's display name.
 * @param thumbnailUrl - The channel's thumbnail URL.
 * @returns The tile's name and thumbnail fields.
 */
function toChannelDisplay(channelName: string, thumbnailUrl: string): ChannelDisplay {
    return {
        name: channelName,
        title: channelName,
        fileName: channelName,
        src: thumbnailUrl,
        url: thumbnailUrl,
        thumbnail: thumbnailUrl,
    };
}

@Component({
    selector: 'app-select-assets-modal',
    imports: [
        NgTemplateOutlet,
        PaginationInfoComponent,
        Skeleton,
        ThumbnailItemComponent,
        ThumbnailSkeletonComponent,
        ThumbnailTag,
        SearchbarComponent,
        TabsComponent,
    ],
    templateUrl: './select-assets.component.html',
    changeDetection: ChangeDetectionStrategy.Eager,
    styleUrl: './select-assets.component.scss',
})
export class SelectAssetsComponent {
    /** Manages auto-unscription when component is destroyed */
    private destroyRef = inject(DestroyRef);

    /** Injected add content steps service for steps validation */
    private addContentStepsService = inject(AddContentStepsService);

    /** Injected media library service for fetching media assets */
    private mediaLibraryService = inject(MediaLibraryService);

    /** Injected channel service, backing the Channels tab */
    private channelService = inject(ChannelService);

    /** Injected folders service, backing the Assigned to Dealer tab's folder row */
    private foldersService = inject(FoldersService);

    /** Injected folder contents service, backing the opened folder's grid */
    private folderContentsService = inject(FolderContentsService);

    /** Injected auth service, read for the signed-in role that scopes {@link tabs} */
    private authService = inject(AuthService);

    /** Injected programmatic service, backing the Programmatic Content tab */
    private programmaticService = inject(ProgrammaticService);

    /**
     * Whether the Programmatic Content tab (the active ad vendors) is offered. Off by default —
     * only Configure Slot turns it on, since a vendor can fill a slot but is not media to add.
     */
    public showProgrammaticTab = input<boolean>(false);

    /** Injected widgets service, backing the Widgets tab. */
    private widgetsService = inject(WidgetsService);

    /** Whether the Widgets tab (the widget feeds of the playlist's dealer) is offered. */
    public showWidgetsTab = input<boolean>(false);

    /** Widget type chip picked on the Widgets tab, or empty for all. */
    protected widgetKindFilter = signal<WidgetKind | ''>('');

    /** Drives which tabs {@link tabs} offers for the flow that opened the picker */
    public selectedContentType = input.required<'single' | 'block'>();

    /** Dealer ID passed from consuming component if we were to fetch dealer specific data */
    public dealerId = input<string | null>(null);

    /** Controls the visibility of the tabs */
    public showTabs = input<boolean>(true);

    /** Line under the "Assets" heading. Defaults to the Add Content wizard's own copy. */
    public subtitle = input<string>('Select assets or channel you wish to add to your playlist');

    /** Placeholder of the search field. Defaults to the Add Content wizard's own copy. */
    public searchPlaceholder = input<string>('Search Asset or Channel');

    /**
     * Whether picking an asset replaces whatever was picked before instead of adding to it, and
     * draws the pick as a highlighted border instead of a checkbox — Swap Content's one-asset-at-
     * a-time rule, off by default for the Add Content wizard's normal multi-select.
     */
    public singleSelect = input<boolean>(false);

    /** Whether a block's picked channel stays picked: another channel can swap it but it can't be unticked. */
    public lockChannel = input<boolean>(false);

    /** Whether at least one asset is currently picked — read by a host-owned confirm button. */
    public hasSelection = computed<boolean>(() => this.selectedIds().size > 0);

    /** Holds the debounced search term for searching contents by its filename. Partial or full */
    protected searchTerm = signal<string>('');

    /** Holds the current selected/viewing tab — opens on the first tab {@link tabs} offers */
    protected currentTab = linkedSignal<number>(() => this.tabs()[0]?.id ?? 0);

    /** Holds the contents data */
    protected contents = signal<UiThumbnailContent[]>([]);

    /** Holds the selected content ids */
    protected selectedIds = signal<Set<string>>(new Set());

    /** Holds whether the contents are being fetched */
    protected isLoadingContents = signal<boolean>(false);

    /** Holds the current page for pagination */
    protected page = signal<number>(1);

    /** Holds the limit per page */
    protected limit = signal<number>(ADD_CONTENT_PAGE_LIMIT);

    /** Holds whether there are more pages to load */
    protected hasMore = signal<boolean>(true);

    /** Holds whether it's currently loading more contents via infinite scroll */
    protected isScrolling = signal<boolean>(false);

    /** Total contents the API reports for the active list, shown in the All Assets heading */
    protected totalContents = signal<number>(0);

    /**
     * Unfiltered total of the active tab, shown next to the search result count. `null` while the
     * tab's full list was never fetched, so the caption falls back to the plain heading.
     */
    protected allAssetsTotal = signal<number | null>(null);

    /** Folders owned by {@link dealerId}, shown above the Assigned to Dealer tab's assets */
    protected folders = signal<ApiFolder[]>([]);

    /** Total folders the API reports for the dealer, shown in the Folders heading */
    protected totalFolders = signal<number>(0);

    /** Holds whether the dealer's folders are being fetched */
    protected isLoadingFolders = signal<boolean>(false);

    /** Placeholder count for a folder skeleton row — one page's worth of folder cards */
    protected readonly folderSkeletons = Array.from({ length: FOLDERS_PAGE_LIMIT });

    /** Whether the Folders section is expanded */
    protected isFoldersExpanded = signal<boolean>(true);

    /** Whether the All Assets section is expanded */
    protected isAssetsExpanded = signal<boolean>(true);

    /**
     * Whether the Folders / All Assets sections are drawn — only the Assigned to Dealer tab, search
     * or not (a search filters both sections). Every other view keeps the plain assets grid.
     */
    protected isDealerSectionsView = computed<boolean>(
        () => this.showTabs() && this.currentTab() === ADD_CONTENT_ASSIGNED_TO_DEALER_TAB_ID,
    );

    /** Whether a search term is active */
    protected isSearching = computed<boolean>(() => this.searchTerm().trim().length > 0);

    /**
     * Whether the Folders section is on screen — always on the Assigned to Dealer tab for a
     * dealer-scoped session, so an empty dealer still gets the "No folders" placeholder rather than
     * a missing section.
     *
     * @remarks
     * Admins never get it: the API refuses them a dealer's folders (`GET /api/folders?dealerId=`
     * and `GET /api/folders/{id}/contents` both answer 403). Reads false until the role resolves.
     */
    protected showFolders = computed<boolean>(
        () =>
            this.isDealerSectionsView() &&
            this.authService.isRoleReady() &&
            this.authService.isDealerScoped(),
    );

    /** Folder the user opened from the Folders section; `null` shows the Folders / All Assets view */
    protected openedFolder = signal<ApiFolder | null>(null);

    /** Contents of {@link openedFolder} */
    protected folderContents = signal<UiThumbnailContent[]>([]);

    /** Holds whether the opened folder's contents are being fetched */
    protected isLoadingFolderContents = signal<boolean>(false);

    /** Whether every selectable content of the opened folder is already selected */
    protected isFolderAllSelected = computed<boolean>(() => {
        const selectable = this.folderContents().filter((c) => !this.isPendingConversion(c));
        const selectedIds = this.selectedIds();
        return selectable.length > 0 && selectable.every((c) => selectedIds.has(c.contentId));
    });

    /** Last page of dealer folders fetched, so "Show More..." knows which page to ask for next */
    private foldersPage = signal<number>(1);

    /** Whether the API reports another page of dealer folders */
    protected foldersHasMore = signal<boolean>(false);

    /** Whether the next page of dealer folders is being fetched */
    protected isLoadingMoreFolders = signal<boolean>(false);

    /** Dealer whose folders are already in {@link folders}, so tab switches don't refetch them */
    private foldersDealerId: string | null = null;

    /** Search term {@link folders} was fetched with, so "Show More..." pages the same result */
    private foldersSearchTerm = '';

    /** In-flight page-1 folders request, cancelled when a newer search replaces it */
    private foldersRequest?: Subscription;

    /** In-flight page-1 request of the active list, cancelled when a newer search or tab replaces it */
    private listRequest?: Subscription;

    /**
     * Fetched list per tab, so switching back to a tab restores it instead of refetching.
     *
     * @remarks
     * Lives for as long as the component does. The picker is created behind the modal's own
     * `@if`, so every reopening starts with an empty map and sees fresh data.
     */
    private tabCache = new Map<string, TabContentsCache>();

    /** Scroll offset each tab was left at, keyed like {@link tabCache}, so tabs scroll independently */
    private tabScrollTops = new Map<string, number>();

    /** The list's scroll container, shared by every tab */
    private contentsRef = viewChild<ElementRef<HTMLElement>>('contentsRef');

    /** The search field, emptied by {@link onTabClick} so a search never carries over to another tab */
    private searchbar = viewChild(SearchbarComponent);

    /**
     * Whether the list on screen is a search's results rather than the tab's full list, so clearing
     * a search that was already dropped (see {@link onTabClick}) doesn't reload the tab twice.
     */
    private isShowingSearchResults: boolean = false;

    /** Lets {@link onTabClick} schedule the scroll restore after the new tab renders */
    private injector = inject(Injector);

    /**
     * Ids of every channel the Channels tab has fetched, so a selection can tell a channel apart
     * from a media content — both share the thumbnail shape and the `selectedIds` set.
     */
    private channelIds = new Set<string>();

    /**
     * Every selected content keyed by id, kept apart from the list on screen so a pick made on one
     * tab (or inside a folder) still reaches the draft after switching to another.
     */
    private selectedContents = new Map<string, UiThumbnailContent>();

    /**
     * Tab each selected media content was picked on, so {@link selectedAssets} can scope the
     * Selected Assets section to the active tab instead of every media pick made so far. Channel
     * picks are never tagged — {@link selectedChannels} needs no such split. A pick hydrated from
     * a draft (eg. Modify Block's own) predates this tagging and stays untagged, so it shows on
     * whichever media tab is active.
     */
    private selectedAssetTabIds = new Map<string, number>();

    /**
     * Where a block's channel sat among the picks when it was unchecked, so the next channel picked
     * goes back to that spot instead of to the end. Null once a channel fills it again.
     */
    private vacatedChannelIndex: number | null = null;

    /** Name and thumbnail of every channel listed or fetched, keyed by id, to fill in a draft's channel pick */
    private channelDisplays = new Map<string, ChannelDisplay>();

    /** Channels already requested by id, so a draft's channel pick is fetched once at most */
    private requestedChannelIds = new Set<string>();

    /**
     * Whether the picker opened on a draft already holding picks — Modify Block's own, or ones made
     * before stepping back — which pins them above each tab's grid: the channel on the Channels
     * tab, the media on Assigned to Dealer and Floating Contents.
     */
    protected hasDraftSelection = signal<boolean>(false);

    /** The picked channel, pinned in the Current Channel section whatever page of the grid it is on */
    protected selectedChannels = computed<UiThumbnailContent[]>(() => this.selectedPicks(true));

    /** The block's picked channel, read by the modal to load its details before the Settings step */
    public selectedChannel = computed<UiThumbnailContent | null>(
        () => this.selectedChannels()[0] ?? null,
    );

    /**
     * The picked media belonging to the active tab, pinned in the Selected Assets section
     * whatever page it came from — so Assigned to Dealer and Floating Contents each show only
     * their own picks instead of each other's.
     */
    protected selectedAssets = computed<UiThumbnailContent[]>(() => {
        const activeTab = this.currentTab();
        return this.selectedPicks(false).filter((content) => {
            const pickedTabId = this.selectedAssetTabIds.get(content.contentId);
            return pickedTabId === undefined || pickedTabId === activeTab;
        });
    });

    /** Whether the Current Channel section is drawn above the Channels tab's grid */
    protected showCurrentChannel = computed<boolean>(
        () => this.isChannelsTab() && this.hasDraftSelection(),
    );

    /** Whether the Selected Assets section is drawn on the Assigned to Dealer / Floating Contents tabs */
    protected showSelectedAssets = computed<boolean>(
        () =>
            this.showTabs() &&
            !this.isChannelsTab() &&
            !this.isProgrammaticTab() &&
            this.hasDraftSelection(),
    );

    /**
     * Whether the Programmatic Content tab is the one on screen — it lists its ad networks as rows
     * with a radio, not as thumbnail tiles.
     */
    protected isProgrammaticTab = computed<boolean>(
        () => this.showTabs() && this.currentTab() === ADD_CONTENT_PROGRAMMATIC_TAB_ID,
    );

    /** Whether the Widgets tab is the one on screen. */
    protected isWidgetsTab = computed<boolean>(
        () => this.showTabs() && this.currentTab() === ADD_CONTENT_WIDGETS_TAB_ID,
    );

    /** Placeholder of the search field for the tab on screen. */
    protected activeSearchPlaceholder = computed<string>(() =>
        this.isWidgetsTab() ? 'Search widget feeds' : this.searchPlaceholder(),
    );

    /** Widget type chips with the number of loaded feeds of each type. */
    protected widgetKindChips = computed<
        Array<{ value: WidgetKind | ''; label: string; count: number }>
    >(() => {
        const kinds = this.contents().map((content) => content.metadata?.[WIDGET_KIND_KEY]);
        const countOf = (kind: WidgetKind): number => kinds.filter((item) => item === kind).length;
        return [
            { value: '', label: 'All', count: kinds.length },
            { value: 'weather', label: 'Weather', count: countOf('weather') },
            { value: 'news', label: 'News', count: countOf('news') },
            { value: 'feed', label: 'Feed', count: countOf('feed') },
        ];
    });

    /** Widget feed tiles after the type chip. */
    protected widgetContents = computed<UiThumbnailContent[]>(() => {
        const kind = this.widgetKindFilter();
        return kind
            ? this.contents().filter((content) => content.metadata?.[WIDGET_KIND_KEY] === kind)
            : this.contents();
    });

    /** Whether the Selected Assets section is expanded */
    protected isSelectedAssetsExpanded = signal<boolean>(true);

    /**
     * Tabs offered for the selected content type — `block` gets the full set, `single` drops
     * Channels and keeps Assigned to Dealer and Floating Contents.
     *
     * @remarks
     * A dealer-scoped session never gets Floating Contents. {@link AuthService.isDealerScoped}
     * fails closed, so the tab stays hidden until the role resolves to a non-dealer.
     */
    protected tabs = computed(() => {
        const isBlock = this.selectedContentType() === 'block';
        const isDealer = this.authService.isDealerScoped();

        return ADD_CONTENT_SELECT_ASSETS_TAB.filter((tab) => {
            if (tab.id === ADD_CONTENT_CHANNELS_TAB_ID) return isBlock;
            if (tab.id === ADD_CONTENT_FLOATING_TAB_ID) return !isDealer;
            if (tab.id === ADD_CONTENT_PROGRAMMATIC_TAB_ID) return this.showProgrammaticTab();
            if (tab.id === ADD_CONTENT_WIDGETS_TAB_ID) return this.showWidgetsTab();
            return true;
        });
    });

    /** Whether the Channels tab is the one on screen — read by the modal to scope its channel note */
    public isChannelsTab = computed<boolean>(
        () => this.showTabs() && this.currentTab() === ADD_CONTENT_CHANNELS_TAB_ID,
    );

    /** Emits the selected contents via parent to child trigger/invocation */
    public addContents = output<any>();

    constructor() {
        // A search runs its own list; the tab's cached pages are left alone so clearing the
        // search puts them straight back.
        effect(() => {
            this.searchTerm();
            untracked(() => {
                this.page.set(1);
                this.hasMore.set(true);
            });
        });

        // Initial load and tab switches, served from the cache whenever that tab already ran.
        effect(() => {
            this.currentTab();
            this.showTabs();
            this.dealerId();

            untracked(() => {
                // A search result is never cached, so switching tabs mid-search refetches.
                if (this.activeSearchTerm()) {
                    this.reloadCurrentTab();
                    return;
                }
                this.restoreOrLoadCurrentTab();
            });
        });

        // Dealer folders for the Assigned to Dealer tab, fetched once per dealer and search term.
        effect(() => {
            this.dealerId();
            this.showFolders();

            untracked(() => this.syncDealerFolders());
        });

        // Effect to load selectedIds from draftData if there are
        effect(() => {
            const draftData = this.addContentStepsService.getDraft();
            if (
                draftData?.selectedContents?.selectedItems &&
                draftData?.selectedContents?.selectedItems.length > 0
            ) {
                const selectedItems = draftData.selectedContents.selectedItems;
                const draftTabId = draftData.selectedContents.tabId;
                untracked(() => {
                    this.selectedContents.clear();
                    this.selectedAssetTabIds.clear();
                    selectedItems.forEach((item) =>
                        this.selectedContents.set(item.contentId, item),
                    );
                    this.hasDraftSelection.set(true);

                    // A draft that names its tab (Configure Slot reopening on a filled slot) opens on
                    // that tab, its picks shown there only.
                    if (
                        draftTabId !== undefined &&
                        this.showTabs() &&
                        this.tabs().some((tab) => tab.id === draftTabId)
                    ) {
                        selectedItems.forEach((item) =>
                            this.selectedAssetTabIds.set(item.contentId, draftTabId),
                        );
                        if (this.currentTab() !== draftTabId) this.currentTab.set(draftTabId);
                    }
                });
                this.selectedIds.set(new Set(selectedItems.map((item) => item.contentId)));
                untracked(() => this.hydrateChannelPicks());
            }
        });

        // Set the validity of the current step (step index 0) based on the selected content ids.
        // A block is built around its channel, so it needs one among the picks — one with an id,
        // since a blank one is refused by the API ("contents.0.id must be a UUID").
        effect(() => {
            const selectedIds = [...this.selectedIds()];
            const isValid =
                this.selectedContentType() === 'block'
                    ? selectedIds.some((id) => !!id && this.isChannelPick(id))
                    : selectedIds.length > 0;
            this.addContentStepsService.setStepValidity(0, isValid);
        });

        // Search runs through the active tab's own loader — Channels by channel name, Assigned to
        // Dealer by title within the dealer, Floating Contents by title — so a term follows tab
        // switches and pages on scroll like the plain list. `skip(1)` drops toObservable's initial
        // empty emission; the load effect already fetches the first page.
        toObservable(this.searchTerm)
            .pipe(
                map((term) => term.trim()),
                distinctUntilChanged(),
                skip(1),
                debounceTime(300),
                takeUntilDestroyed(this.destroyRef),
            )
            .subscribe((term) => {
                if (term) {
                    // A new search leaves an opened folder for the filtered Folders / All Assets.
                    this.onCloseFolder();
                    this.reloadCurrentTab();
                } else if (this.isShowingSearchResults) {
                    this.restoreOrLoadCurrentTab();
                }
                this.syncDealerFolders();
            });
    }

    /**
     * Fetches the dealer's folders when the Folders section is on screen and the loaded list
     * doesn't already match the dealer and search term — a search filters them by name.
     *
     * @remarks
     * `foldersDealerId`/`foldersSearchTerm` are stamped the moment a fetch starts (see
     * {@link loadDealerFolders}), not once it succeeds, so switching away from the Assigned to
     * Dealer tab before that fetch resolves cancels it (below) but leaves those markers pointing
     * at a dealer whose folders never actually arrived. Requiring either a non-empty list or a
     * fetch already in flight before trusting the markers means coming back re-fetches instead of
     * settling on the "No folders yet" empty state a cancelled request left behind.
     */
    private syncDealerFolders(): void {
        const dealerId = this.dealerId();
        if (!this.showFolders() || !dealerId) {
            this.foldersRequest?.unsubscribe();
            return;
        }

        const sameQuery =
            dealerId === this.foldersDealerId && this.activeSearchTerm() === this.foldersSearchTerm;
        if (sameQuery && (this.folders().length > 0 || this.isLoadingFolders())) return;

        this.loadDealerFolders(dealerId);
    }

    /** The trimmed search term, or an empty string when no search is active */
    private activeSearchTerm(): string {
        return this.searchTerm().trim();
    }

    /** Refetches the active tab from page 1, bypassing the cache — used while a search is active */
    private reloadCurrentTab(): void {
        this.isShowingSearchResults = true;
        this.page.set(1);
        this.contents.set([]);
        this.hasMore.set(true);
        this.totalContents.set(0);
        this.allAssetsTotal.set(this.tabCache.get(this.cacheKey())?.total ?? null);
        this.loadCurrentTab(false);
    }

    /**
     * Title filter for media-library requests while a search is active.
     *
     * @returns The `_ilike` filter on `title`, or `undefined` with no search term.
     */
    private titleSearchFilters(): Record<string, unknown> | undefined {
        const term = this.activeSearchTerm();
        return term ? { title: { _ilike: term } } : undefined;
    }

    /**
     * Subscribes a page request of the active list, cancelling whatever page request — initial or
     * append — is still running so a slow response for an older search, tab, or scroll/Show More
     * page can't overwrite a newer one. Only one of these is ever meant to be in flight at a time,
     * append included: an append left untracked here is exactly what let a Floating Contents
     * "Show More" page land after switching back to Assigned to Dealer, appending onto whatever
     * `contents` held by the time it finally resolved.
     *
     * @param request - The page request, already piped through loading/error handling.
     * @param apply - Writes the response onto the list signals.
     */
    private runListRequest<T>(request: Observable<T>, apply: (res: T) => void): void {
        this.listRequest?.unsubscribe();
        this.listRequest = request.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(apply);
    }

    /**
     * Puts the active tab's list back on screen — from the cache when that tab has already been
     * fetched, otherwise from the network.
     *
     * @remarks
     * Cancels whatever page-1 request is still in flight either way, cache hit included — without
     * this, switching away from a tab before its request resolves, then back to a cached one,
     * left that request running; its late response (`runListRequest`'s `apply`) would still land,
     * overwriting the restored tab's `contents`/`hasMore`/`totalContents` with the abandoned tab's
     * data and caching it under whatever tab happens to be active by the time it arrives.
     */
    private restoreOrLoadCurrentTab(): void {
        this.isShowingSearchResults = false;
        this.listRequest?.unsubscribe();
        this.isLoadingContents.set(false);
        this.isScrolling.set(false);

        const cached = this.tabCache.get(this.cacheKey());

        if (cached) {
            this.contents.set(cached.contents);
            this.page.set(cached.page);
            this.hasMore.set(cached.hasMore);
            this.totalContents.set(cached.total);
            this.allAssetsTotal.set(cached.total);
            return;
        }

        this.page.set(1);
        this.contents.set([]);
        this.hasMore.set(true);
        this.totalContents.set(0);
        this.loadCurrentTab(false);
    }

    /**
     * Dispatches the request the active tab needs — a tabbed picker filters by tab, an untabbed
     * one merges floating and dealer contents, or lists only the dealer's own when one is signed
     * in.
     *
     * @param append - Whether the result is appended to the list (infinite scroll) or replaces it.
     */
    private loadCurrentTab(append: boolean): void {
        if (this.showTabs()) {
            if (this.currentTab() === ADD_CONTENT_CHANNELS_TAB_ID) {
                this.loadChannels(append);
            } else if (this.currentTab() === ADD_CONTENT_PROGRAMMATIC_TAB_ID) {
                this.loadProgrammaticVendors();
            } else if (this.currentTab() === ADD_CONTENT_WIDGETS_TAB_ID) {
                this.loadWidgetFeeds();
            } else if (this.currentTab() === ADD_CONTENT_FLOATING_TAB_ID) {
                // Same endpoint and `null` dealer id the content library sidebar's own Floating
                // Contents list uses — `loadContents` below hits the plain, dealer-unaware list
                // endpoint instead, which doesn't share floating's "not assigned to any dealer"
                // meaning.
                this.loadFloatingAndDealerContents(null, append);
            } else {
                this.loadContents(this.currentTab(), append);
            }
            return;
        }

        const userTrait = getUserTraits();
        if (userTrait?.data.clientTypeName !== ClientTypeName.DEALER) {
            this.loadFloatingAndDealerContents(this.dealerId(), append);
            return;
        }

        if (!userTrait.data.userId) {
            return;
        }

        this.loadDealerContents(userTrait.data.userId, append);
    }

    /**
     * Dealer the search is scoped to — the playlist owner passed in, or the signed-in dealer when
     * none is.
     */
    private searchDealerId(): string | undefined {
        const dealerId = this.dealerId();
        if (dealerId) return dealerId;

        const userTrait = getUserTraits();
        return userTrait?.data.clientTypeName === ClientTypeName.DEALER
            ? userTrait.data.userId
            : undefined;
    }

    /**
     * Stores the active tab's list so coming back to it costs no request. Search results are left
     * out — the cache only ever holds a tab's unfiltered list.
     */
    private cacheCurrentTab(): void {
        if (this.activeSearchTerm()) return;

        this.allAssetsTotal.set(this.totalContents());
        this.tabCache.set(this.cacheKey(), {
            contents: this.contents(),
            page: this.page(),
            hasMore: this.hasMore(),
            total: this.totalContents(),
        });
    }

    /**
     * Loads the next page of the active list — the All Assets "Show More..." counterpart to the
     * infinite scroll in {@link onScroll}.
     */
    protected onShowMoreAssets(): void {
        if (!this.hasMore() || this.isScrolling() || this.isLoadingContents()) return;

        this.page.update((p) => p + 1);
        this.loadCurrentTab(true);
    }

    /**
     * Cache key for the list currently on screen. An untabbed picker holds one merged list rather
     * than a per-tab one, and the dealer scopes the query, so both go into the key.
     */
    private cacheKey(): string {
        return `${this.showTabs() ? this.currentTab() : 'all'}-${this.dealerId() ?? ''}`;
    }

    /**
     * Handles checking/unchecking content checkbox (thumbnail item checkbox)
     */
    protected onSelectionToggle(contentId: string): void {
        const content = this.knownContents().find((c) => c.contentId === contentId);
        if (content && this.isPendingConversion(content)) {
            return;
        }

        if (this.singleSelect()) {
            const alreadyPicked = this.selectedIds().has(contentId);
            this.selectedContents.clear();
            this.selectedAssetTabIds.clear();
            if (alreadyPicked) {
                this.selectedIds.set(new Set());
            } else {
                if (content) {
                    this.selectedContents.set(contentId, content);
                    this.tagSelectedAsset(contentId);
                }
                this.selectedIds.set(new Set([contentId]));
            }
            return;
        }

        const currentSelectedIds = this.selectedIds();
        const ids = [...currentSelectedIds];
        const isBlock = this.selectedContentType() === 'block';

        if (currentSelectedIds.has(contentId)) {
            if (isBlock && this.lockChannel() && this.isChannelPick(contentId)) return;
            if (isBlock && this.isChannelPick(contentId)) {
                this.vacatedChannelIndex = ids.indexOf(contentId);
            }
            this.selectedContents.delete(contentId);
            this.selectedAssetTabIds.delete(contentId);
            this.selectedIds.set(new Set(ids.filter((id) => id !== contentId)));
            return;
        }

        // A block holds one channel, so picking a channel swaps out any channel already chosen.
        const isSingleChannelPick = isBlock && this.channelIds.has(contentId);
        const replacedIds = isSingleChannelPick ? ids.filter((id) => this.isChannelPick(id)) : [];
        const keptIds = ids.filter((id) => !replacedIds.includes(id));
        replacedIds.forEach((id) => {
            this.selectedContents.delete(id);
            this.selectedAssetTabIds.delete(id);
        });
        if (content) {
            this.selectedContents.set(contentId, content);
            this.tagSelectedAsset(contentId);
        }

        // The new channel takes the old one's place in the play order instead of going last.
        const channelSlot = replacedIds.length
            ? ids.indexOf(replacedIds[0])
            : isSingleChannelPick
              ? this.vacatedChannelIndex
              : null;
        keptIds.splice(channelSlot ?? keptIds.length, 0, contentId);
        if (isSingleChannelPick) this.vacatedChannelIndex = null;
        this.selectedIds.set(new Set(keptIds));
    }

    /**
     * @private
     * @description Tags a freshly made pick with the active tab so selectedAssets can scope to it.
     * @param contentId - Id of the freshly picked content, already in `selectedContents`.
     */
    private tagSelectedAsset(contentId: string): void {
        if (this.isChannelPick(contentId)) return;
        this.selectedAssetTabIds.set(contentId, this.currentTab());
    }

    /**
     * Whether a pick is a channel — the draft's own picks included, whose channel may not be in
     * {@link channelIds} until the Channels tab is fetched.
     *
     * @param id - Id of the picked item.
     * @returns True for a channel.
     */
    private isChannelPick(id: string): boolean {
        return this.channelIds.has(id) || this.selectedContents.get(id)?.type === 'feed';
    }

    /**
     * The picks of one kind, in the order they were picked.
     *
     * @param channels - True for the channel picks, false for the media ones.
     * @returns The matching picks.
     */
    private selectedPicks(channels: boolean): UiThumbnailContent[] {
        return [...this.selectedIds()]
            .filter((id) => this.isChannelPick(id) === channels)
            .map((id) => this.selectedContents.get(id))
            .filter((content): content is UiThumbnailContent => !!content);
    }

    /**
     * Fills in the name and thumbnail of a draft's channel pick that came without them — eg. when
     * the block response leaves them out — from the Channels tab's fetched pages, or from
     * `GET /api/channels/{id}` when the channel isn't on one.
     */
    private hydrateChannelPicks(): void {
        let changed = false;

        this.selectedIds().forEach((id) => {
            const pick = this.selectedContents.get(id);
            if (!id || pick?.type !== 'feed' || !this.lacksChannelDisplay(pick)) return;

            const display = this.channelDisplays.get(id);
            if (!display) {
                this.loadChannelDisplay(id);
                return;
            }

            this.selectedContents.set(id, { ...pick, ...display });
            changed = true;
        });

        // `selectedContents` is a plain map, so the selection is re-set for `selectedChannels` to redraw.
        if (changed) this.selectedIds.update((ids) => new Set(ids));
    }

    /**
     * Whether a channel pick is missing the name or thumbnail its tile draws.
     *
     * @param pick - The channel pick.
     * @returns True when either is missing.
     */
    private lacksChannelDisplay(pick: UiThumbnailContent): boolean {
        return !pick.thumbnail || !pick.name || pick.name === '—';
    }

    /**
     * Handles the tab click event. A search belongs to the tab it was typed on, so switching tabs
     * clears it and the next tab opens on its full list.
     *
     * @param tabId - The selected tab id to switch to
     */
    protected onTabClick(tabId: number): void {
        const container = this.contentsRef()?.nativeElement;
        if (container && !this.isShowingSearchResults) {
            this.tabScrollTops.set(this.cacheKey(), container.scrollTop);
        }

        if (tabId !== this.currentTab()) {
            this.searchbar()?.clear();
            this.searchTerm.set('');
        }

        this.openedFolder.set(null);
        this.currentTab.set(tabId);

        // The container is shared, so without this the new tab opens at the old tab's offset.
        afterNextRender(
            () => {
                const target = this.contentsRef()?.nativeElement;
                if (target) target.scrollTop = this.tabScrollTops.get(this.cacheKey()) ?? 0;
            },
            { injector: this.injector },
        );
    }

    /**
     * Opens a folder from the Folders section, swapping the Folders / All Assets view for the
     * folder's own contents.
     *
     * @param folder - The folder to open.
     */
    protected onOpenFolder(folder: ApiFolder): void {
        this.openedFolder.set(folder);
        this.folderContents.set([]);
        this.loadFolderContents(folder.folderId);
    }

    /**
     * Number of contents in a folder — the API's `itemCount`, falling back to `contentCount`.
     *
     * @param folder - The folder to count.
     * @returns The folder's item count, or 0 when neither field is sent.
     */
    protected getFolderItemCount(folder: ApiFolder): number {
        return folder.itemCount ?? folder.contentCount ?? 0;
    }

    /** Leaves the opened folder and returns to the Folders / All Assets view */
    protected onCloseFolder(): void {
        this.openedFolder.set(null);
        this.folderContents.set([]);
    }

    /**
     * Selects every selectable content of the opened folder, or clears them when all of them are
     * already selected.
     */
    protected onToggleSelectAllFolderContents(): void {
        const selectable = this.folderContents().filter(
            (content) => !this.isPendingConversion(content),
        );
        const folderIds = selectable.map((content) => content.contentId);
        const currentSelectedIds = this.selectedIds();

        if (this.isFolderAllSelected()) {
            folderIds.forEach((id) => {
                this.selectedContents.delete(id);
                this.selectedAssetTabIds.delete(id);
            });
            this.selectedIds.set(
                new Set([...currentSelectedIds].filter((id) => !folderIds.includes(id))),
            );
            return;
        }

        selectable.forEach((content) => {
            this.selectedContents.set(content.contentId, content);
            this.tagSelectedAsset(content.contentId);
        });
        this.selectedIds.set(new Set([...currentSelectedIds, ...folderIds]));
    }

    /**
     * Public method to save the current data to the draft (in-memory only)
     */
    public saveDataToDraft(): void {
        const selectedItems = this.getSelectedContents();
        this.addContentStepsService.updateDraft('selectedContents', {
            selectedItems,
            ...(this.showTabs() ? { tabId: this.pickedTabId(selectedItems) } : {}),
        });
    }

    /**
     * The tab the picks were made on — the first pick's own tab when known, else the tab on
     * screen. Saved with the draft so a picker reopened on it opens there.
     *
     * @param selectedItems - The picks, in order.
     */
    private pickedTabId(selectedItems: UiThumbnailContent[]): number {
        const first = selectedItems[0];
        return (first && this.selectedAssetTabIds.get(first.contentId)) ?? this.currentTab();
    }

    /**
     * A public method to emit the selected contents via parent invocation
     */
    public emitSelectedContents(): void {
        this.addContents.emit(this.getSelectedContents());
    }

    /**
     * Every selected content across all tabs and folders, in the order it was picked — also read
     * by the modal to tell whether closing would lose picks not yet saved to the draft.
     *
     * @returns The selected contents.
     */
    public getSelectedContents(): UiThumbnailContent[] {
        return [...this.selectedIds()]
            .map((id) => this.selectedContents.get(id))
            .filter((content): content is UiThumbnailContent => !!content);
    }

    /**
     * Every content the picker currently holds — the active list plus the opened folder's — with
     * duplicates dropped, so a selection made inside a folder survives into the draft.
     */
    private knownContents(): UiThumbnailContent[] {
        const byId = new Map<string, UiThumbnailContent>();
        [...this.contents(), ...this.folderContents()].forEach((content) =>
            byId.set(content.contentId, content),
        );
        return [...byId.values()];
    }

    /**
     * Maps API contents onto the thumbnail shape the assets grid renders.
     *
     * @param contents - The contents data from API response
     * @returns The mapped thumbnail contents.
     */
    private toUiContents(contents: ApiContent[]): UiThumbnailContent[] {
        return contents.map((item) => {
            const { fileType, ...rest } = item;
            return {
                ...rest,
                id: item.contentId,
                name: item.title ?? item.fileName,
                ownerName: item.ownerName,
                type: getContentType(item.fileType),
                src: item.url,
                size: new FileSizePipe().transform(item.fileSize),
                duration: item.duration?.toString(),
                modified: item.createdAt ? new Date(item.createdAt) : undefined,
                createdAt: item.createdAt,
            } as UiThumbnailContent;
        });
    }

    /**
     * Maps API response to UI requirements
     *
     * @param contents - The contents data from API response
     * @param append - Whether to append to existing contents or replace
     */
    private mapDataToUi(contents: ApiContent[], append = false): void {
        const mapped = this.toUiContents(contents);

        if (append) {
            this.contents.update((current) => [...current, ...mapped]);
        } else {
            this.contents.set(mapped);
        }
    }

    /** ============================ API Calls ================================== */

    /**
     * Retrieves media library assets tailored to the active tab.
     * Applies dealer-specific filters when the primary tab (ID: 0) is selected.
     * @param tabId - The unique identifier of the selected view tab.
     * @param append - Whether to append the new data to the existing contents list.
     */
    private loadContents(tabId: number, append = false): void {
        const isDealerTab = tabId === ADD_CONTENT_ASSIGNED_TO_DEALER_TAB_ID;
        const dealerId = isDealerTab ? this.searchDealerId() : undefined;

        const loadingSignal = append ? this.isScrolling : this.isLoadingContents;

        const request = this.mediaLibraryService
            .getContents({
                dealerId,
                // The Assigned to Dealer tab lists every dealer asset, foldered ones included.
                ...(isDealerTab ? { excludeFoldered: false } : {}),
                filters: this.titleSearchFilters(),
                page: this.page(),
                limit: this.limit(),
            })
            .pipe(
                withLoading(loadingSignal),
                catchError(() => EMPTY),
            );

        this.runListRequest(request, (res) => {
            this.mapDataToUi(res.data, append);
            this.hasMore.set(res.meta.pagination.hasNextPage);
            this.totalContents.set(res.meta.pagination.totalCount);
            this.cacheCurrentTab();
        });
    }

    /**
     * Loads a page of the folders owned by the given dealer for the Assigned to Dealer tab, filtered
     * by folder name while a search is active.
     *
     * @param dealerId - The dealer id the folders are filtered by.
     * @param append - Whether the page is added to the folders already loaded ("Show More...").
     */
    private loadDealerFolders(dealerId: string, append = false): void {
        const term = append ? this.foldersSearchTerm : this.activeSearchTerm();
        this.foldersDealerId = dealerId;
        this.foldersSearchTerm = term;
        const page = append ? this.foldersPage() + 1 : 1;

        if (!append) {
            this.foldersRequest?.unsubscribe();
            this.folders.set([]);
            this.foldersHasMore.set(false);
            this.totalFolders.set(0);
        }

        const subscription = this.foldersService
            .getAll({
                dealerId,
                ...(term ? { filters: { folderName: { _ilike: term } } } : {}),
                page,
                limit: FOLDERS_PAGE_LIMIT,
            })
            .pipe(
                withLoading(append ? this.isLoadingMoreFolders : this.isLoadingFolders),
                catchError(() => {
                    if (!append) this.foldersDealerId = null;
                    return EMPTY;
                }),
                takeUntilDestroyed(this.destroyRef),
            )
            .subscribe((res) => {
                this.folders.update((current) => (append ? [...current, ...res.data] : res.data));
                this.foldersPage.set(res.meta.pagination.page ?? page);
                this.foldersHasMore.set(res.meta.pagination.hasNextPage);
                this.totalFolders.set(res.meta.pagination.totalCount);
            });

        if (!append) this.foldersRequest = subscription;
    }

    /** Loads the next page of dealer folders into the Folders grid */
    protected onShowMoreFolders(): void {
        const dealerId = this.foldersDealerId;
        if (!dealerId || !this.foldersHasMore() || this.isLoadingMoreFolders()) return;

        this.loadDealerFolders(dealerId, true);
    }

    /**
     * Loads the contents placed inside a folder.
     *
     * @param folderId - The folder id.
     */
    private loadFolderContents(folderId: string): void {
        this.folderContentsService
            .getByFolder(folderId, this.limit())
            .pipe(
                withLoading(this.isLoadingFolderContents),
                catchError(() => EMPTY),
                takeUntilDestroyed(this.destroyRef),
            )
            .subscribe((contents) => {
                // Ignore a late response for a folder the user has already left.
                if (this.openedFolder()?.folderId !== folderId) return;
                this.folderContents.set(this.toUiContents(contents));
            });
    }

    /**
     * Loads a page of channels for the Channels tab.
     *
     * @remarks
     * Channels come from the channels API rather than the media library, so they are mapped onto
     * the same thumbnail shape the grid already renders.
     *
     * @param append - Whether to append the new data to the existing contents list.
     */
    private loadChannels(append = false): void {
        const loadingSignal = append ? this.isScrolling : this.isLoadingContents;
        const term = this.activeSearchTerm();

        const request = this.channelService
            .getChannels({
                ...(term ? { filters: { channelName: { _ilike: term } } } : {}),
                page: this.page(),
                limit: this.limit(),
            })
            .pipe(
                withLoading(loadingSignal),
                catchError(() => EMPTY),
            );

        this.runListRequest(request, (res) => {
            this.mapChannelsToUi(res.data, append);
            this.hasMore.set(res.meta.pagination.hasNextPage);
            this.totalContents.set(res.meta.pagination.totalCount);
            this.cacheCurrentTab();
        });
    }

    /**
     * Loads the Programmatic Content tab: the active ad vendors, filtered by name while a search
     * is on. The vendors list is not paged, so it arrives whole and there is never a next page.
     */
    private loadProgrammaticVendors(): void {
        const term = this.activeSearchTerm().toLowerCase();

        const request = this.programmaticService.getVendors().pipe(
            withLoading(this.isLoadingContents),
            catchError(() => EMPTY),
        );

        this.runListRequest(request, (vendors) => {
            const mapped = vendors
                .filter((vendor) => vendor.isActive)
                .filter((vendor) => !term || vendor.name.toLowerCase().includes(term))
                .map((vendor) => this.toVendorTile(vendor));

            this.contents.set(mapped);
            this.hasMore.set(false);
            this.totalContents.set(mapped.length);
            this.cacheCurrentTab();
        });
    }

    /**
     * Loads the Widgets tab: the widget feeds of the playlist's dealer, filtered by title while a
     * search is on. The list is not paged.
     */
    private loadWidgetFeeds(): void {
        const term = this.activeSearchTerm().toLowerCase();
        const dealerId = this.searchDealerId();

        const request = this.widgetsService.getFeeds(dealerId ? { dealerId } : {}).pipe(
            withLoading(this.isLoadingContents),
            catchError(() => EMPTY),
        );

        this.runListRequest(request, (feeds) => {
            const mapped = feeds
                .filter((feed) => !term || feed.title.toLowerCase().includes(term))
                .map((feed) => this.toWidgetTile(feed));

            this.contents.set(mapped);
            this.hasMore.set(false);
            this.totalContents.set(mapped.length);
            this.cacheCurrentTab();
        });
    }

    /**
     * Maps a widget feed onto the item shape the picker selects from. It carries its feed id and
     * kind in `metadata`, so the host adds it as a widget.
     *
     * @param feed - The widget feed from the API.
     * @returns The tile.
     */
    private toWidgetTile(feed: ApiWidgetFeed): UiThumbnailContent {
        return {
            id: feed.feedId,
            contentId: feed.feedId,
            name: feed.title,
            title: feed.title,
            fileName: feed.title,
            src: feed.thumbnailUrl ?? '',
            url: feed.thumbnailUrl ?? '',
            thumbnail: feed.thumbnailUrl ?? '',
            description: feed.description,
            type: 'image',
            duration: 0,
            metadata: { [WIDGET_FEED_ID_KEY]: feed.feedId, [WIDGET_KIND_KEY]: feed.kind },
            fileSize: 0,
            isProtected: false,
            isConverted: true,
            createdAt: feed.createdAt,
            modified: new Date(feed.createdAt),
        } as UiThumbnailContent;
    }

    /**
     * Reads the widget kind a tile carries, or null for any other tile.
     *
     * @param content - Tile.
     * @returns The widget kind.
     */
    protected widgetKindOf(content: UiThumbnailContent): string | null {
        const kind = content.metadata?.[WIDGET_KIND_KEY];
        return typeof kind === 'string' ? kind : null;
    }

    /**
     * Maps an ad vendor onto the item shape the picker selects from. A vendor has no media, so the
     * Programmatic Content tab draws it as a row (name, description, radio), not a tile. It carries
     * its vendor id in `metadata` under {@link PROGRAMMATIC_VENDOR_ID_KEY} for the host to
     * recognise.
     *
     * @param vendor - The vendor from the API.
     */
    private toVendorTile(vendor: ApiVendor): UiThumbnailContent {
        return {
            id: vendor.vendorId,
            contentId: vendor.vendorId,
            name: vendor.name,
            title: vendor.name,
            fileName: vendor.name,
            src: '',
            url: '',
            thumbnail: '',
            description: vendor.description,
            type: 'unknown',
            duration: 0,
            metadata: { [PROGRAMMATIC_VENDOR_ID_KEY]: vendor.vendorId },
            fileSize: 0,
            isProtected: false,
            // Vendors never go through video conversion, so the grid must not badge them.
            isConverted: true,
            createdAt: vendor.createdAt,
            modified: vendor.createdAt ? new Date(vendor.createdAt) : undefined,
        } as UiThumbnailContent;
    }

    /**
     * Maps channels onto the thumbnail shape the assets grid renders.
     *
     * @remarks
     * A channel carries none of a media content's file fields, so the ones the grid and the
     * selection handlers read are filled in and the rest left at neutral values.
     *
     * @param channels - The channels from the API response.
     * @param append - Whether to append to existing contents or replace.
     */
    private mapChannelsToUi(channels: Channel[], append = false): void {
        channels.forEach((channel) => {
            this.channelIds.add(channel.channelId);
            this.channelDisplays.set(
                channel.channelId,
                toChannelDisplay(channel.channelName, channel.thumbnailUrl),
            );
        });

        const mapped = channels.map((channel) => {
            return {
                id: channel.channelId,
                contentId: channel.channelId,
                ...toChannelDisplay(channel.channelName, channel.thumbnailUrl),
                description: channel.description,
                ownerId: channel.createdBy,
                ownerName: channel.createdBy,
                type: 'feed',
                duration: channel.duration,
                totalContents: channel.totalContents?.toString(),
                metadata: channel.metadata ?? {},
                fileSize: 0,
                isProtected: false,
                // Channels never go through video conversion, so the grid must not badge them.
                isConverted: true,
                createdAt: channel.createdAt,
                modified: channel.createdAt ? new Date(channel.createdAt) : undefined,
            } as UiThumbnailContent;
        });

        if (append) {
            this.contents.update((current) => [...current, ...mapped]);
        } else {
            this.contents.set(mapped);
        }

        this.hydrateChannelPicks();
    }

    /**
     * Fetches one channel's name and thumbnail for a draft's channel pick that came without them.
     *
     * @param channelId - The picked channel's id.
     */
    private loadChannelDisplay(channelId: string): void {
        if (this.requestedChannelIds.has(channelId)) return;
        this.requestedChannelIds.add(channelId);

        this.channelService
            .getChannelById(channelId)
            .pipe(
                map((res) => res.data),
                catchError(() => EMPTY),
                takeUntilDestroyed(this.destroyRef),
            )
            .subscribe((channel) => {
                this.channelDisplays.set(
                    channelId,
                    toChannelDisplay(channel.channelName, channel.thumbnailUrl),
                );
                this.hydrateChannelPicks();
            });
    }

    /**
     * Load floating contents and optionally load contents assigned to a specific dealer if dealerId is passed.
     *
     * @param dealerId - An optional dealerId to fetch both floating contents and dealer's content.
     * @param append - Whether to append the new data to the existing contents list.
     */
    private loadFloatingAndDealerContents(dealerId: string | null, append = false): void {
        const loadingSignal = append ? this.isScrolling : this.isLoadingContents;

        const request = this.mediaLibraryService
            .getFloatingContents(dealerId, {
                filters: this.titleSearchFilters(),
                page: this.page(),
                limit: this.limit(),
            })
            .pipe(
                withLoading(loadingSignal),
                catchError(() => EMPTY),
            );

        this.runListRequest(request, (res) => {
            this.mapDataToUi(res.data, append);
            this.hasMore.set(res.meta.pagination.hasNextPage);
            this.totalContents.set(res.meta.pagination.totalCount);
            this.cacheCurrentTab();
        });
    }

    /**
     * Load dealer contents. Filters only dealer contents that are assigned or uploaded by the dealer.
     *
     * @param dealerId - The dealer id for filtering the contents assigned to the given id
     * @param append - Whether to append the new data to the existing contents list
     */
    private loadDealerContents(dealerId: string, append = false): void {
        const loadingSignal = append ? this.isScrolling : this.isLoadingContents;

        const filters = this.titleSearchFilters();
        const pageParams = { page: this.page(), limit: this.limit() };

        // `getDealerContents` owns its `filters` param, so a search goes through the plain list
        // endpoint scoped by `?dealerId=` instead.
        const request = (
            filters
                ? this.mediaLibraryService.getContents({ dealerId, filters, ...pageParams })
                : this.mediaLibraryService.getDealerContents(dealerId, pageParams)
        ).pipe(
            withLoading(loadingSignal),
            catchError(() => EMPTY),
        );

        this.runListRequest(request, (res) => {
            this.mapDataToUi(res.data, append);
            this.hasMore.set(res.meta.pagination.hasNextPage);
            this.totalContents.set(res.meta.pagination.totalCount);
            this.cacheCurrentTab();
        });
    }

    /**
     * Determines whether the content is currently undergoing video conversion.
     * Excluding the socket because select-assets doesn't use WebSocket tracking.
     */
    protected isPendingConversion(content: UiThumbnailContent): boolean {
        const isVideo = content.type === 'video';
        if (!isVideo) return false;

        return isConversionPending(content.isConverted, hasTriggeredConversion(content.metadata));
    }
}
