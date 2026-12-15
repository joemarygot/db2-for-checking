/** Angular Imports */
import { isPlatformBrowser } from '@angular/common';
import {
    ChangeDetectorRef,
    Component,
    computed,
    DestroyRef,
    effect,
    ElementRef,
    inject,
    input,
    NgZone,
    OnDestroy,
    output,
    PLATFORM_ID,
    signal,
    untracked,
    viewChild,
    WritableSignal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Observable, of, shareReplay } from 'rxjs';
import { catchError, map } from 'rxjs/operators';

/** Local Imports */
import {
    buildChannelRemoveMessage,
    ChannelRemoveImpact,
    collectChannelRemoveBlocks,
} from '@shared/utils/channel-remove-impact.util';
import { Logger } from '@shared/utils/logger.util';

/** Third Party Imports */
import { DomSanitizer } from '@angular/platform-browser';
import { AuthService, ChannelService } from '@core';
import { PreviewContent, toPreviewContents } from '@features/channels/utils';
import {
    Button,
    Modal,
    Skeleton,
    ThumbnailActionEvent,
    ThumbnailConfig,
    ThumbnailGalleryComponent,
    ThumbnailItem,
    ThumbnailItemComponent,
    ThumbnailItemSelectionEvent,
    ThumbnailSelectionEvent,
} from '@ntv360/component-pantry';
import { ConfirmationModalComponent } from '@shared/components/modals/confirmation-modal/confirmation-modal.component';
import {
    CHANNEL_DELETE_COPY,
    CHANNEL_REMOVE_COPY,
    ChannelDeleteCopy,
    SVG_ICONS,
} from '@shared/constants';
import { getSanitizedThumbnailContextMenuActions } from '@shared/constants/file-icons';
import {
    CHANNEL_PREVIEW_HIDDEN_CLASS,
    ChannelGalleryActionEvent,
    ChannelGallerySourceItem,
    enrichThumbnailItemForGallery,
    HOVER_PREVIEW_DELAY_MS,
    TILE_SLIDE_MS,
    TILE_WRAP_OFFSET_PX,
} from './channel-gallery.utils';
/** Mutable state for one tile's running rotation preview, so a mouse-leave can unwind it. */
interface PreviewSession {
    /** Set on mouse-leave; every async continuation checks it before touching the DOM. */
    cancelled: boolean;
    /** Pending image-hold timer, if any. */
    timer: ReturnType<typeof setTimeout> | null;
    /** The layer added over the tile's media box. */
    layer: HTMLElement | null;
}

/**
 * Which preview a tile plays while the pointer rests on it.
 *
 * @remarks
 * `video` plays the tile's own `metadata.videoUrl` in place. `channel-rotation` treats the tile
 * as a channel and plays its contents in sequence, fetching them on first hover. `none` leaves
 * hover inert, which is what a reorder surface wants.
 */
export type ChannelGalleryPreviewMode = 'video' | 'channel-rotation' | 'none';

/**
 * Channel Gallery Component
 * Reusable component for displaying a gallery of media items with loading states
 *
 * @remarks
 * Renders each tile as its own `ntv-thumbnail-item` instead of delegating to
 * `ntv-thumbnail-gallery`. That means this component owns the grid layout, the
 * selection set and context-menu arbitration — which in turn removes the need to
 * reach into a gallery's internals to restore selection state.
 */
@Component({
    selector: 'app-channel-gallery',
    imports: [
        ThumbnailItemComponent,
        ThumbnailGalleryComponent,
        Skeleton,
        Button,
        ConfirmationModalComponent,
    ],
    templateUrl: './channel-gallery.component.html',
    styleUrl: './channel-gallery.component.scss',
    standalone: true,
    host: {
        '[class.channel-gallery--success-modal-open]': 'showSuccessModal',
    },
})
export class ChannelGalleryComponent implements OnDestroy {
    /** Cdr */
    private readonly cdr = inject(ChangeDetectorRef);
    /** Channel Service */
    private readonly channelService = inject(ChannelService);
    /** Tears down the affected-blocks lookup with the component. */
    private readonly destroyRef = inject(DestroyRef);
    /** Auth Service */
    private readonly authService = inject(AuthService);
    /** Ng Zone */
    private readonly ngZone = inject(NgZone);
    /** Platform Id */
    private readonly platformId = inject(PLATFORM_ID);
    /** Element Ref */
    private readonly elementRef = inject(ElementRef);
    /** Sanitizer */
    private readonly sanitizer = inject(DomSanitizer);

    /** Reference to the delete modal component */
    private deleteModalRef = viewChild<Modal>('deleteModalRef');

    /**
     * Reference to the internal thumbnail gallery for programmatic control.
     *
     * @remarks
     * Only resolves while {@link useThumbnailGallery} is `true` — the per-tile branch renders no
     * `ntv-thumbnail-gallery` at all — so it is optional and every call site must guard.
     */
    private thumbnailGallery = viewChild<ThumbnailGalleryComponent>('thumbnailGallery');

    /** Pre-sanitized actions for pantry hover overlay (avoids innerHTML sanitization warnings). */
    protected readonly thumbnailContextMenuActions = getSanitizedThumbnailContextMenuActions(
        this.sanitizer,
    );

    /** Sprite-based icon ids. */
    protected readonly svgIcons = SVG_ICONS;

    /** Relative path to the SVG sprite asset. */
    protected readonly spritePath = 'assets/icons/icons-sprite.svg';

    /** Video Cleanup Fns */
    private videoCleanupFns: (() => void)[] = [];

    /** Channel contents keyed by channel id, so re-hovering a tile costs nothing */
    private previewCache = new Map<string, Observable<PreviewContent[]>>();

    /** Rotation preview currently running, if any; only one tile plays at a time */
    private activeSession: PreviewSession | null = null;

    /** Watches for pantry's "+N" tags popover appearing, to correct its placement — see below */
    private tagsPopoverObserver?: MutationObserver;

    /** Capture-phase guard that stops a drag from starting while {@link dragLocked} is on. */
    private readonly blockLockedDragStart = (event: Event): void => {
        const target = event.target as HTMLElement | null;
        if (!target?.closest('.thumbnail-gallery__grid-item')) return;

        if (this.dragLocked()) {
            event.stopPropagation();
            return;
        }

        this.snapshotTileOffsets();
    };

    /** Layout position of every reorderable tile as of the last snapshot (see {@link animateTileShift}). */
    private tileOffsets = new Map<HTMLElement, { x: number; y: number }>();

    /** Watches pantry's grid for the placeholder being moved while a tile is dragged. */
    private tileShiftObserver?: MutationObserver;

    /**
     * The tiles currently laid out in pantry's grid, excluding the floating drag preview.
     *
     * @returns The visible grid items.
     */
    private reorderableTiles(): HTMLElement[] {
        const host: HTMLElement = this.elementRef.nativeElement;
        return Array.from(
            host.querySelectorAll<HTMLElement>(
                '.thumbnail-gallery__grid-item:not(.cdk-drag-preview)',
            ),
        ).filter((tile) => tile.offsetParent !== null);
    }

    /** Records where each tile sits in the grid, so the next layout change can be animated from it. */
    private snapshotTileOffsets(): void {
        this.tileOffsets = new Map(
            this.reorderableTiles().map((tile) => [
                tile,
                { x: tile.offsetLeft, y: tile.offsetTop },
            ]),
        );
    }

    /** Ends every slide in progress and clears the inline styles it left on the tiles. */
    private cancelTileSlides(): void {
        for (const [mover, timer] of this.tileSlideTimers) {
            clearTimeout(timer);
            mover.style.transition = '';
            mover.style.transform = '';
            mover.style.pointerEvents = '';
        }
        this.tileSlideTimers.clear();
    }

    /** Timers that clear the slide styles once a tile has settled. */
    private tileSlideTimers = new Map<HTMLElement, ReturnType<typeof setTimeout>>();

    /**
     * Slides tiles to their new cells while a tile is held and dragged.
     *
     * @remarks
     * CDK's grid sort moves the placeholder in the DOM, so neighbours jump and a CSS transition
     * has nothing to animate. This is a FLIP pass: each tile's content is offset back to where it
     * was, then released with a transition. Only the content moves, with pointer events off,
     * because CDK finds the tile under the pointer by hit-testing — sliding the cell itself would
     * feed back into more swaps. Tiles that wrapped to another row slide in from beside their
     * cell instead of crossing the grid, and stay fully opaque throughout.
     */
    private animateTileShift(): void {
        const previous = this.tileOffsets;

        for (const tile of this.reorderableTiles()) {
            const before = previous.get(tile);
            if (!before) continue;

            const dx = before.x - tile.offsetLeft;
            const dy = before.y - tile.offsetTop;
            if (Math.abs(dx) < 1 && Math.abs(dy) < 1) continue;

            const isPlaceholder = tile.classList.contains('cdk-drag-placeholder');
            const mover = isPlaceholder
                ? tile
                : (tile.querySelector<HTMLElement>('ntv-thumbnail-item') ?? tile);

            // A tile that changed row has wrapped around the grid edge (the last tile of a row
            // becoming the first of the next, or the reverse). Sliding it back would drag it
            // diagonally across the whole grid, so it slides in from just beside its new cell.
            const wrapped = Math.abs(dy) >= 1;
            const inFlight = new DOMMatrix(getComputedStyle(mover).transform);
            const startX = wrapped ? Math.sign(dx) * TILE_WRAP_OFFSET_PX : dx + inFlight.m41;
            const startY = wrapped ? 0 : dy + inFlight.m42;

            mover.style.transition = 'none';
            mover.style.pointerEvents = 'none';
            mover.style.transform = `translate(${startX}px, ${startY}px)`;
            void mover.offsetWidth;
            mover.style.transition = `transform ${TILE_SLIDE_MS}ms cubic-bezier(0.25, 0.8, 0.25, 1)`;
            mover.style.transform = '';

            clearTimeout(this.tileSlideTimers.get(mover));
            this.tileSlideTimers.set(
                mover,
                setTimeout(() => {
                    mover.style.transition = '';
                    mover.style.pointerEvents = '';
                    this.tileSlideTimers.delete(mover);
                }, TILE_SLIDE_MS + 30),
            );
        }

        this.snapshotTileOffsets();
    }

    constructor() {
        // Mirror the `selectedIds` input into the internal set the tiles read from.
        effect(() => {
            const ids = this.selectedIds();
            this.selectedIdSet.set(new Set(ids.map((id) => String(id))));
        });

        // Seed thumbnail gallery's own internal state with our own copy of selectedIds
        // so when the thumbnail gallery is rebuilt, it still remembers the selected ids
        effect(() => {
            const gallery = this.thumbnailGallery();
            const ids = this.selectedIds();
            if (!gallery) return;

            untracked(() => this.seedGallerySelection(gallery, ids));
        });

        // Ensure video hover handlers and visual setup (posters) run when items change
        effect(() => {
            const items = this.items();
            if (items.length > 0 && isPlatformBrowser(this.platformId)) {
                setTimeout(() => {
                    this.setupVideoHoverHandlers();
                }, 100);
            }
        });

        if (isPlatformBrowser(this.platformId)) {
            const host: HTMLElement = this.elementRef.nativeElement;
            host.addEventListener('mousedown', this.blockLockedDragStart, true);
            host.addEventListener('touchstart', this.blockLockedDragStart, true);

            this.tileShiftObserver = new MutationObserver((mutations) => {
                if (!this.isReordering()) return;

                const gridMutations = mutations.filter((mutation) =>
                    (mutation.target as HTMLElement).classList?.contains('thumbnail-gallery__grid'),
                );
                if (!gridMutations.length) return;

                const host: HTMLElement = this.elementRef.nativeElement;
                const isDragging =
                    !!host.querySelector('.cdk-drag-placeholder') &&
                    gridMutations.some((mutation) =>
                        (mutation.target as HTMLElement).classList.contains(
                            'cdk-drop-list-dragging',
                        ),
                    );

                if (isDragging) this.animateTileShift();
                else this.cancelTileSlides();
            });
            this.tileShiftObserver.observe(host, { childList: true, subtree: true });

            /**
             * Pantry's own "+N" tags popover (`.thumbnail-item__tags-popover`) does flip above
             * its trigger when it would overflow the viewport — but the check
             * (`onInfoTagEnter` in the pantry source) compares against a hardcoded 120px
             * assumed height, not the popover's real, scrollable height (our own SCSS caps it
             * at up to 320px for a channel with many genres). For a tile in the bottom part of
             * the grid, pantry's own flip math still thinks 120px fits below and leaves it
             * there, even though the real box runs off the bottom of the viewport.
             *
             * The popover renders inside the tile's own template, not portalled elsewhere, so a
             * MutationObserver on the host catches it the instant pantry inserts it — strictly
             * after pantry has already set its (wrong) position, so there's no event-ordering
             * race to reposition it correctly.
             */
            this.tagsPopoverObserver = new MutationObserver((mutations) => {
                for (const mutation of mutations) {
                    mutation.addedNodes.forEach((node) => {
                        if (!(node instanceof HTMLElement)) return;
                        const popover = node.matches('.thumbnail-item__tags-popover')
                            ? node
                            : node.querySelector<HTMLElement>('.thumbnail-item__tags-popover');
                        if (popover) this.repositionTagsPopoverIfClipped(popover);
                    });
                }
            });
            this.tagsPopoverObserver.observe(this.elementRef.nativeElement, {
                childList: true,
                subtree: true,
            });
        }
    }

    /**
     * @private
     * @description Flips a just-opened tags popover above its trigger when it overflows the
     * bottom of the viewport, working around pantry's own flip check using a hardcoded 120px
     * height assumption (see the constructor).
     * @param popover - The popover element pantry just inserted.
     * @returns void
     */
    private repositionTagsPopoverIfClipped(popover: HTMLElement): void {
        const rect = popover.getBoundingClientRect();
        if (rect.bottom <= window.innerHeight) return;

        const tile = popover.closest<HTMLElement>('ntv-thumbnail-item, .thumbnail-item');
        const trigger = tile?.querySelector<HTMLElement>('.thumbnail-item__info-tag');
        if (!trigger) return;

        // Same 6px gap / 8px margin pantry's own placement math uses (onInfoTagEnter)
        const gap = 6;
        const margin = 8;
        const triggerRect = trigger.getBoundingClientRect();
        popover.style.top = `${Math.max(margin, triggerRect.top - rect.height - gap)}px`;
    }

    /** Items to display in the gallery (raw API stats are enriched per item before render) */
    public items = input<ChannelGallerySourceItem[]>([]);

    /** Items enriched with per-channel totalMins/totalContents for the tiles */
    public readonly formattedItems = computed<ThumbnailItem[]>(() => {
        const raw = this.items();
        return raw.map((item) => enrichThumbnailItemForGallery(item));
    });

    /** Loading state */
    public isLoading = input<boolean>(false);

    /** Initial load complete flag */
    public initialLoadComplete = input<boolean>(false);

    /** Thumbnail configuration */
    public config = input<Partial<ThumbnailConfig>>({
        clickable: true,
        showLabels: true,
        showMetadata: true,
        showFileSize: true,
        showModified: true,
        disableRightClick: true,
        showThumbnailInfoTag: true,
        showDuration: false,
        layout: 'grid',
        columns: 9,
        gap: '0.5rem',
        size: 'sm',
        variant: 'default',
        hoverEffects: true,
    });

    /** Whether to use the thumbnail-gallery or the ntv-thumbnail item */
    public useThumbnailGallery = input<boolean>(false);

    /** Whether to add padding to the grid content layout or not. Defaults to `true`*/
    public addGridContentPadding = input<boolean>(true);

    /**
     * Whether the tile grid reflows with the viewport instead of holding {@link columns}.
     *
     * @remarks
     * Off by default so existing callers keep the fixed column count they were built against.
     * When on, `columns` becomes a ceiling rather than a count and the grid clamps itself down
     * at each breakpoint.
     */
    public responsiveLayout = input<boolean>(false);

    /**
     * Whether tiles can be dragged to reorder them.
     *
     * @remarks
     * Reordering is pantry's, so this only has an effect under {@link useThumbnailGallery}.
     */
    public draggable = input<boolean>(false);

    /**
     * Keeps the draggable markup rendered but refuses to start a drag.
     *
     * @remarks
     * Pantry swaps its whole grid when {@link draggable} flips, which re-creates every tile and
     * makes the gallery flicker. A surface that toggles reordering on and off passes
     * `[draggable]="true"` permanently and drives this flag instead.
     */
    public dragLocked = input<boolean>(false);

    /** Whether tiles are currently reorderable: draggable markup and not locked. */
    public isReordering = computed<boolean>(() => this.draggable() && !this.dragLocked());

    /** Which preview plays on hover; see {@link ChannelGalleryPreviewMode}. */
    public previewMode = input<ChannelGalleryPreviewMode>('video');

    /** Number of columns for the gallery */
    public columns = input<number>(9);

    /** Whether items are selectable */
    public selectable = input<boolean>(false);

    /** Whether multi-select is enabled */
    public multiSelect = input<boolean>(false);

    /** Pre-selected item IDs */
    public selectedIds = input<string[]>([]);

    /**
     * Ids currently selected, as the `Set` each tile expects.
     *
     * @remarks
     * Seeded from the {@link selectedIds} input and then owned locally, since selection
     * is toggled tile by tile rather than by a parent gallery.
     */
    public selectedIdSet = signal<Set<string>>(new Set<string>());

    /**
     * Id of the tile whose context menu is open, or `null` when none is.
     *
     * @remarks
     * Tiles render their own context menu when standalone, so this arbitrates between
     * them and keeps only one open at a time.
     */
    public activeContextMenuId = signal<string | null>(null);

    /** Whether to show action buttons */
    public showActionButtons = input<boolean>(true);

    /** Whether to show edit button */
    public showEditButton = input<boolean>(true);

    /** True if current role is restricted (Dealer / Dealer Admin); hides the edit button */
    public readonly isDealerScopedRole = this.authService.isDealerScoped;

    /** Delete confirmation wording; Dealer and Dealer Admin only remove the channel from their page */
    public readonly deleteCopy = computed<ChannelDeleteCopy>(() =>
        this.isDealerScopedRole() ? CHANNEL_REMOVE_COPY : CHANNEL_DELETE_COPY,
    );

    /** Name of the channel in the open delete confirmation. */
    public deletingChannelName = signal<string>('');

    /** Blocks that play the channel a Dealer or Dealer Admin is about to remove. */
    public removeImpact = signal<ChannelRemoveImpact | null>(null);

    /** Delete confirmation message; for Dealer and Dealer Admin it names the blocks the removal affects. */
    public readonly deleteMessage = computed<string>(() =>
        this.isDealerScopedRole()
            ? buildChannelRemoveMessage(
                  this.deletingChannelName(),
                  this.removeImpact(),
                  !this.isDealerRole(),
              )
            : this.deleteCopy().message,
    );

    /** Whether the signed-in role is Dealer, whose Playing Where reply holds only its own branch. */
    private readonly isDealerRole = computed<boolean>(
        () => this.authService.effectiveRoleName()?.toLowerCase() === 'dealer',
    );

    /** Whether to show delete button */
    public showDeleteButton = input<boolean>(true);

    /** Whether eye icon is visible */
    public eyeIconVisible = input<boolean>(false);

    /** Number of skeleton items to show during loading */
    public skeletonCount = input<number>(27);

    /** Pagination: Whether there are more items to load */
    public hasMore = input<boolean>(false);

    /** Pagination: Whether more items are currently being loaded */
    public isLoadingMore = input<boolean>(false);

    /** Pagination: Total number of items available */
    public totalItems = input<number>(0);

    /** Noun used in the footer count, e.g. `Showing 10 of 14 channels` */
    public itemLabel = input<string>('items');

    /** Height of the gallery content area */

    /** Whether to show the default pagination footer */
    public showFooter = input<boolean>(true);

    /** Whether to show duration on thumbnails (forwarded to each tile) */
    public showDuration = input<boolean | undefined>(undefined);

    /** Whether to show total minutes on thumbnails */
    public showTotalMins = input<boolean>(false);

    /** Whether to show total content count on thumbnails */
    public showTotalContents = input<boolean>(false);

    /** Explicit thumbnail width */
    public thumbnailWidth = input<string | undefined>(undefined);

    /** Explicit thumbnail height */
    public thumbnailHeight = input<string | undefined>(undefined);

    /** Info tag text color (forwarded to each tile) */
    public infoTagTextColor = input<string>('');

    /** Info tag background color (forwarded to each tile) */
    public infoTagBackgroundColor = input<string>('');

    /** Whether to handle delete internally with a modal or just emit actionClick */
    public handleDeleteInternally = input<boolean>(true);

    /** Event emitted when an item is clicked */
    public itemClick = output<{
        item: ThumbnailItem;
        index: number;
        event: Event;
        duration?: number | string;
    }>();

    /** Event emitted when load more is clicked */
    public loadMore = output();

    /** Event emitted when selection changes */
    public selectionChange = output<ThumbnailSelectionEvent>();

    /** Event emitted when edit button is clicked */
    public editClick = output<ThumbnailItem>();

    /** Event emitted when action button is clicked */
    public actionClick = output<ChannelGalleryActionEvent>();

    /** Event emitted when an item is successfully deleted */
    public itemDeleted = output();

    /** Emitted with the full list in its new order once a drag settles */
    public itemsReorder = output<ThumbnailItem[]>();

    /** Delete Modal State */
    public deleteModal: boolean = false;
    /** Is Delete Loading */
    public isDeleteLoading: boolean = false;
    /** Deleting Channel Id */
    public deletingChannelId: string | null = null;

    /** Show Success Modal */
    public showSuccessModal: boolean = false;

    /**
     * @public
     * @definition Handles item click event
     * Handles item click event
     * @param event - Click event data
     */
    public onItemClick(event: { item: ThumbnailItem; index: number; event: Event }): void {
        this.itemClick.emit({
            ...event,
            duration: (event.item as ThumbnailItem & { duration?: number | string }).duration,
        });
    }

    /**
     * @public
     * @definition Handles a tile toggling its own selection.
     * @description Applies the toggle to the local selection set, honouring
     * {@link multiSelect}, then emits the aggregate selection to the host.
     * @param event - Selection toggle from a single tile.
     * @returns void
     */
    public onSelectionToggle(event: ThumbnailItemSelectionEvent): void {
        const itemId = String(event.item?.id ?? '');
        if (!itemId) return;

        const current = this.selectedIdSet();
        const willSelect = event.selected ?? !current.has(itemId);

        // Single-select replaces the set; multi-select adds to or removes from it.
        const next = this.multiSelect() ? new Set(current) : new Set<string>();
        if (willSelect) next.add(itemId);
        else next.delete(itemId);

        this.selectedIdSet.set(next);
        this.emitSelectionChange(event.item, willSelect, event.event, event.source, event.index);
    }

    /**
     * @public
     * @definition Mirrors the pantry gallery's selection when running in gallery mode.
     * @description Bound to `ntv-thumbnail-gallery`'s `selectionChange`. The gallery owns the
     * selection in that mode, so this copies its result into {@link selectedIdSet} — keeping the
     * set truthful for both modes — and forwards the event to the host unchanged.
     * @param event - Selection event raised by the pantry gallery.
     * @returns void
     */
    public onSelectionChange(event: ThumbnailSelectionEvent): void {
        const selected = event?.selectedItems ?? [];
        this.selectedIdSet.set(new Set(selected.map((item) => String(item.id))));
        this.selectionChange.emit(event);
    }

    /**
     * Writes the given ids into the pantry gallery's own selection.

     * @param gallery - The rendered pantry gallery.
     * @param ids - Ids to mark selected.
     * @returns void
     */
    private seedGallerySelection(gallery: ThumbnailGalleryComponent, ids: string[]): void {
        const selection = (gallery as unknown as { selectedItems?: WritableSignal<Set<string>> })
            .selectedItems;
        if (typeof selection?.set !== 'function') return;

        selection.set(new Set(ids.map((id) => String(id))));
    }

    /**
     * @public
     * @definition Select all items in the gallery
     * Select all items in the gallery
     * @returns void
     *
     * @remarks
     * Branches on {@link useThumbnailGallery}: in gallery mode the pantry gallery owns the
     * selection, so delegating is enough and it raises its own `selectionChange`. In tile mode
     * this component owns the set and emits the change itself. Doing both would emit twice.
     */
    public selectAll(): void {
        if (this.useThumbnailGallery()) {
            this.thumbnailGallery()?.selectAll();
            return;
        }

        const items = this.formattedItems();
        this.selectedIdSet.set(new Set(items.map((item) => String(item.id))));
        this.emitSelectionChange(null, true, new Event('selectall'));
    }

    /**
     * @public
     * @definition Clear all selected items in the gallery
     * Clear all selected items in the gallery
     * @returns void
     *
     * @remarks
     * Mirrors {@link selectAll}'s split between the two rendering modes.
     */
    public clearSelection(): void {
        if (this.useThumbnailGallery()) {
            this.thumbnailGallery()?.clearSelection();
            return;
        }

        this.selectedIdSet.set(new Set<string>());
        this.emitSelectionChange(null, false, new Event('clearselection'));
    }

    /**
     * @public
     * @definition Tracks which tile owns the open context menu.
     * @param event - Context-menu request from a single tile.
     * @returns void
     */
    public onContextMenuRequest(event: { item: ThumbnailItem; event: Event }): void {
        const itemId = String(event.item?.id ?? '');
        this.activeContextMenuId.set(this.activeContextMenuId() === itemId ? null : itemId || null);
    }

    /**
     * @private
     * @definition Emits the aggregate selection state to the host.
     * @param item - The tile that changed, or `null` for bulk operations.
     * @param selected - Whether that tile ended up selected.
     * @param event - Originating DOM event.
     * @param source - Which affordance triggered the change.
     * @param index - Index of the changed tile, when known.
     * @returns void
     */
    private emitSelectionChange(
        item: ThumbnailItem | null,
        selected: boolean,
        event: Event,
        source?: 'checkbox' | 'name' | 'thumbnail',
        index?: number,
    ): void {
        const ids = this.selectedIdSet();
        const selectedItems = this.formattedItems().filter((entry) => ids.has(String(entry.id)));

        this.selectionChange.emit({
            selectedItems,
            item,
            selected,
            event,
            source,
            index,
        } as ThumbnailSelectionEvent);
    }

    /**
     * @public
     * @definition Handles edit click event
     * @description Fires for both the hover edit button and the "Edit" context-menu entry,
     * since a standalone tile funnels both into its `editClick` output.
     * @param item - The tile being edited.
     * @returns void
     *
     * @remarks
     * Emits on **both** {@link editClick} and {@link actionClick}. `ntv-thumbnail-gallery`
     * used to raise a generic action event for context-menu picks, which is what consumers
     * bind to; re-emitting as `{ action: 'edit' }` keeps that contract intact now that the
     * tile reports edit through a typed output instead.
     */
    public onEdit(item: ThumbnailItem): void {
        this.activeContextMenuId.set(null);
        this.editClick.emit(item);
        this.actionClick.emit({ action: 'edit', item, event: new Event('edit') });
    }

    /**
     * @public
     * @definition Handles a tile's delete button.
     * @description Opens the built-in confirmation when {@link handleDeleteInternally} is
     * set; otherwise forwards the intent to the host as an action click.
     * @param item - The tile requesting deletion.
     * @returns void
     */
    public onDeleteClick(item: ThumbnailItem): void {
        this.activeContextMenuId.set(null);

        if (item?.id && this.handleDeleteInternally()) {
            this.onDelete(item);
            return;
        }

        this.actionClick.emit({ action: 'delete', item, event: new Event('delete') });
    }

    /**
     * @public
     * @definition Handles a context-menu action raised by the pantry gallery.
     * @description Bound to `ntv-thumbnail-gallery`'s `actionClick`. The gallery has no
     * `editClick` output of its own — edit and delete both arrive here — so this is the only
     * route context-menu picks take in gallery mode. Delete is intercepted so the built-in
     * confirmation still applies; everything else is forwarded to the host.
     * @param event - Action event raised by the pantry gallery.
     * @returns void
     */
    public onActionClick(event: ThumbnailActionEvent): void {
        const action = (event?.action ?? '').toLowerCase();
        const item = event?.item;

        if (action === 'delete' && item?.id && this.handleDeleteInternally()) {
            this.onDelete(item);
            return;
        }

        if (action === 'edit') {
            this.editClick.emit(item);
        }

        this.actionClick.emit({
            action: action === 'delete' ? 'delete' : 'edit',
            item,
            event: event?.event ?? new Event(action || 'action'),
        });
    }

    /**
     * @public
     * @definition Open delete modal
     * Open delete modal
     * @param item - Item to delete
     */
    public onDelete(item: ThumbnailItem): void {
        if (item?.id) {
            this.deletingChannelId = item.id;
            this.deletingChannelName.set(item.name ?? '');
            this.deleteModal = true;
            if (this.isDealerScopedRole()) this.loadRemoveImpact(item.id);

            setTimeout(() => {
                this.deleteModalRef()?.open();
            }, 0);
        }
    }

    /**
     * @public
     * @definition Close delete modal
     * @description Dismisses the confirmation and resets its state. Takes no payload:
     * `app-confirmation-modal`'s `cancel`/`modalClose` outputs are both `void`, and
     * confirmation is routed separately through {@link confirmDelete}.
     * @returns void
     */
    public closeDeleteModal(): void {
        this.deleteModal = false;
        this.deletingChannelId = null;
        this.isDeleteLoading = false;
        this.removeImpact.set(null);
    }

    /**
     * Looks up the blocks that play the channel, for the Remove Channel confirmation.
     *
     * @param channelId - The channel being removed.
     */
    private loadRemoveImpact(channelId: string): void {
        this.removeImpact.set({ state: 'loading', blocks: [] });
        this.channelService
            .getPlayingWhere(channelId)
            .pipe(takeUntilDestroyed(this.destroyRef))
            .subscribe({
                next: (dealers) => {
                    if (this.deletingChannelId !== channelId) return;
                    this.removeImpact.set({
                        state: 'ready',
                        blocks: collectChannelRemoveBlocks(dealers, !this.isDealerRole()),
                    });
                },
                error: () => {
                    if (this.deletingChannelId !== channelId) return;
                    this.removeImpact.set({ state: 'error', blocks: [] });
                },
            });
    }

    /**
     * @public
     * @definition Confirm deletion
     * Confirm deletion
     * @returns void
     */
    public confirmDelete(): void {
        if (!this.deletingChannelId) return;

        this.isDeleteLoading = true;
        const userId = this.authService.getUserId() ?? '';
        const deleteRequest$ =
            this.isDealerScopedRole() && userId
                ? this.channelService.deleteChannelForUser(this.deletingChannelId, userId)
                : this.channelService.deleteChannel(this.deletingChannelId);

        deleteRequest$.subscribe({
            next: () => {
                this.isDeleteLoading = false;
                this.deleteModal = false;
                this.deletingChannelId = null;
                this.showSuccessModal = true;
                this.cdr.detectChanges();
                // Emit on next tick so success modal can render before parent refreshes list
                setTimeout(() => {
                    this.itemDeleted.emit();
                }, 0);
            },
            error: (err: unknown) => {
                Logger.error('ChannelGalleryComponent', 'Failed to delete channel:', err);
                this.isDeleteLoading = false;
            },
        });
    }

    /**
     * @public
     * @definition Toggle success modal
     * Toggle success modal
     * @returns void
     */
    public toggleSuccessModal(): void {
        this.showSuccessModal = !this.showSuccessModal;
    }

    /**
     * @public
     * @definition Calculates the number of skeleton items to display based on columns
     * Calculates the number of skeleton items to display based on columns
     * Shows 3 rows worth of skeletons, or uses skeletonCount if provided
     * @returns Number of skeleton items
     */
    public getSkeletonCount(): number {
        // If skeletonCount is explicitly provided and different from default, use it
        const providedCount = this.skeletonCount();
        if (providedCount !== 27) return providedCount;

        // Otherwise, calculate based on columns (3 rows worth)
        const cols = this.columns();
        return cols * 3;
    }

    /**
     * @public
     * @definition Creates an array of numbers for skeleton loading
     * Creates an array of numbers for skeleton loading
     * @param count - Number of items
     * @returns Array of numbers
     */
    public getSkeletonArray(count: number): number[] {
        return Array.from({ length: count }, (_, i) => i);
    }

    /**
     * @public
     * @definition Get the pagination text
     * Get the pagination text
     * @returns Pagination text string
     */
    public getPaginationText(): string {
        return `Showing ${this.items().length} of ${this.totalItems()} ${this.itemLabel()}`;
    }

    /**
     * @private
     * @definition Sets up simple video hover handlers - play on hover, pause on leave
     * @description Sets up simple video hover handlers - play on hover, pause on leave
     * @returns void
     */
    private setupVideoHoverHandlers(): void {
        if (!isPlatformBrowser(this.platformId)) return;

        const mode = this.previewMode();
        if (mode === 'none') return;
        if (mode === 'channel-rotation') {
            this.setupChannelRotationHoverHandlers();
            return;
        }

        // Run outside Angular zone to avoid change detection
        this.ngZone.runOutsideAngular(() => {
            requestAnimationFrame(() => {
                // Scope querySelectorAll to the component element
                const container = this.elementRef.nativeElement;
                let items = container.querySelectorAll('.thumbnail-item');
                if (items.length === 0) {
                    items = container.querySelectorAll('.thumbnail-item__container');
                }

                items.forEach((item: Element, index: number) => {
                    const el = item as HTMLElement;
                    const dataItem = this.formattedItems()[index];
                    if (!dataItem) return;

                    const video = el.querySelector('video')!;
                    if (!video) return;

                    // Always try to set poster if missing
                    const poster =
                        video.getAttribute('poster') || dataItem.metadata?.['thumbnail'] || '';
                    if (poster && !video.poster) video.poster = poster;

                    if (el.getAttribute('data-hover-initialized') === 'true') return;

                    el.setAttribute('data-hover-initialized', 'true');
                    video.preload = 'metadata';
                    video.muted = true;
                    video.playsInline = true;
                    video.loop = true;

                    el.classList.add('video-ready');

                    let hoverTimeout: ReturnType<typeof setTimeout> | null = null;

                    const onEnter = () => {
                        if (el.classList.contains('conversion-pending')) return;

                        if (hoverTimeout) clearTimeout(hoverTimeout);
                        hoverTimeout = setTimeout(() => {
                            if (el.classList.contains('conversion-pending')) return;

                            const videoUrl = dataItem.metadata?.['videoUrl'];
                            // Only load source if not already loaded
                            if (!video.getAttribute('src') && videoUrl) {
                                video.src = videoUrl;
                                video.load();
                            }

                            if (video.readyState < 3) {
                                el.classList.add('video-loading');
                                el.classList.remove('video-ready');
                                const onCanPlay = () => {
                                    if (el.classList.contains('conversion-pending')) {
                                        el.classList.remove('video-loading');
                                        el.classList.add('video-ready');
                                        return;
                                    }
                                    el.classList.remove('video-loading');
                                    el.classList.add('video-ready');
                                    video.play().catch(() => {});
                                };
                                video.addEventListener('canplay', onCanPlay, { once: true });
                            } else {
                                if (!el.classList.contains('conversion-pending')) {
                                    video.play().catch(() => {});
                                }
                            }
                        }, 1200);
                    };

                    const onLeave = () => {
                        if (hoverTimeout) {
                            clearTimeout(hoverTimeout);
                            hoverTimeout = null;
                        }
                        if (el.classList.contains('conversion-pending')) return;
                        el.classList.remove('video-loading');
                        el.classList.add('video-ready');
                        video.pause();
                        video.currentTime = 0;
                    };

                    el.addEventListener('mouseenter', onEnter);
                    el.addEventListener('mouseleave', onLeave);

                    this.videoCleanupFns.push(() => {
                        el.removeEventListener('mouseenter', onEnter);
                        el.removeEventListener('mouseleave', onLeave);
                        if (hoverTimeout) clearTimeout(hoverTimeout);
                    });
                });
            });
        });
    }

    /**
     * @private
     * @description Binds hover-to-rotate handlers on every tile.
     * @remarks Resting on a tile plays that channel the way it actually plays: its contents in
     * sequence, videos to their end and stills for their configured hold, looping at the end.
     * The contents are not in the gallery payload, so the first hover fetches them and every
     * later hover reuses the cached result.
     * @returns void
     */
    private setupChannelRotationHoverHandlers(): void {
        this.ngZone.runOutsideAngular(() => {
            requestAnimationFrame(() => {
                const container = this.elementRef.nativeElement;
                let tiles = container.querySelectorAll('.thumbnail-item');
                if (tiles.length === 0) {
                    tiles = container.querySelectorAll('.thumbnail-item__container');
                }

                tiles.forEach((tile: Element, index: number) => {
                    const el = tile as HTMLElement;
                    const dataItem = this.formattedItems()[index];
                    if (!dataItem || el.getAttribute('data-hover-initialized') === 'true') {
                        return;
                    }

                    el.setAttribute('data-hover-initialized', 'true');

                    const channelId = String(dataItem.id ?? '');
                    let hoverTimeout: ReturnType<typeof setTimeout> | null = null;

                    const onEnter = () => {
                        // Reordering owns the pointer; a preview underneath it just fights the drag.
                        if (!channelId || this.isReordering()) return;

                        if (hoverTimeout) clearTimeout(hoverTimeout);
                        hoverTimeout = setTimeout(() => {
                            this.startPreview(el, channelId);
                        }, HOVER_PREVIEW_DELAY_MS);
                    };

                    const onLeave = () => {
                        if (hoverTimeout) {
                            clearTimeout(hoverTimeout);
                            hoverTimeout = null;
                        }
                        this.stopPreview();
                    };

                    el.addEventListener('mouseenter', onEnter);
                    el.addEventListener('mouseleave', onLeave);

                    this.videoCleanupFns.push(() => {
                        el.removeEventListener('mouseenter', onEnter);
                        el.removeEventListener('mouseleave', onLeave);
                        if (hoverTimeout) clearTimeout(hoverTimeout);
                    });
                });
            });
        });
    }

    /**
     * @private
     * @description Opens a preview layer over a tile and starts its channel rotation.
     * @param tile - The hovered tile element.
     * @param channelId - Channel whose contents should play.
     * @returns void
     */
    private startPreview(tile: HTMLElement, channelId: string): void {
        this.stopPreview();

        const mediaBox = tile.querySelector('.thumbnail-item__content');
        if (!mediaBox) return;

        const session: PreviewSession = { cancelled: false, timer: null, layer: null };
        this.activeSession = session;

        const layer = this.buildPreviewLayer();
        session.layer = layer;
        mediaBox.appendChild(layer);

        this.previewContents(channelId).subscribe((contents) => {
            if (session.cancelled) return;

            if (contents.length === 0) {
                this.stopPreview();
                return;
            }

            this.playPreviewStep(session, contents, 0);
        });
    }

    /**
     * @private
     * @description Tears down the running preview, if any, and restores the tile's poster.
     * @returns void
     */
    private stopPreview(): void {
        const session = this.activeSession;
        if (!session) return;

        session.cancelled = true;
        if (session.timer) clearTimeout(session.timer);

        const video = session.layer?.querySelector('video');
        if (video) {
            video.pause();
            video.removeAttribute('src');
            video.load();
        }

        session.layer?.remove();
        this.activeSession = null;
    }

    /**
     * @private
     * @description Plays one step of a channel's rotation, then queues the next.
     * @param session - The running preview.
     * @param contents - The channel's contents in play order.
     * @param index - Step to play; wraps back to the start at the end.
     * @returns void
     */
    private playPreviewStep(
        session: PreviewSession,
        contents: PreviewContent[],
        index: number,
    ): void {
        if (session.cancelled || !session.layer) return;

        const step = contents[index % contents.length];
        const next = () => this.playPreviewStep(session, contents, index + 1);

        const video = session.layer.querySelector('video') as HTMLVideoElement;
        const image = session.layer.querySelector('img') as HTMLImageElement;

        if (step.kind === 'video') {
            image.classList.add(CHANNEL_PREVIEW_HIDDEN_CLASS);
            video.classList.remove(CHANNEL_PREVIEW_HIDDEN_CLASS);
            this.togglePreviewOverlay(session, true);

            video.src = step.url;
            video.onended = next;
            video.oncanplay = () => {
                if (session.cancelled) return;
                this.togglePreviewOverlay(session, false);
                video.play().catch((err: unknown) => {
                    // Autoplay can still be refused; skip rather than stalling the rotation.
                    Logger.warn('ChannelGalleryComponent', 'Preview autoplay refused:', err);
                    next();
                });
            };
            video.onerror = () => {
                Logger.warn(
                    'ChannelGalleryComponent',
                    `Preview content failed to load, skipping: ${step.url}`,
                );
                next();
            };
            video.load();
            return;
        }

        video.classList.add(CHANNEL_PREVIEW_HIDDEN_CLASS);
        image.classList.remove(CHANNEL_PREVIEW_HIDDEN_CLASS);
        image.src = step.url;
        this.togglePreviewOverlay(session, false);
        session.timer = setTimeout(next, step.holdMs);
    }

    /**
     * @private
     * @description Shows or hides the buffering overlay.
     * @param session - The running preview.
     * @param visible - Whether the overlay should be shown.
     * @returns void
     */
    private togglePreviewOverlay(session: PreviewSession, visible: boolean): void {
        const overlay = session.layer?.querySelector('.channel-preview__overlay');
        overlay?.classList.toggle('channel-preview__overlay--hidden', !visible);
    }

    /**
     * @private
     * @description Builds the preview layer: a video, a still, and a buffering overlay.
     * @returns The detached layer element.
     */
    private buildPreviewLayer(): HTMLElement {
        const layer = document.createElement('div');
        layer.className = 'channel-preview';

        const video = document.createElement('video');
        video.className = `channel-preview__media ${CHANNEL_PREVIEW_HIDDEN_CLASS}`;
        video.preload = 'auto';
        // Chrome only honours muted autoplay on a dynamically created element when the attribute
        // is present; the property alone is not enough and `play()` is rejected.
        video.muted = true;
        video.setAttribute('muted', '');
        video.playsInline = true;
        video.setAttribute('playsinline', '');

        const image = document.createElement('img');
        image.className = `channel-preview__media ${CHANNEL_PREVIEW_HIDDEN_CLASS}`;
        image.alt = '';

        const overlay = document.createElement('div');
        overlay.className = 'channel-preview__overlay';
        overlay.appendChild(document.createElement('span'));

        layer.append(video, image, overlay);
        return layer;
    }

    /**
     * @private
     * @description Resolves a channel's contents as playable preview steps, cached per channel.
     * @param channelId - Channel to resolve.
     * @returns Observable of the channel's rotation; empty when it has nothing playable.
     */
    private previewContents(channelId: string): Observable<PreviewContent[]> {
        const cached = this.previewCache.get(channelId);
        if (cached) return cached;

        const contents$ = this.channelService.getChannelById(channelId).pipe(
            map((response) => toPreviewContents(response.data)),
            catchError((err: unknown) => {
                Logger.error(
                    'ChannelGalleryComponent',
                    `Failed to load preview contents for channel ${channelId}:`,
                    err,
                );
                return of([] as PreviewContent[]);
            }),
            shareReplay(1),
        );

        this.previewCache.set(channelId, contents$);
        return contents$;
    }

    /**
     * @public
     * @definition Ng On Destroy
     */
    ngOnDestroy(): void {
        const host: HTMLElement = this.elementRef.nativeElement;
        host.removeEventListener('mousedown', this.blockLockedDragStart, true);
        host.removeEventListener('touchstart', this.blockLockedDragStart, true);
        this.tileShiftObserver?.disconnect();
        this.stopPreview();
        this.videoCleanupFns.forEach((fn) => {
            fn();
        });
        this.videoCleanupFns = [];
        this.tagsPopoverObserver?.disconnect();
    }
}
