/** Angular Imports */
import { DatePipe } from '@angular/common';
import {
    ChangeDetectorRef,
    Component,
    computed,
    DestroyRef,
    effect,
    ElementRef,
    inject,
    input,
    model,
    NgZone,
    output,
    signal,
    viewChild,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormControl, FormGroup, ReactiveFormsModule } from '@angular/forms';
import { forkJoin, Observable, of } from 'rxjs';
import { catchError, map } from 'rxjs/operators';

/** Third Party Imports */
import {
    Button,
    Skeleton,
    ThumbnailItem,
    ThumbnailSelectionEvent,
    ThumbnailTag,
} from '@ntv360/component-pantry';

/** Core Imports */
import {
    ApiChannel,
    ChannelService,
    CollectionCreationStateService,
    CollectionResponse,
    CollectionService,
} from '@core';
import { UsersService } from '@core/services/users/users.service';

/** Shared Imports */
import { bindGenreTileTagColors } from '@features/channels/utils';
import { SVG_ICONS } from '@shared/constants';
import { FileSizePipe } from '@shared/pipes';

/** Local Imports */
import { ChannelGalleryComponent } from '@shared/components/channel-gallery/channel-gallery.component';
import { PreviewContent, toPreviewContents } from '../../../../utils/channel-rotation.util';
import { ApiGenreRawResponse } from '../../create-collection.interfaces';
import {
    CHANNEL_NAME_TOOLTIP_DELAY_MS,
    GENRE_FALLBACK_BACKGROUND,
    GENRE_FALLBACK_TEXT,
    GENRE_LAYOUT_CONSTANTS,
    MIN_COLLECTION_POSITION,
    PREVIEW_COLUMNS,
    PREVIEW_GALLERY_GAP,
} from './collection-preview.constants';
import { CollectionCarouselItem, GenreObject } from './collection-preview.interfaces';
import { formatChannelDuration } from './collection-preview.utils';

/**
 * Previews the selected channels as a tile grid and lets the user reorder them. The collection's
 * name is entered on the first step; its gallery position is reserved here.
 *
 * @remarks Channel details are fetched only while this step is active, so switching back to the
 * information step does not keep firing detail requests.
 */
@Component({
    selector: 'app-collection-preview',
    standalone: true,
    imports: [
        Button,
        ChannelGalleryComponent,
        DatePipe,
        FileSizePipe,
        ReactiveFormsModule,
        Skeleton,
        ThumbnailTag,
    ],
    templateUrl: './collection-preview.component.html',
    styleUrl: './collection-preview.component.scss',
    host: {
        '(document:click)': 'onDocumentClick($event)',
        '(document:keydown.escape)': 'closeGenrePopover()',
    },
})
export class CollectionPreviewComponent {
    /** Built-in destroy reference used to tear down subscriptions */
    private destroyRef = inject(DestroyRef);

    /** Service holding the Create Collection draft */
    private stateService = inject(CollectionCreationStateService);

    /** Service for channel and genre API operations */
    private channelService = inject(ChannelService);

    /** Service for collection API operations */
    private collectionService = inject(CollectionService);

    /** Service used to resolve a channel creator's display name */
    private usersService = inject(UsersService);

    /** Change detector, used to flush the info-tag patch after a detail fetch */
    private cdr = inject(ChangeDetectorRef);

    /** Zone reference so the genre-row ResizeObserver reports inside Angular */
    private ngZone = inject(NgZone);

    /** Genre row container, measured to decide how many pills fit */
    private genreRowRef = viewChild<ElementRef<HTMLElement>>('genreRow');

    /** The "+N more" trigger and its All Genres popover, to tell a click outside them apart */
    private genreOverflowRef = viewChild<ElementRef<HTMLElement>>('genreOverflow');

    /** Pending show of the full-name tooltip, waiting out {@link CHANNEL_NAME_TOOLTIP_DELAY_MS} */
    private channelNameTooltipTimer: ReturnType<typeof setTimeout> | null = null;

    /** Whether this step is the one currently shown */
    public isActive = input<boolean>(false);

    /** Emitted when the edit icon beside the collection name is clicked */
    public editName = output<void>();

    /** The collection name typed on the first step, shown as this step's heading */
    protected readonly collectionName = computed<string>(() =>
        this.stateService.collectionInformation().collectionName.trim(),
    );

    /** Carousel items, two-way bound so the pantry can reorder them in place */
    protected items = model<CollectionCarouselItem[]>([]);

    /** Whether tiles can be dragged to reorder */
    public isDraggable = signal<boolean>(false);

    /** Details of the channel currently selected in the carousel */
    protected fetchedChannelDetails = signal<ApiChannel | null>(null);

    /** Whether the selected channel's details are loading */
    protected isLoadingDetails = signal<boolean>(false);

    /** Whether the step is still performing its first load */
    protected isInitialLoading = signal<boolean>(true);

    /** Resolved display name for the selected channel's creator */
    protected channelCreatedByName = signal<string>('');

    /** Whether the selected channel's creator name is still being resolved */
    protected isLoadingCreatorName = signal<boolean>(false);

    /** Whether the genre overflow popover is open */
    protected genrePopoverOpen = signal<boolean>(false);

    /** Index of the rotation step currently on screen */
    protected stepIndex = signal<number>(0);

    /** Whether the current video step is still buffering */
    protected isStepBuffering = signal<boolean>(false);

    /** Tile whose details are shown in the side panel */
    private selectedItem = signal<CollectionCarouselItem | null>(null);

    /** Measured width of the genre row */
    private genreRowWidth = signal<number>(0);

    /** Genre lookup keyed by genre id */
    private genreDataMap = signal<Map<string, GenreObject>>(new Map());

    /** Form holding the collection's reserved gallery position */
    protected collectionForm = new FormGroup({
        position: new FormControl<number | null>(null),
    });

    /** Columns rendered by the preview grid */
    protected readonly previewColumns = PREVIEW_COLUMNS;

    /** Gap between preview tiles */
    protected readonly galleryGap = PREVIEW_GALLERY_GAP;

    /** Path to the shared SVG icon sprite */
    protected spritePath = 'assets/icons/icons-sprite.svg';

    /** Icon lookup for the sprite */
    protected icons = SVG_ICONS;

    /** Display names already resolved, keyed by user id */
    private creatorNameCache = new Map<string, string>();

    /** Selected ids the durations were last fetched for, as JSON, to avoid refetch loops */
    private lastFetchedIdsJson = '';

    /** Channel id the details were last fetched for, to avoid refetch loops */
    private lastFetchedSelectedId = '';

    /** Item order captured when reorder mode is entered, restored on cancel */
    private reorderSnapshot = signal<CollectionCarouselItem[]>([]);

    /** Pending hold timer for a still step of the rotation */
    private stepTimer: ReturnType<typeof setTimeout> | null = null;

    /** One skeleton tile per selected channel, falling back to a single filled row */
    protected readonly skeletonPlaceholders = computed<number[]>(() => {
        const count = this.items().length || this.previewColumns;
        return Array.from({ length: count }, (_, index) => index);
    });

    /** Genres of the selected channel, resolved against the palette */
    protected readonly genreObjects = computed<GenreObject[]>(() => {
        const channel = this.fetchedChannelDetails();
        const genreMap = this.genreDataMap();
        const genreIds = channel?.genreIds ?? (channel?.genreId ? [channel.genreId] : []);

        return genreIds
            .map((id) => genreMap.get(String(id).trim()))
            .filter((genre): genre is GenreObject => !!genre);
    });

    /**
     * Splits the genres into the ones that fit the measured row and the ones that overflow.
     *
     * @remarks Pill widths are estimated from character count rather than measured, so the split
     * is approximate; before the row reports a width, a fixed number is shown.
     */
    protected readonly genreRowDisplay = computed<{
        visible: GenreObject[];
        overflow: GenreObject[];
    }>(() => {
        const all = this.genreObjects();
        const containerWidth = this.genreRowWidth();

        if (containerWidth <= 0) {
            return {
                visible: all.slice(0, GENRE_LAYOUT_CONSTANTS.MAX_VISIBLE_GENRES),
                overflow: all.slice(GENRE_LAYOUT_CONSTANTS.MAX_VISIBLE_GENRES),
            };
        }

        const visible: GenreObject[] = [];
        const overflow: GenreObject[] = [];

        const gap = GENRE_LAYOUT_CONSTANTS.GENRE_GAP_PX;
        const moreButtonWidth = GENRE_LAYOUT_CONSTANTS.GENRE_MORE_BTN_WIDTH_PX;
        const charWidth = GENRE_LAYOUT_CONSTANTS.GENRE_CHAR_WIDTH_PX;
        const pillPadding = GENRE_LAYOUT_CONSTANTS.GENRE_PILL_PADDING_PX;

        let currentWidth = 0;

        for (let i = 0; i < all.length; i++) {
            const genre = all[i];
            const estimatedWidth = genre.genreName.length * charWidth + pillPadding;

            const isLastOne = i === all.length - 1;
            const willFitWithMore =
                currentWidth + estimatedWidth + gap + moreButtonWidth <= containerWidth;
            const willFitLast = currentWidth + estimatedWidth + gap <= containerWidth;

            if (isLastOne ? willFitLast : willFitWithMore) {
                visible.push(genre);
                currentWidth += estimatedWidth + gap;
            } else {
                overflow.push(...all.slice(i));
                break;
            }
        }

        return { visible, overflow };
    });

    /** Ids the grid should mark as selected, so the active tile carries the selection ring */
    protected readonly activeIds = computed<string[]>(() => {
        const item = this.getEffectiveSelectedItem() as CollectionCarouselItem | null;
        return item?.id ? [String(item.id)] : [];
    });

    /** Name of the channel shown in the details card */
    protected readonly selectedChannelName = computed<string>(
        () =>
            this.fetchedChannelDetails()?.channelName ||
            (this.getEffectiveSelectedItem() as CollectionCarouselItem | null)?.name ||
            '',
    );

    /** Whether the full-name tooltip is showing over a cut-off channel name */
    protected isChannelNameTooltipVisible = signal<boolean>(false);

    /** Link to the selected channel's own page, opened from the details card */
    protected readonly channelLink = computed<string>(() => {
        const item = this.getEffectiveSelectedItem() as CollectionCarouselItem | null;
        const channelId =
            this.fetchedChannelDetails()?.channelId ??
            String(item?.metadata?.['originalId'] ?? item?.id ?? '');

        return channelId ? `/channels/${channelId}` : '';
    });

    /** Poster of the active tile, shown at the top of the side panel */
    protected readonly activeMedia = computed<{ src: string; name: string }>(() => {
        const item = this.getEffectiveSelectedItem() as CollectionCarouselItem | null;
        return {
            src: String(item?.src ?? item?.['thumbnail'] ?? ''),
            name: String(item?.name ?? ''),
        };
    });

    /** The rotation step currently on screen, or `null` when the channel has nothing playable */
    protected readonly currentStep = computed<PreviewContent | null>(() => {
        const steps = this.previewSteps();
        if (steps.length === 0) return null;

        return steps[this.stepIndex() % steps.length];
    });

    /**
     * The selected channel's rotation, derived from the details already fetched for the panel.
     *
     * @remarks No extra request: `fetchChannelDetails` loads the channel with its contents, which
     * is the same payload the rotation needs.
     */
    private readonly previewSteps = computed<PreviewContent[]>(() =>
        toPreviewContents(this.fetchedChannelDetails() ?? undefined),
    );

    constructor() {
        this.loadGenres();
        bindGenreTileTagColors('app-collection-preview', () =>
            this.items().map((item) => ({
                name: item.name ?? '',
                colors: (item.infoTagStyles ?? []).map((style) => style.text ?? ''),
            })),
        );
        this.setupCarouselEffect();
        this.setupResizeObserver();
        this.setupCreatorNameEffect();
        this.initializeFormFromState();
        this.setupFormValueChanges();
        this.destroyRef.onDestroy(() => this.clearChannelNameTooltipTimer());
        this.setupRotationEffect();

        if (this.collectionForm.get('position')?.value === null) {
            this.fetchNextPosition().pipe(takeUntilDestroyed(this.destroyRef)).subscribe();
        }
    }

    /**
     * Reserves the next free gallery position and patches it into the form.
     *
     * @returns Observable emitting the reserved position.
     */
    public fetchNextPosition(): Observable<number> {
        return this.collectionService
            .getAllCollections({
                page: 1,
                limit: 1,
                sortBy: 'position',
                sortOrder: 'desc',
            })
            .pipe(
                map((raw) => {
                    const response = raw as { data?: CollectionResponse[] };
                    const collections = response.data ?? [];
                    const nextPosition =
                        collections.length > 0
                            ? (Number(collections[0].position) || 0) + 1
                            : MIN_COLLECTION_POSITION;

                    this.collectionForm.patchValue({ position: nextPosition });

                    return nextPosition;
                }),
                catchError(() => of(MIN_COLLECTION_POSITION)),
            );
    }

    /** Whether the tiles are being dragged and now sit in a different order than when it began */
    public hasOrderChanged = computed<boolean>(() => {
        if (!this.isDraggable()) return false;

        const before = this.reorderSnapshot();
        return this.items().some((item, index) => String(item.id) !== String(before[index]?.id));
    });

    /** Commits the current carousel order to the draft and leaves reorder mode */
    public saveOrder(): void {
        const newOrderIds = this.items().map((item) => String(item.id));
        const state = this.stateService.selectChannels();

        const reorderedChannels = newOrderIds
            .map(
                (id) =>
                    state.selectedChannels.find((channel) => String(channel.id) === id) ??
                    state.cachedChannelItems.find((channel) => String(channel.id) === id),
            )
            .filter((channel): channel is ThumbnailItem => channel != null);

        this.stateService.updateSelectChannels({
            selectedIds: newOrderIds,
            selectedChannels:
                reorderedChannels.length > 0 ? reorderedChannels : state.selectedChannels,
        });

        this.isDraggable.set(false);
        this.reorderSnapshot.set([]);
    }

    /** Enters reorder mode, snapshotting the current order so it can be restored */
    public toggleReorder(): void {
        if (!this.isDraggable()) this.reorderSnapshot.set([...this.items()]);

        this.isDraggable.update((value) => !value);
    }

    /** Leaves reorder mode and restores the snapshotted order */
    public cancelReorder(): void {
        this.items.set(this.reorderSnapshot());
        this.reorderSnapshot.set([]);
        this.isDraggable.set(false);
    }

    /**
     * Total byte size of the selected channel's contents, read the way the single channel page
     * reads it: the detail endpoint's `totalSize`, else the sum of its content rows.
     
     * @returns Total size in bytes, or `0` when the channel carries no sized contents.
     */
    protected getChannelSizeBytes(): number {
        const channel = this.fetchedChannelDetails();
        if (channel?.totalSize != null) return channel.totalSize;

        return (channel?.contents ?? []).reduce(
            (total, row) => total + (Number(row.content?.fileSize ?? row.fileSize) || 0),
            0,
        );
    }

    /**
     * Shows the full channel name once the pointer has rested on it for
     * {@link CHANNEL_NAME_TOOLTIP_DELAY_MS}, and only when the heading is cut off with an
     * ellipsis — so the tooltip doesn't pop up as the pointer merely passes over.
     *
     * @param nameElement - The channel name heading.
     * @returns void
     */
    protected onChannelNameHover(nameElement: HTMLElement): void {
        this.clearChannelNameTooltipTimer();
        this.channelNameTooltipTimer = setTimeout(() => {
            this.channelNameTooltipTimer = null;
            this.isChannelNameTooltipVisible.set(nameElement.scrollWidth > nameElement.clientWidth);
        }, CHANNEL_NAME_TOOLTIP_DELAY_MS);
    }

    /** Hides the full-name tooltip, cancelling it if it is still waiting to show. */
    protected onChannelNameLeave(): void {
        this.clearChannelNameTooltipTimer();
        this.isChannelNameTooltipVisible.set(false);
    }

    /** Cancels a pending tooltip show. */
    private clearChannelNameTooltipTimer(): void {
        if (this.channelNameTooltipTimer === null) return;
        clearTimeout(this.channelNameTooltipTimer);
        this.channelNameTooltipTimer = null;
    }

    /**
     * Returns the item whose details are shown, falling back to the first item.
     *
     * @returns The effective selected tile, or `null` when there are none.
     */
    protected getEffectiveSelectedItem(): unknown {
        const selected = this.selectedItem();
        if (selected != null) return selected;

        const list = this.items();
        return list.length > 0 ? list[0] : null;
    }

    /**
     * Runtime of the selected channel, preferring the detail endpoint's field.
     *
     * @returns The runtime in seconds, when known.
     */
    protected getFetchedChannelDuration(): number | string | undefined {
        const channel = this.fetchedChannelDetails();
        return channel?.channelDuration ?? channel?.duration;
    }

    /**
     * Formats a runtime for display.
     *
     * @param seconds - Runtime in seconds.
     * @returns Formatted duration, or `'-'` when unknown.
     */
    protected formatDuration(seconds: number | string | undefined): string {
        return formatChannelDuration(seconds);
    }

    /** Advances to the next step once a video has played out */
    protected onStepEnded(): void {
        this.advanceStep();
    }

    /** Clears the buffering overlay once the current video can play */
    protected onStepReady(): void {
        this.isStepBuffering.set(false);
    }

    /**
     * Skips a step whose media failed, so one bad content cannot stall the rotation.
     *
     * @param step - The step that failed.
     * @returns void
     */
    protected onStepError(step: PreviewContent): void {
        this.advanceStep();
    }

    /** Closes the genre overflow popover */
    protected closeGenrePopover(): void {
        this.genrePopoverOpen.set(false);
    }

    /**
     * Closes the All Genres popover on a click anywhere outside it and its trigger.
     *
     * @param event - The click.
     */
    protected onDocumentClick(event: MouseEvent): void {
        if (!this.genrePopoverOpen()) return;

        const overflow = this.genreOverflowRef()?.nativeElement;
        if (overflow && event.target instanceof Node && overflow.contains(event.target)) return;

        this.closeGenrePopover();
    }

    /**
     * Swallows navigation from links rendered inside carousel items.
     *
     * @param event - The click event from the carousel body.
     * @returns void
     */
    protected onBodyClick(event: MouseEvent): void {
        const target = event.target as HTMLElement;

        // The details card's channel link is the one anchor here meant to navigate.
        if (target.closest('[data-channel-link]')) return;

        if (target.closest('a[href], [routerlink], [routerLink]')) event.preventDefault();
    }

    /**
     * Loads the details of the tile the user clicked.
     *
     * @remarks The grid is selectable, and a selectable pantry tile swallows the click into its
     * selection: it emits `selectionChange` and never `itemClick`. Both are wired so the panel
     * follows the tile either way.
     * @param event - The grid click event.
     * @returns void
     */
    protected onTileClick(event: { item: ThumbnailItem }): void {
        this.showChannel(event.item as CollectionCarouselItem);
    }

    /**
     * Follows the grid's selection, so clicking a tile moves the panel onto that channel.
     *
     * @param event - The grid selection event.
     * @returns void
     */
    protected onTileSelected(event: ThumbnailSelectionEvent): void {
        const item = (event.item ?? event.selectedItems[event.selectedItems.length - 1]) as
            CollectionCarouselItem | undefined;

        if (item) this.showChannel(item);
    }

    /**
     * Applies a drag-and-drop reorder to the tiles, leaving the draft untouched until saved.
     *
     * @param reordered - The full tile list in its new order.
     * @returns void
     */
    protected onItemsReorder(reordered: ThumbnailItem[]): void {
        this.items.set(reordered as CollectionCarouselItem[]);
    }

    /** Restores the saved position into the form */
    private initializeFormFromState(): void {
        this.collectionForm.patchValue({
            position: this.stateService.collectionInformation().position,
        });
    }

    /** Mirrors the reserved position back into the draft */
    private setupFormValueChanges(): void {
        this.collectionForm.valueChanges.pipe(takeUntilDestroyed(this.destroyRef)).subscribe(() => {
            const value = this.collectionForm.getRawValue().position;
            const numValue = value === null ? NaN : Number(value);

            this.stateService.updateCollectionInformation({
                position: isNaN(numValue) ? null : numValue,
            });
        });
    }

    /**
     * Restarts the rotation whenever the selected channel changes, and holds each still for its
     * configured duration.
     *
     * @returns void
     */
    private setupRotationEffect(): void {
        effect((onCleanup) => {
            const step = this.currentStep();

            if (this.stepTimer) {
                clearTimeout(this.stepTimer);
                this.stepTimer = null;
            }

            if (!step) return;

            // Videos advance on their `ended` event; only stills need a timer.
            this.isStepBuffering.set(step.kind === 'video');

            if (step.kind === 'image') {
                this.stepTimer = setTimeout(() => this.advanceStep(), step.holdMs);
            }

            onCleanup(() => {
                if (this.stepTimer) clearTimeout(this.stepTimer);

                this.stepTimer = null;
            });
        });

        // A different channel restarts its rotation from the top.
        effect(() => {
            this.previewSteps();
            this.stepIndex.set(0);
        });
    }

    /** Moves the rotation on by one step, looping at the end */
    private advanceStep(): void {
        const steps = this.previewSteps();
        if (steps.length === 0) return;

        this.stepIndex.update((index) => (index + 1) % steps.length);
    }

    /**
     * Moves the side panel onto a channel and loads its details.
     *
     * @param item - The tile to show.
     * @returns void
     */
    private showChannel(item: CollectionCarouselItem): void {
        if (!item || String(item.id) === String(this.selectedItem()?.id)) return;

        this.selectedItem.set(item);

        if (this.isActive()) this.fetchChannelDetails(item);
    }

    /**
     * Rebuilds the carousel whenever the draft's selection changes, and — while this step is
     * active — fetches the leading channel's details.
     *
     * @returns void
     */
    private setupCarouselEffect(): void {
        effect(() => {
            const state = this.stateService.selectChannels();
            const selectedIds = state.selectedIds || [];
            const selectedChannels = state.selectedChannels || [];
            const cachedItems = state.cachedChannelItems || [];

            // Prefer the picked channel objects, falling back to the last rendered gallery page
            // for anything a search had hidden at the time it was picked.
            const orderedItems = selectedIds
                .map(
                    (id) =>
                        selectedChannels.find((item) => item.id === id) ||
                        cachedItems.find((item) => item.id === id),
                )
                .filter((item): item is ThumbnailItem => item !== undefined);

            const carouselItems = this.mapChannelsToTiles(orderedItems);
            this.items.set(carouselItems);

            if (!this.isActive() || carouselItems.length === 0) return;

            const currentIdsJson = JSON.stringify(selectedIds);
            const firstId = String(carouselItems[0]?.id || '');

            this.lastFetchedIdsJson = currentIdsJson;
            this.isInitialLoading.set(false);

            if (firstId && firstId !== this.lastFetchedSelectedId) {
                this.lastFetchedSelectedId = firstId;
                this.selectedItem.set(carouselItems[0]);
                this.fetchChannelDetails(carouselItems[0]);
            }
        });
    }

    /** Resolves the creator's display name whenever the selected channel's details change */
    private setupCreatorNameEffect(): void {
        effect(() => {
            const createdBy = this.fetchedChannelDetails()?.createdBy;

            this.channelCreatedByName.set('');

            if (!createdBy || !createdBy.trim()) {
                this.isLoadingCreatorName.set(false);
                return;
            }

            // A value with whitespace is already a display name, not a user id.
            if (/\s/.test(createdBy)) {
                this.channelCreatedByName.set(createdBy);
                this.isLoadingCreatorName.set(false);
                return;
            }

            this.resolveCreatorName(createdBy.trim());
        });
    }

    /**
     * Resolves and caches a creator's display name from their user id.
     *
     * @param userId - Creator user identifier.
     * @returns void
     */
    private resolveCreatorName(userId: string): void {
        const cached = this.creatorNameCache.get(userId);

        if (cached) {
            this.channelCreatedByName.set(cached);
            this.isLoadingCreatorName.set(false);
            return;
        }

        this.isLoadingCreatorName.set(true);

        this.usersService
            .getUserById(userId)
            .pipe(
                map((response) => {
                    const user = response.data;
                    return (
                        (user?.firstName && user?.lastName
                            ? `${user.firstName} ${user.lastName}`
                            : undefined) ||
                        user?.username ||
                        user?.firstName ||
                        user?.emailAddress ||
                        ''
                    );
                }),
                catchError(() => of('')),
                takeUntilDestroyed(this.destroyRef),
            )
            .subscribe((displayName) => {
                if (displayName) this.creatorNameCache.set(userId, displayName);

                if (this.fetchedChannelDetails()?.createdBy?.trim() !== userId) return;

                this.channelCreatedByName.set(displayName || '—');
                this.isLoadingCreatorName.set(false);
            });
    }

    /** Tracks the genre row's width so the pill/overflow split can be recomputed */
    private setupResizeObserver(): void {
        effect((onCleanup) => {
            const el = this.genreRowRef()?.nativeElement;
            if (!el) return;

            const observer = new ResizeObserver((entries) => {
                if (!entries[0]) return;

                // Rounded, and only on a real change: sub-pixel churn would otherwise re-run the
                // pill split on every frame.
                const width = Math.round(entries[0].contentRect.width);
                if (width === this.genreRowWidth()) return;

                this.ngZone.run(() => {
                    this.genreRowWidth.set(width);
                });
            });

            observer.observe(el);
            onCleanup(() => {
                observer.disconnect();
            });
        });
    }

    /** Loads the genre palette used to color the pills */
    private loadGenres(): void {
        this.channelService
            .getGenres()
            .pipe(takeUntilDestroyed(this.destroyRef))
            .subscribe({
                next: (raw) => {
                    const response = raw as ApiGenreRawResponse;
                    const genreMap = new Map<string, GenreObject>();

                    (response.data ?? []).forEach((genre) => {
                        const id = String(genre.genreId ?? genre.id ?? '');
                        if (!id) return;

                        genreMap.set(id, {
                            genreId: id,
                            genreName: genre.genreName ?? '',
                            bgColor: genre.bgColor ?? GENRE_FALLBACK_BACKGROUND,
                            textColor: genre.textColor ?? GENRE_FALLBACK_TEXT,
                        });
                    });

                    this.genreDataMap.set(genreMap);
                },
                error: () => this.genreDataMap.set(new Map()),
            });
    }

    /**
     * Normalises picked channels into preview tiles.
     *
     * @remarks The picked items are already gallery tiles, so their genre info tag and stats are
     * kept as-is; only the id, poster, and `originalId` back-reference are normalised.
     * @param channels - Picked channels in play order.
     * @returns Preview tiles.
     */
    private mapChannelsToTiles(channels: ThumbnailItem[]): CollectionCarouselItem[] {
        return channels.map((item) => {
            const source = item as CollectionCarouselItem;
            const src = String(source.src ?? source['thumbnail'] ?? '');

            return {
                ...source,
                id: String(item.id),
                name: item.name || '',
                type: 'image',
                src,
                thumbnail: src,
                metadata: { ...(item.metadata ?? {}), originalId: item.id },
            };
        });
    }

    /**
     * Writes one fetched channel's runtime and content count back into the draft's selected and
     * cached tiles, so the duration survives a hop back to the information step.
     *
     * @param originalId - Id of the channel that was fetched.
     * @param channel - The fetched channel.
     * @returns void
     */
    private saveChannelDuration(originalId: string, channel: ApiChannel): void {
        const rawSeconds = channel.channelDuration;
        if (rawSeconds == null) return;

        const seconds = String(rawSeconds);
        const totalContents =
            channel.totalContents ?? channel.totalContent ?? channel.contents?.length;

        const state = this.stateService.selectChannels();
        const updatedSelectedChannels = [...state.selectedChannels];
        const updatedCachedItems = [...state.cachedChannelItems];
        let hasChanges = false;

        const selectedIdx = updatedSelectedChannels.findIndex(
            (item) => String(item.id) === originalId,
        );

        if (selectedIdx > -1) {
            updatedSelectedChannels[selectedIdx] = {
                ...updatedSelectedChannels[selectedIdx],
                duration: seconds,
                metadata: {
                    ...updatedSelectedChannels[selectedIdx].metadata,
                    channelDuration: rawSeconds,
                    duration: seconds,
                    ...(totalContents != null && { totalContents }),
                },
            };
            hasChanges = true;
        }

        const cachedIdx = updatedCachedItems.findIndex((item) => String(item.id) === originalId);

        if (cachedIdx > -1) {
            updatedCachedItems[cachedIdx] = {
                ...updatedCachedItems[cachedIdx],
                duration: seconds,
                metadata: {
                    ...updatedCachedItems[cachedIdx].metadata,
                    channelDuration: rawSeconds,
                    duration: seconds,
                    ...(totalContents != null && { totalContents }),
                },
            };
            hasChanges = true;
        }

        if (hasChanges) {
            this.stateService.updateSelectChannels({
                selectedChannels: updatedSelectedChannels,
                cachedChannelItems: updatedCachedItems,
            });
        }
    }

    /**
     * Fetches the selected channel's details and patches its tile stats.
     *
     * @param item - The selected carousel item.
     * @returns void
     */
    private fetchChannelDetails(item: CollectionCarouselItem): void {
        if (!item) return;

        const originalId = String(item.metadata?.['originalId'] ?? item.id ?? '');
        if (!originalId) return;

        this.isLoadingDetails.set(true);
        this.fetchedChannelDetails.set(null);

        this.channelService
            .getChannelById(originalId)
            .pipe(takeUntilDestroyed(this.destroyRef))
            .subscribe({
                next: (response) => {
                    const channel = response.data;
                    this.fetchedChannelDetails.set(channel);
                    this.isLoadingDetails.set(false);

                    this.patchTileStats(originalId, channel);
                    this.saveChannelDuration(originalId, channel);
                },
                error: () => {
                    this.fetchedChannelDetails.set(null);
                    this.isLoadingDetails.set(false);
                },
            });
    }

    /**
     * Rewrites one carousel item's info tag with the fetched runtime and genre names.
     *
     * @param channelId - Id of the item to patch.
     * @param channel - Channel details just fetched.
     * @returns void
     */
    private patchTileStats(channelId: string, channel: ApiChannel): void {
        const duration = channel?.channelDuration;
        const genreIds = channel?.genreIds ?? (channel?.genreId ? [channel.genreId] : []);
        const genreMap = this.genreDataMap();

        const genres = genreIds
            .map((id) => genreMap.get(String(id).trim()))
            .filter((genre): genre is GenreObject => !!genre);
        const genreLabel = genres.map((genre) => genre.genreName).join(', ');
        const totalContents =
            channel?.totalContents ?? channel?.totalContent ?? channel?.contents?.length;

        this.items.set(
            this.items().map((item) =>
                String(item.id) === channelId
                    ? {
                          ...item,
                          ...(duration != null && { duration: String(duration) }),
                          showThumbnailInfoTag: !!genreLabel,
                          infoTagText: genreLabel || undefined,
                          infoTagTexts: genres.map((genre) => genre.genreName),
                          infoTagMaxVisible: 1,
                          infoTagMaxWidth: '120px',
                          infoTagVariant: 'custom' as const,
                          infoTagTextColor: genres[0]?.textColor || GENRE_FALLBACK_TEXT,
                          infoTagBackgroundColor: genres[0]?.bgColor || GENRE_FALLBACK_BACKGROUND,
                          infoTagStyles: genres.map((genre) => ({
                              text: genre.textColor,
                              bg: genre.bgColor,
                          })),
                          metadata: {
                              ...(item.metadata as Record<string, unknown>),
                              channelDuration: duration,
                              ...(duration != null && { duration: String(duration) }),
                              ...(totalContents != null && { totalContents }),
                          },
                      }
                    : item,
            ),
        );

        this.cdr.detectChanges();
    }
}
