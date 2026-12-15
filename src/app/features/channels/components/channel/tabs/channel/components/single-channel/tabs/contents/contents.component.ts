/** Angular Imports */
import { DatePipe, isPlatformBrowser } from '@angular/common';
import {
    afterNextRender,
    Component,
    computed,
    effect,
    ElementRef,
    HostListener,
    inject,
    Injector,
    input,
    model,
    NgZone,
    output,
    PLATFORM_ID,
    signal,
    untracked,
    viewChild,
    viewChildren,
} from '@angular/core';

/** Third Party Imports */
import { Button, Skeleton, ThumbnailTag, UploadFile } from '@ntv360/component-pantry';

/** Shared Imports */
import {
    AuthLoaderComponent,
    ChannelLibraryGalleryComponent,
    SavingModalComponent,
    SearchbarComponent,
    UploaderComponent,
} from '@shared/components';
// Imported by direct path: pulling it out of the `@shared/components` barrel makes the compiler
// unable to evaluate this component's `imports` array statically, which then reports
// `app-ai-image-modal` as an unknown element.
import { AiImageModalComponent } from '@shared/components/ai-image-modal/ai-image-modal.component';
import { ChannelLibraryThumbnailConfig } from '@shared/components/channel-library-gallery/channel-library-gallery.component';
import { SVG_ICONS } from '@shared/constants';
import { DEFAULT_OUTLINE_BTN_CONFIG, UIChannelLibraryItem } from '@shared/interfaces';
import { getSkeletonArray } from '@shared/utils';

/** Local Imports */
import { GenreObject } from '@features/channels/components/channel/channels-list/channels-list.interfaces';
import {
    EditDurationModalComponent,
    EditDurationSaveEvent,
} from '../../components/edit-duration-modal/edit-duration-modal.component';
import {
    CONTENT_DETAIL_ROUTE,
    CONTENT_GRID_COLUMNS,
    CONTENT_GRID_SKELETON_COUNT,
    GENRE_TAG_COLORS,
} from '../../single-channel.constants';
import {
    SingleChannelContentItem,
    SingleChannelDetail,
    SingleChannelMediaTypeFilter,
} from '../../single-channel.interfaces';
import { ContentListComponent } from './content-list/content-list.component';

@Component({
    selector: 'app-channel-contents',
    standalone: true,
    imports: [
        AiImageModalComponent,
        AuthLoaderComponent,
        Button,
        ChannelLibraryGalleryComponent,
        ContentListComponent,
        DatePipe,
        EditDurationModalComponent,
        SavingModalComponent,
        SearchbarComponent,
        Skeleton,
        ThumbnailTag,
        UploaderComponent,
    ],
    templateUrl: './contents.component.html',
    styleUrl: './contents.component.scss',
})
export class ChannelContentsComponent {
    /**
     * The grid gallery's own instance, only present while {@link viewMode} is `'grid'`.
     *
     * @remarks
     * The pantry tracks each tile's checked state internally, independent of our own
     * `selectedItemIds` — clearing our signal alone leaves the tiles visually checked, so
     * clearing the selection also calls the gallery's `clearSelection()` directly.
     */
    private galleryRef = viewChild(ChannelLibraryGalleryComponent);

    /** The preview panel, measured so the content card can be sized to match it — see below. */
    private previewPanelRef = viewChild<ElementRef<HTMLElement>>('previewPanel');

    /** The AI thumbnail generator, opened from the channel info card's sparkles button. */
    private aiImageModal = viewChild<AiImageModalComponent>('aiImageModal');

    /** Whether the component is running in a browser environment (no `ResizeObserver` on the server). */
    private isBrowser = isPlatformBrowser(inject(PLATFORM_ID));

    /** Host element, used to detect outside clicks that should close the genre popover */
    private elementRef = inject(ElementRef);

    /** Injector for `afterNextRender` calls made outside the constructor */
    private injector = inject(Injector);

    /** Ng Zone, used to bring the genre row's ResizeObserver callback back into change detection */
    private ngZone = inject(NgZone);

    /** The genre tag row, measured so tags can be fit to one line before overflowing */
    public genreRowRef = viewChild<ElementRef<HTMLElement>>('genreRow');

    /** Measured width of the genre row container, used for width-based overflow fitting */
    private genreRowWidth = signal<number>(0);

    /**
     * Hidden probe tags — one per genre, rendered off-screen in the exact same markup as the
     * real ones — measured for their real widths rather than estimated from character count, so
     * the fit matches the row's actual rendered pixels regardless of the tag component's own
     * font/padding.
     */
    private genreMeasureTags = viewChildren('genreMeasureTag', { read: ElementRef<HTMLElement> });

    /** Hidden probe for the "+N more" trigger's real width */
    private genreMeasureTrigger = viewChild<ElementRef<HTMLElement>>('genreMeasureTrigger');

    /** How many genres (from the start) actually fit the measured row width */
    private visibleGenreCount = signal<number>(0);

    /** The channel being viewed — drives the channel info card */
    public channel = input<SingleChannelDetail | null>(null);

    /** Hides every control that changes the channel or its contents (Dealer and Dealer Admin) */
    public readOnly = input<boolean>(false);

    /** Contents loaded for the channel, rendered as the thumbnail grid */
    public contents = input<SingleChannelContentItem[]>([]);

    /** Total contents reported by the API, for the "All contents" count */
    public totalContentsCount = input<number>(0);

    /** Whether the channel detail / content grid is loading */
    public isLoading = input<boolean>(false);

    /** Whether the API reports another page of contents after the ones loaded */
    public hasMoreContents = input<boolean>(false);

    /** Whether another page of contents is in flight */
    public isLoadingMoreContents = input<boolean>(false);

    /**
     * Whether Reorder's full-content fetch is in flight — swaps the grid/list for the pantry
     * `LogoLoader` (via `app-auth-loader`) rather than the paginated skeleton, which doesn't read
     * right for a request that's about to replace the whole list, filters and all.
     */
    public isPreparingReorder = input<boolean>(false);

    /** Whether the new order is being saved — spins Save and locks Cancel meanwhile */
    public isSavingReorder = input<boolean>(false);

    /** Whether Mark All's full-content fetch is in flight — the current grid/list stays shown meanwhile. */
    public isPreparingMarkAll = input<boolean>(false);

    /** Ids the page has actually finished deleting — drops them from selection once reported back. */
    public deletedIds = input<string[]>([]);

    /**
     * Emits the ids of the content items a delete was requested for — the toolbar's Bulk Delete,
     * or one item's per-tile Delete action, which reuses this the same way with a single id.
     */
    public bulkDeleteRequested = output<string[]>();

    /** Emits an image content item's new duration once Save is pressed in the edit modal */
    public editDurationRequested = output<EditDurationSaveEvent>();

    /** Emits when the next page of contents should be fetched */
    public loadMoreRequested = output<void>();

    /** Emits the search term after the searchbar's own debounce, for a server-side refetch */
    public searchChanged = output<string>();

    /** Emits the selected media-type filter, for a server-side refetch */
    public mediaTypeChanged = output<SingleChannelMediaTypeFilter>();

    /** Emits the reordered contents once Save is pressed in reorder mode */
    public reorderSaved = output<SingleChannelContentItem[]>();

    /**
     * Emits when Reorder is clicked, ahead of entering reorder mode — the page owns the contents
     * list, and needs to fetch every content item (bypassing pagination) before the grid can
     * present the full set to drag against. See {@link isReorderMode}.
     */
    public enterReorderRequested = output<void>();

    /**
     * Emits when the toolbar's own Cancel is pressed in reorder mode, before ever reaching Save —
     * the page paused the active search/media-type filter to fetch everything for reorder, and
     * needs to know to restore it now that reorder is abandoned. See {@link cancelReorder}.
     */
    public reorderCancelled = output<void>();

    /**
     * Emits when Mark All is clicked while more pages exist — the page fetches every content item
     * (bypassing pagination, like Reorder) so the grid/list shows the full set being marked. See
     * {@link isMarkAllPending}.
     */
    public markAllRequested = output<void>();

    /** Emits when Mark All's selection is cleared, so the page can restore the paginated view. */
    public markAllCleared = output<void>();

    /** Set while waiting on the page's Mark All full fetch; everything is marked once it lands. */
    private isMarkAllPending = signal<boolean>(false);

    /**
     * Emits the content item now shown in the preview panel — a click, or the panel's default
     * first item once contents load. The page resolves that item's `uploadedBy` name on demand
     * rather than for every loaded row; see {@link selectedContent}.
     */
    public itemSelected = output<SingleChannelContentItem>();

    /** Emits when the channel info card's edit (pencil) button is clicked */
    public editChannelRequested = output<void>();

    /**
     * Emits the CDN url once a replacement channel thumbnail finishes uploading — the page owns
     * the channel and patches it via `editChannel`; this component only runs the upload itself.
     */
    public thumbnailUploaded = output<string>();

    /** Whether the "Change Thumbnail" uploader is shown, opened from the channel info card */
    public showThumbnailUploader = signal<boolean>(false);

    /** Emits a generated thumbnail for the page to upload and apply — blob url only valid until read. */
    public thumbnailGenerated = output<{ url: string; filename: string }>();

    /**
     * Whether the page is uploading/applying a generated thumbnail — drives the spinner and
     * disables both thumbnail actions. Owned by the page so it survives this tab unmounting.
     */
    public isThumbnailPending = input<boolean>(false);

    /** Icon sprite lookup */
    public icons = SVG_ICONS;

    /** Path to the shared SVG icon sprite */
    public spritePath = 'assets/icons/icons-sprite.svg';

    /** Brand accent outline for reorder mode's Cancel button */
    public reorderCancelButton: typeof DEFAULT_OUTLINE_BTN_CONFIG = DEFAULT_OUTLINE_BTN_CONFIG;

    /** Fallback genre tag palette, used when a genre carries no color of its own */
    public genreTagColors = GENRE_TAG_COLORS;

    /**
     * Genre chips shown on the channel info card, fit to the row's actual measured width — via
     * {@link visibleGenreCount}, computed from real rendered pixel widths — so the row fills the
     * space it has rather than stopping at a guessed count. The rest collapse behind "+N more".
     */
    public genreRowDisplay = computed<{ visible: GenreObject[]; overflow: GenreObject[] }>(() => {
        const genres = this.channel()?.genreObjects ?? [];
        const count = Math.min(this.visibleGenreCount(), genres.length);
        return { visible: genres.slice(0, count), overflow: genres.slice(count) };
    });

    /** Whether the genre overflow popover is open */
    public isGenrePopoverOpen = signal<boolean>(false);

    /** Runtime placement of the genre popover, flipped up when there isn't room below */
    public genrePopoverPlacement = signal<'top' | 'bottom'>('bottom');

    /** Number of skeleton tiles rendered while the grid is loading */
    public skeletonCount = CONTENT_GRID_SKELETON_COUNT;

    /** Skeleton tiles rendered while the content grid loads */
    protected readonly skeletonTiles: number[] = getSkeletonArray(CONTENT_GRID_SKELETON_COUNT);

    /** Number of grid columns rendered for the content thumbnail grid */
    public galleryColumns = CONTENT_GRID_COLUMNS;

    /**
     * Display/layout configuration passed through to the content grid.
     *
     * @remarks
     * The pantry turns these into the tile's `aspect-ratio`, and that ratio covers the *whole*
     * tile — poster plus name row — so the design's 150×110 poster is passed as its 150×144 tile.
     */
    public galleryThumbnailConfig: ChannelLibraryThumbnailConfig = {
        thumbnailWidth: '150px',
        thumbnailHeight: '144px',
    };

    /** Current search query applied to the content grid */
    public searchQuery = signal<string>('');

    /** Current display mode for the content grid */
    public viewMode = signal<'grid' | 'list'>('grid');

    /** Whether the media-type filter dropdown is open */
    public isFilterDropdownOpen = signal<boolean>(false);

    /** Currently applied media-type filter */
    public selectedMediaType = signal<SingleChannelMediaTypeFilter>('all');

    /** Options offered by the media-type filter dropdown */
    public mediaTypeOptions: { label: string; value: SingleChannelMediaTypeFilter }[] = [
        { label: 'All', value: 'all' },
        { label: 'Image', value: 'image' },
        { label: 'Video', value: 'video' },
    ];

    /** Whether bulk-select mode is active on the content grid */
    public bulkSelectMode = signal<boolean>(false);

    /**
     * Whether drag-and-drop reorder mode is active on the content grid.
     *
     * @remarks
     * A `model` rather than a local signal — the page gates it: Reorder must fetch every content
     * item before entering (see {@link enterReorderRequested}), and Save must not exit until the
     * page confirms the order was actually persisted (see {@link reorderSaved}), so both edges of
     * this state are driven from the page.
     */
    public isReorderMode = model<boolean>(false);

    /**
     * Working order while reorder mode is active — `null` outside reorder mode, meaning the grid
     * reads straight from {@link contents}. `contents` is an input owned by the page, so drags
     * are staged here rather than mutating it directly; Save hands the final order back up.
     */
    private reorderedContents = signal<SingleChannelContentItem[] | null>(null);

    constructor() {
        // Snapshot `contents` into the working order exactly once per reorder session — on entry,
        // not on every subsequent `contents` change (a search/filter refetch elsewhere shouldn't
        // silently reset an in-progress drag). Exiting reorder mode clears the snapshot.
        effect(() => {
            if (this.isReorderMode()) {
                if (this.reorderedContents() === null) {
                    this.reorderedContents.set([...this.contents()]);
                }
            } else {
                this.reorderedContents.set(null);
            }
        });

        // Tells the page which item is actually on screen in the preview panel — a click, or the
        // panel's own default-to-first-item fallback — so it can resolve just that one uploader
        // name on demand instead of every loaded row.
        effect(() => {
            const item = this.selectedContent();
            if (item) this.itemSelected.emit(item);
        });

        // `selectMediaType` sets it; cleared once the page's own debounced refetch (see
        // `isLoading`) completes — the loading cycle it's waiting out.
        effect(() => {
            const loading = this.isLoading();
            if (this.wasLoading && !loading) {
                this.isApplyingMediaTypeFilter.set(false);
            }
            this.wasLoading = loading;
        });

        // Marks everything once the page's Mark All full fetch lands.
        effect(() => {
            if (!this.isMarkAllPending() || this.isPreparingMarkAll()) return;
            if (this.viewMode() === 'grid' && !this.galleryRef()) return;

            untracked(() => this.markAll());
        });

        // Drops ids the page reports as actually deleted from the selection, leaving bulk-select
        // mode once nothing is left marked. Cancelling the confirmation never reaches here, so
        // the selection survives it intact.
        effect(() => {
            const deleted = this.deletedIds();
            if (!deleted.length) return;

            this.selectedItemIds.update((current) => {
                const next = new Set(current);
                for (const id of deleted) next.delete(id);
                return next;
            });

            if (!this.hasSelectedItems()) {
                this.bulkSelectMode.set(false);
                this.galleryRef()?.clearSelection();
            }
        });

        // Matches the content card's height to the preview panel's one-directionally, rather
        // than via CSS Grid's `align-items: stretch` — stretch recomputes the row track from
        // *both* columns' natural sizes, so the moment the grid's own content grows (Show More
        // loading another page, even while still under its own scroll cap), the whole row grows
        // with it and drags the panel along too. Measuring the panel and writing its height back
        // as an explicit style breaks that feedback loop: the grid can only ever fill or scroll
        // within a height that the panel — never the grid — decides.
        effect((onCleanup) => {
            const panel = this.previewPanelRef()?.nativeElement;
            if (!this.isBrowser || !panel) return;

            onCleanup(this.observePreviewPanelHeight(panel));
        });

        // Observes the genre row's own width so pills can be fit to it before overflowing — see
        // `genreRowDisplay`.
        effect((onCleanup) => {
            const el = this.genreRowRef()?.nativeElement;
            if (!this.isBrowser || !el) return;

            const updateWidth = (width: number): void => {
                this.ngZone.run(() => this.genreRowWidth.set(width));
            };

            updateWidth(el.getBoundingClientRect().width);

            const observer = new ResizeObserver((entries) => {
                const entry = entries[0];
                if (entry) updateWidth(entry.contentRect.width);
            });

            observer.observe(el);
            onCleanup(() => observer.disconnect());
        });

        // Recomputes how many genre pills actually fit once the row width or the hidden probe
        // tags change (a genre list swap re-renders the probes with new labels/widths) — real
        // measured pixels rather than an estimate, so the row fills exactly as far as it can.
        effect(() => {
            const rowWidth = this.genreRowWidth();
            const probes = this.genreMeasureTags();
            const triggerWidth = this.genreMeasureTrigger()?.nativeElement.offsetWidth ?? 0;
            const gap = 4; // matches `.channel-info-card__genres`'s `gap-1`

            if (!this.isBrowser || rowWidth <= 0 || probes.length === 0) {
                this.visibleGenreCount.set(probes.length);
                return;
            }

            const widths = probes.map((probe) => probe.nativeElement.offsetWidth);

            const totalWidth = widths.reduce((sum, w, i) => sum + w + (i > 0 ? gap : 0), 0);
            if (totalWidth <= rowWidth) {
                this.visibleGenreCount.set(widths.length);
                return;
            }

            let used = 0;
            let count = 0;
            for (let i = 0; i < widths.length; i += 1) {
                const withGap = used + (count > 0 ? gap : 0) + widths[i];
                const reserve = i < widths.length - 1 ? gap + triggerWidth : 0;
                if (withGap + reserve > rowWidth) break;
                used = withGap;
                count += 1;
            }

            this.visibleGenreCount.set(count);
        });
    }

    /** Tracks {@link isLoading}'s previous value so the effect above can catch it going false. */
    private wasLoading = false;

    /** Content card height, mirrored from the preview panel — see the constructor's effect. */
    public contentCardHeight = signal<string>('');

    /**
     * @private
     * @description Watches the preview panel for size changes and mirrors its height onto
     * {@link contentCardHeight}.
     * @param panel - The preview panel element to measure.
     * @returns Teardown for the observer.
     */
    private observePreviewPanelHeight(panel: HTMLElement): () => void {
        const observer = new ResizeObserver(([entry]) => {
            const height =
                entry?.borderBoxSize?.[0]?.blockSize ?? panel.getBoundingClientRect().height;
            this.contentCardHeight.set(`${Math.round(height)}px`);
        });

        observer.observe(panel);
        return () => observer.disconnect();
    }

    /** Ids of the currently selected content items (bulk-select mode) */
    public selectedItemIds = signal<Set<string>>(new Set());

    /** Whether at least one content item is selected */
    public hasSelectedItems = computed(() => this.selectedItemIds().size > 0);

    /** Number of currently selected content items */
    public selectedItemsCount = computed(() => this.selectedItemIds().size);

    /** Id of the content item currently shown in the preview panel */
    public selectedContentId = signal<string | null>(null);

    /** The content item loaded into the Edit Duration modal — null while it's closed */
    public editingItem = signal<SingleChannelContentItem | null>(null);

    /** Whether the Edit Duration modal is shown */
    public isEditModalVisible = computed(() => this.editingItem() !== null);

    /**
     * Contents narrowed by {@link searchQuery} and {@link selectedMediaType}, for the grid.
     *
     * @remarks
     * Reorder mode always shows everything, unfiltered — the page paused the search/media-type
     * filter and fetched the channel's whole content set for it (see `onEnterReorderRequested` on
     * the page). Re-applying the stale local `searchQuery`/`selectedMediaType` on top of that
     * would narrow the reorder grid right back down to whatever was searched before Reorder was
     * clicked.
     */
    public visibleContents = computed<SingleChannelContentItem[]>(() => {
        const source = this.reorderedContents() ?? this.contents();
        if (this.isReorderMode()) return source;

        const query = this.searchQuery().trim().toLowerCase();
        const mediaType = this.selectedMediaType();

        return source.filter((item) => {
            const matchesQuery = !query || item.title.toLowerCase().includes(query);
            const matchesType = mediaType === 'all' || item.mediaType === mediaType;
            return matchesQuery && matchesType;
        });
    });

    /** Whether any search/filter is narrowing the grid below the full content list */
    public isFiltered = computed(
        () => !!this.searchQuery().trim() || this.selectedMediaType() !== 'all',
    );

    /**
     * Set the instant a media-type filter is clicked, cleared once the resulting refetch finishes
     * (see the constructor's effect). Blanks the grid to its skeleton so a stale client-filtered
     * result never flashes ahead of the authoritative server one.
     */
    public isApplyingMediaTypeFilter = signal<boolean>(false);

    /** Contents fed to the grid/list — blanked while {@link isApplyingMediaTypeFilter} is true. */
    public displayContents = computed<SingleChannelContentItem[]>(() =>
        this.isApplyingMediaTypeFilter() ? [] : this.visibleContents(),
    );

    /**
     * The content item currently shown in the preview panel.
     *
     * @remarks
     * Falls back to the first loaded item, so the panel is populated before anything is clicked.
     */
    public selectedContent = computed<SingleChannelContentItem | null>(() => {
        const items = this.contents();
        const selectedId = this.selectedContentId();
        return items.find((item) => item.id === selectedId) ?? items[0] ?? null;
    });

    /**
     * @public
     * @description Whether the given content item is a video (drives its preview element).
     * @param item - The content item to check, or null.
     * @returns True when the item is a video.
     */
    public isVideo(item: SingleChannelContentItem | null): boolean {
        return item?.mediaType === 'video';
    }

    /**
     * @public
     * @description Selects a content item for the preview panel.
     * @param item - The clicked grid item.
     * @returns void
     */
    public onItemClick(item: UIChannelLibraryItem): void {
        this.selectedContentId.set(item.id);
    }

    /**
     * @public
     * @description Applies a search term to the content grid.
     * @param value - The search term emitted after debounce.
     * @returns void
     */
    public onSearchTriggered(value: string): void {
        this.searchQuery.set(value);
        this.searchChanged.emit(value);
    }

    /**
     * @public
     * @description Restores the unfiltered grid the moment the search box is emptied, rather than
     * waiting out the searchbar's debounce. Only the cleared case is handled here — a real term
     * still goes through {@link onSearchTriggered} on the debounce.
     * @param value - The current search box value, emitted on every keystroke.
     * @returns void
     */
    public onSearchValueChanged(value: string): void {
        if (value.trim() || !this.searchQuery()) return;
        this.onSearchTriggered('');
    }

    /**
     * @public
     * @description Sets the content grid's display mode.
     * @param mode - The new view mode to apply.
     * @returns void
     */
    public setViewMode(mode: 'grid' | 'list'): void {
        this.viewMode.set(mode);
    }

    /** @public @description Opens the media-type filter dropdown. */
    public toggleFilterDropdown(): void {
        this.isFilterDropdownOpen.update((current) => !current);
    }

    /** @public @description Closes the media-type filter dropdown. */
    public closeFilterDropdown(): void {
        this.isFilterDropdownOpen.set(false);
    }

    /**
     * @public
     * @description Applies a media-type filter to the content grid.
     * @param type - The media type to filter by, or `'all'` to clear the filter.
     * @returns void
     */
    public selectMediaType(type: SingleChannelMediaTypeFilter): void {
        if (type !== this.selectedMediaType() && !this.isReorderMode()) {
            this.isApplyingMediaTypeFilter.set(true);
        }
        this.selectedMediaType.set(type);
        this.closeFilterDropdown();
        this.mediaTypeChanged.emit(type);
    }

    /**
     * @public
     * @description Toggles Mark All — marks every content item, or clears the selection and
     * leaves bulk-select mode when something is already selected. When more pages exist, the page
     * first fetches the full list (see {@link markAllRequested}) and the marking waits for it.
     * @returns void
     */
    public toggleMarkAll(): void {
        if (this.hasSelectedItems()) {
            this.selectedItemIds.set(new Set());
            this.bulkSelectMode.set(false);
            this.galleryRef()?.clearSelection();
            this.markAllCleared.emit();
            return;
        }

        if (this.hasMoreContents()) {
            this.isMarkAllPending.set(true);
            this.markAllRequested.emit();
            return;
        }

        this.markAll();
    }

    /**
     * @private
     * @description Selects every visible item and ticks every gallery tile. The tile tick waits a
     * render so a freshly created gallery has its items and `selectable` bound first.
     * @returns void
     */
    private markAll(): void {
        this.isMarkAllPending.set(false);
        this.bulkSelectMode.set(true);
        this.selectedItemIds.set(new Set(this.visibleContents().map((item) => item.id)));
        afterNextRender(() => this.galleryRef()?.selectAll(), { injector: this.injector });
    }

    /**
     * @public
     * @description Opens a content item's detail page in a new tab.
     * @param item - The content item to open.
     * @returns void
     */
    public openContent(item: SingleChannelContentItem): void {
        window.open(CONTENT_DETAIL_ROUTE(item.id), '_blank');
    }

    /**
     * @public
     * @description Toggles the genre overflow popover on the channel info card.
     * @param event - Click on the "+N more" trigger
     * @returns void
     */
    public toggleGenrePopover(event: MouseEvent): void {
        event.stopPropagation();
        if (this.isGenrePopoverOpen()) {
            this.closeGenrePopover();
            return;
        }
        const trigger = event.currentTarget as HTMLElement | null;
        this.genrePopoverPlacement.set(this.resolveGenrePopoverPlacement(trigger));
        this.isGenrePopoverOpen.set(true);
    }

    /**
     * @public
     * @description Closes the genre overflow popover.
     * @returns void
     */
    public closeGenrePopover(): void {
        this.isGenrePopoverOpen.set(false);
        this.genrePopoverPlacement.set('bottom');
    }

    /**
     * @public
     * @description Closes the genre popover on any click outside it or its trigger.
     * @param event - Native document click event
     * @returns void
     */
    @HostListener('document:click', ['$event'])
    public onDocumentClick(event: MouseEvent): void {
        if (!this.isGenrePopoverOpen()) return;

        const target = event.target as HTMLElement;
        const popover = this.elementRef.nativeElement.querySelector(
            '.channel-info-card__genre-popover',
        );
        const trigger = this.elementRef.nativeElement.querySelector(
            '.channel-info-card__genre-overflow-trigger',
        );

        if (popover?.contains(target) || trigger?.contains(target)) return;

        this.closeGenrePopover();
    }

    /**
     * @private
     * @description Chooses upward placement when there isn't enough room below the trigger.
     * @param trigger - The overflow trigger element
     * @returns Preferred popover placement
     */
    private resolveGenrePopoverPlacement(trigger: HTMLElement | null): 'top' | 'bottom' {
        if (!trigger || !this.isBrowser) return 'bottom';

        const rect = trigger.getBoundingClientRect();
        const viewportHeight = window.innerHeight || document.documentElement.clientHeight;
        const estimatedPopoverHeight = 220;
        const triggerGap = 8;

        const spaceBelow = viewportHeight - rect.bottom;
        const requiredSpace = estimatedPopoverHeight + triggerGap;
        if (spaceBelow < requiredSpace && rect.top > spaceBelow) return 'top';

        return 'bottom';
    }

    /**
     * @public
     * @description Opens the "Change Thumbnail" uploader from the channel info card.
     * @returns void
     */
    public onChangeThumbnailClick(): void {
        this.showThumbnailUploader.set(true);
    }

    /**
     * @public
     * @description Opens the AI thumbnail generator from the channel info card.
     * @returns void
     */
    public onGenerateThumbnailClick(): void {
        this.aiImageModal()?.open();
    }

    /**
     * @public
     * @description Hands a generated thumbnail to the page, which uploads it (this component is
     * destroyed on tab switch, the page isn't) and patches the channel.
     * @param image - Blob url and filename of the picked generation.
     * @returns void
     */
    public onAiThumbnailGenerated(image: { url: string; filename: string }): void {
        this.thumbnailGenerated.emit(image);
    }

    /**
     * @public
     * @description Marks the uploaded file complete in the uploader UI, hands its CDN url up to
     * the page (which owns the channel and patches it), then closes the uploader.
     * @param event - The uploaded file and the uploader's own completion callback.
     * @returns void
     */
    public onThumbnailUploadSuccess(event: {
        file: UploadFile & { url: string; s3Url?: string };
        cb: (fileId: string, url: string) => void;
    }): void {
        const url = event.file.s3Url ?? event.file.url;
        event.cb(event.file.id, url);
        this.thumbnailUploaded.emit(url);
        this.showThumbnailUploader.set(false);
    }

    /**
     * @public
     * @description Adds or removes one grid tile from the selection.
     * @param event - The toggled tile and its new checked state.
     * @returns void
     *
     * @remarks
     * Per-tile rather than the gallery's whole `selectionChange` list — that list only holds the
     * tiles currently rendered, so adopting it would drop everything hidden by the search or
     * media-type filter. The saved ids flow back into the gallery through `[selectedIds]`.
     */
    public onSelectionToggle(event: { item: UIChannelLibraryItem; selected: boolean }): void {
        this.toggleSelectedId(event.item.id, event.selected);
    }

    /**
     * @public
     * @description Adds or removes one list-view row from the selection.
     * @param event - The toggled row and its new checked state.
     * @returns void
     */
    public onRowCheckedChange(event: { item: SingleChannelContentItem; checked: boolean }): void {
        this.toggleSelectedId(event.item.id, event.checked);
    }

    /**
     * @public
     * @description Adds or removes every visible row from the list view's header checkbox,
     * leaving selections hidden by the current search/filter untouched.
     * @param checked - The header checkbox's new state.
     * @returns void
     */
    public onAllCheckedChange(checked: boolean): void {
        const visibleIds = this.visibleContents().map((item) => item.id);

        this.selectedItemIds.update((current) => {
            const next = new Set(current);
            for (const id of visibleIds) {
                if (checked) next.add(id);
                else next.delete(id);
            }
            return next;
        });
        this.leaveBulkSelectIfEmpty();
    }

    /**
     * @private
     * @description Adds or removes a single id from the saved selection — which persists across
     * search and filtering — and leaves bulk-select mode once the last one is unmarked.
     * @param id - The content id.
     * @param selected - Whether it is now checked.
     * @returns void
     */
    private toggleSelectedId(id: string, selected: boolean): void {
        this.selectedItemIds.update((current) => {
            const next = new Set(current);
            if (selected) next.add(id);
            else next.delete(id);
            return next;
        });
        this.leaveBulkSelectIfEmpty();
    }

    /**
     * @private
     * @description Leaves bulk-select mode once nothing is marked any more (manual unmarking).
     * @returns void
     */
    private leaveBulkSelectIfEmpty(): void {
        if (!this.hasSelectedItems()) this.bulkSelectMode.set(false);
    }

    /**
     * @public
     * @description Hands the current selection to the page, which owns the contents list. The
     * selection stays put here — the page only stages these ids behind a cancellable confirmation;
     * {@link deletedIds} clears it once a delete actually goes through.
     * @returns void
     */
    public bulkDelete(): void {
        if (!this.hasSelectedItems()) return;

        this.bulkDeleteRequested.emit(Array.from(this.selectedItemIds()));
    }

    /**
     * @public
     * @description Opens the Edit Duration modal for one content item (its per-tile Edit action,
     * grid or list view).
     * @param item - The content item to edit.
     * @returns void
     */
    public onEditClick(item: UIChannelLibraryItem): void {
        const match = this.contents().find((content) => content.id === item.id);
        if (match) this.editingItem.set(match);
    }

    /**
     * @public
     * @description Closes the Edit Duration modal.
     * @returns void
     */
    public closeEditModal(): void {
        this.editingItem.set(null);
    }

    /**
     * @public
     * @description Hands an image content item's new duration to the page, which owns the
     * contents list, then closes the modal.
     * @param event - The typed duration and whether to apply it to every image asset.
     * @returns void
     */
    public onEditDurationSave(event: EditDurationSaveEvent): void {
        this.editDurationRequested.emit(event);
        this.closeEditModal();
    }

    /**
     * @public
     * @description Deletes a single content item (its per-tile Delete action, grid or list view).
     * Routed through the same request the toolbar's Bulk Delete uses — one id is still a delete.
     * @param item - The content item to delete.
     * @returns void
     */
    public onDeleteClick(item: UIChannelLibraryItem): void {
        this.bulkDeleteRequested.emit([item.id]);
    }

    /**
     * @public
     * @description Requests reorder mode: switches back to grid (drag-and-drop is grid-only) and
     * clears any marked selection, since reorder and bulk-select are mutually exclusive toolbar
     * states. The page then fetches every content item before flipping {@link isReorderMode} on.
     * @returns void
     */
    public requestReorderMode(): void {
        this.viewMode.set('grid');
        this.selectedItemIds.set(new Set());
        this.bulkSelectMode.set(false);
        this.galleryRef()?.clearSelection();
        this.enterReorderRequested.emit();
    }

    /**
     * @public
     * @description Discards the staged order and exits reorder mode immediately — the toolbar's
     * own Cancel, before Save/confirmation ever comes into it.
     * @returns void
     */
    public cancelReorder(): void {
        if (this.isSavingReorder()) return;
        this.isReorderMode.set(false);
        this.reorderCancelled.emit();
    }

    /**
     * @public
     * @description Hands the staged order to the page, which owns the contents list. Reorder mode
     * stays active until the page confirms the order was saved — see {@link isReorderMode}.
     * @returns void
     */
    public saveReorder(): void {
        const ordered = this.reorderedContents();
        if (ordered) this.reorderSaved.emit(ordered);
    }

    /**
     * @public
     * @description Stages a drag-and-drop reorder from the grid, ahead of Save.
     * @param items - The grid's items in their new order.
     * @returns void
     */
    public onGalleryReorder(items: UIChannelLibraryItem[]): void {
        const order = new Map(items.map((item, index) => [item.id, index]));
        this.reorderedContents.update((current) => {
            const base = current ?? this.contents();
            return [...base].sort((a, b) => (order.get(a.id) ?? 0) - (order.get(b.id) ?? 0));
        });
    }
}
