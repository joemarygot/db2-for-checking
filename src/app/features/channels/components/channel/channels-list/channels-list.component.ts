/** Angular Imports */
import {
    afterNextRender,
    Component,
    computed,
    DestroyRef,
    effect,
    ElementRef,
    HostListener,
    inject,
    Injector,
    input,
    OnDestroy,
    output,
    signal,
    untracked,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';

/** Third-Party Imports */
import { Modal } from '@ntv360/component-pantry';

/** Local Imports */
import { NtvTableCellDirective } from '@shared/components/table/directives/ntv-cell.directive';
import { TableComponent } from '@shared/components/table/table.component';
import {
    CHANNEL_DELETE_COPY,
    CHANNEL_REMOVE_COPY,
    ChannelDeleteCopy,
    SVG_ICONS,
} from '@shared/constants';
import { TableAction, TableColumn } from '@shared/interfaces';
import {
    buildChannelRemoveMessage,
    ChannelRemoveImpact,
    collectChannelRemoveBlocks,
} from '@shared/utils/channel-remove-impact.util';

import { AuthService, ChannelService, ChannelsListStateService } from '@core';
import { ConfirmationModalComponent } from '@shared/components/modals/confirmation-modal/confirmation-modal.component';
import { CHANNELS_LIST_ACTIONS, CHANNELS_LIST_COLUMNS } from './channels-list.constants';
import {
    ChannelsListCellClickEvent,
    ChannelsListRowData,
    GenreItem,
    GenreObject,
    GenrePopoverAnchor,
} from './channels-list.interfaces';
import {
    resolveGenreTagStyle,
    resolveUploaderName,
    toDisplayDate,
    toDurationDisplay,
    toGenreList,
} from './channels-list.utils';

@Component({
    selector: 'app-channels-list',
    imports: [ConfirmationModalComponent, TableComponent, NtvTableCellDirective],
    templateUrl: './channels-list.component.html',
    styleUrl: './channels-list.component.scss',
})
export class ChannelsListComponent implements OnDestroy {
    /** Element Ref */
    private readonly elementRef = inject(ElementRef);
    /** Injector for scheduling scroll restoration after render */
    private readonly injector = inject(Injector);
    /** List State */
    private readonly listState = inject(ChannelsListStateService);
    /** Role gating for the dealer-scoped column/action rules */
    private readonly authService = inject(AuthService);
    /** Looks up the blocks a channel plays in, for the Remove Channel confirmation */
    private readonly channelService = inject(ChannelService);
    /** Tears down the affected-blocks lookup with the component */
    private readonly destroyRef = inject(DestroyRef);

    /** Channels data input (table rows source) */
    public channels = input<GenreItem[]>([]);

    /** Loading state for initial table render */
    public isLoading = input<boolean>(false);

    /** Loading state for deletion */
    public isDeleting = input<boolean>(false);

    /** Pagination inputs */
    public hasMore = input<boolean>(false);
    /** Is Loading More */
    public isLoadingMore = input<boolean>(false);
    /** Total Items */
    public totalItems = input<number>(0);

    /** Internal state for delete modal visibility */
    public showDeleteModal: boolean = false;

    /** Sprite-based icon ids, for the thumbnail cell's placeholder glyph. */
    public readonly icons = SVG_ICONS;

    /** Relative path to the SVG sprite asset. */
    public readonly spritePath = 'assets/icons/icons-sprite.svg';

    /**
     * Channel ids whose thumbnail failed to load.
     *
     * @remarks
     * Set from the `<img>`'s own error event, which is the only signal that a URL is dead —
     * the row carries one either way. Kept per row rather than reset on re-render so a broken
     * thumbnail does not retry, and keyed by id so it survives a re-sort or a Show More.
     */
    public brokenThumbnails = signal<Record<string, boolean>>({});

    /** Max genres shown before the rest collapse into the "+N" chip, per the design's row */
    private static readonly MAX_VISIBLE_GENRES: number = 2;

    /** The overflow card's own box, mirrored from `.channels-list__genre-popover` */
    private static readonly POPOVER_MAX_WIDTH: number = 300;
    private static readonly POPOVER_MAX_HEIGHT: number = 280;
    /** Distance between the card and its trigger, and the closest it may sit to a viewport edge */
    private static readonly POPOVER_GAP: number = 6;
    private static readonly POPOVER_VIEWPORT_MARGIN: number = 8;

    /** Whether the genre overflow popover is open for a specific channel */
    public activePopoverChannelId = signal<string | null>(null);
    /** Viewport coordinates of the active genre popover */
    public genrePopoverAnchor = signal<GenrePopoverAnchor | null>(null);

    /** Tears down the listeners that dismiss the genre popover */
    private detachPopoverDismissal: (() => void) | null = null;

    /** Selected row data pending delete confirmation */
    public selectedItemToDelete: ChannelsListRowData | null = null;

    /** Simple true if the current role is restricted (Dealer / Dealer Admin) */
    public readonly isDealerScopedRole = this.authService.isDealerScoped;

    /** Delete confirmation wording; Dealer and Dealer Admin only remove the channel from their page */
    public readonly deleteCopy = computed<ChannelDeleteCopy>(() =>
        this.isDealerScopedRole() ? CHANNEL_REMOVE_COPY : CHANNEL_DELETE_COPY,
    );

    /** Name of the channel in the open delete confirmation */
    public deletingChannelName = signal<string>('');

    /** Blocks that play the channel a Dealer or Dealer Admin is about to remove */
    public removeImpact = signal<ChannelRemoveImpact | null>(null);

    /** Whether the signed-in role is Dealer, whose Playing Where reply holds only its own branch */
    private readonly isDealerRole = computed<boolean>(
        () => this.authService.effectiveRoleName()?.toLowerCase() === 'dealer',
    );

    /** Delete confirmation message; for Dealer and Dealer Admin it names the blocks the removal affects */
    public readonly deleteMessage = computed<string>(() => {
        const name = this.deletingChannelName() || 'this channel';
        if (this.isDealerScopedRole()) {
            return buildChannelRemoveMessage(name, this.removeImpact(), !this.isDealerRole());
        }
        return `Are you sure you want to delete <strong>${name}</strong>? This action cannot be undone.`;
    });

    /** Output events (list rows use GenreItem, not pantry ThumbnailItem) */
    public edit = output<GenreItem>();
    /** Delete */
    public delete = output<GenreItem>();
    /** Emitted when the thumbnail or name cell is clicked — opens the single-channel page */
    public rowClick = output<GenreItem>();
    /** Load More */
    public loadMore = output();

    /** Table columns; Dealer and Dealer Admin get delete (remove from their page) but no edit. */
    public readonly columns = computed<TableColumn[]>(() => {
        const actions: TableAction[] = this.isDealerScopedRole()
            ? [CHANNELS_LIST_ACTIONS.delete]
            : [CHANNELS_LIST_ACTIONS.edit, CHANNELS_LIST_ACTIONS.delete];
        return CHANNELS_LIST_COLUMNS.map((column) =>
            column.field === 'actions' ? { ...column, actions } : column,
        );
    });

    /** Saved scroll positions while a load-more request is updating the table */
    private readonly scrollPreservation = signal<{
        elementScrolls: ReadonlyArray<{ element: HTMLElement; scrollTop: number }>;
        windowScrollY: number;
    } | null>(null);

    /**
     * @public
     * Map channel item to table row data (computed so table updates when channels input changes)
     * @returns Record<string, unknown>[] - Array of table row data
     */
    public tableData = computed<ChannelsListRowData[]>(() => {
        return this.channels().map((channel) => {
            const genreList = toGenreList(channel.genreName);
            const genreObjs: GenreObject[] =
                channel.genreObjects && channel.genreObjects.length > 0
                    ? channel.genreObjects
                    : genreList.map((name: string) => {
                          const style = this.getGenreStyle(name);
                          return {
                              genreId: name,
                              genreName: name,
                              bgColor: style['backgroundColor'],
                              textColor: style['color'],
                          };
                      });

            return {
                id: channel.id,
                thumbnail: channel.src,
                name: channel.name,
                genre: channel.genreName,
                genreObjects: genreObjs,
                genreList: genreList,
                genreRowDisplay: {
                    visible: genreObjs.slice(0, ChannelsListComponent.MAX_VISIBLE_GENRES),
                    overflow: genreObjs.slice(ChannelsListComponent.MAX_VISIBLE_GENRES),
                },
                duration: toDurationDisplay(channel.duration),
                uploadDate: toDisplayDate(channel.metadata?.createdAt),
                uploader: resolveUploaderName(channel.createdByName, channel.createdBy),
                totalContents: channel.totalContents ?? 0,
                originalItem: channel,
            };
        });
    });

    /**
     * Table render state used to re-apply scroll position after load-more updates.
     *
     * @remarks
     * `tableReady` was `isTableReady()` while this component rendered its own skeleton
     * instead of the table. `app-table` is always mounted and shows its own skeleton rows
     * from `loading`, so readiness is simply "not loading".
     */
    private readonly loadMoreRenderState = computed(() => ({
        rowCount: this.tableData().length,
        loadingMore: this.isLoadingMore(),
        tableReady: !this.isLoading(),
    }));

    public constructor() {
        this.initScrollPreservationOnLoadingMore();
        this.initScrollPreservationOnUpdate();
        this.initGenrePopoverDismissal();
    }

    /**
     * @public
     * @description Returns inline styles for a genre tag from API colors, with hash-based fallback colors.
     * @param genre - Genre string (name)
     * @param genreObjects - Resolved genre objects with bgColor and textColor
     * @returns object with backgroundColor and color
     */
    public getGenreStyle(genre: string, genreObjects: GenreObject[] = []): Record<string, string> {
        return resolveGenreTagStyle(genre, genreObjects);
    }

    /**
     * @public
     * @description Routes a row action from the shared table's ellipsis menu.
     * @param event - The action name and its row.
     * @returns void
     */
    public onTableAction(event: { action: string; row: ChannelsListRowData }): void {
        switch (event.action) {
            case 'edit':
                if (!this.isDealerScopedRole()) this.onEdit(event.row);
                break;
            case 'delete':
                this.onDelete(event.row);
                break;
        }
    }

    /**
     * @public
     * @definition Actions
     */
    public onEdit(row: ChannelsListRowData): void {
        this.edit.emit(row.originalItem);
    }

    /**
     * @public
     * @definition On Delete
     */
    public onDelete(row: ChannelsListRowData): void {
        this.selectedItemToDelete = row;
        this.deletingChannelName.set(row.originalItem?.name ?? '');
        this.showDeleteModal = true;
        if (this.isDealerScopedRole() && row.originalItem?.id) {
            this.loadRemoveImpact(row.originalItem.id);
        }
    }

    /** Closes the delete confirmation without deleting. */
    public closeDeleteModal(): void {
        this.showDeleteModal = false;
        this.selectedItemToDelete = null;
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
                    if (this.selectedItemToDelete?.originalItem?.id !== channelId) return;
                    this.removeImpact.set({
                        state: 'ready',
                        blocks: collectChannelRemoveBlocks(dealers, !this.isDealerRole()),
                    });
                },
                error: () => {
                    if (this.selectedItemToDelete?.originalItem?.id !== channelId) return;
                    this.removeImpact.set({ state: 'error', blocks: [] });
                },
            });
    }

    /**
     * @public
     * @definition On Confirm Delete
     */
    public onConfirmDelete(): void {
        if (this.selectedItemToDelete) {
            this.delete.emit(this.selectedItemToDelete.originalItem);
            this.closeDeleteModal();
        }
    }

    /**
     * @public
     * @description Routes a redirect-flagged cell click (name column) to {@link rowClick}.
     * @param event - The clicked field, value, and row emitted by `app-table`.
     * @returns void
     */
    public onCellClick(event: ChannelsListCellClickEvent): void {
        this.rowClick.emit(event.row.originalItem);
    }

    /**
     * @public
     * @description Opens the channel from its thumbnail. A custom cell replaces the built-in
     * markup, so the click {@link onCellClick} used to receive via the column's `hasRedirect`
     * is wired here instead.
     * @param row - The clicked row.
     * @returns void
     */
    public onThumbnailClick(row: ChannelsListRowData): void {
        this.rowClick.emit(row.originalItem);
    }

    /**
     * @public
     * @description Whether a row's thumbnail cell should show the image rather than the
     * placeholder frame.
     * @param row - The channel row being rendered.
     * @returns True when the channel carries a thumbnail that has not failed to load.
     */
    public hasThumbnail(row: ChannelsListRowData): boolean {
        return !!row.thumbnail && !this.brokenThumbnails()[row.id];
    }

    /**
     * @public
     * @description Records that a row's thumbnail could not be loaded, swapping the cell to the
     * placeholder frame.
     * @param rowId - The channel id of the row whose image errored.
     * @returns void
     */
    public onThumbnailError(rowId: string): void {
        this.brokenThumbnails.update((broken) => ({ ...broken, [rowId]: true }));
    }

    /**
     * @public
     * @description Emits load-more while preserving the current scroll position so the
     * visible row does not jump back to the top when additional rows are appended.
     * @returns void
     */
    public onShowMoreRequested(): void {
        this.captureScrollPosition();
        this.loadMore.emit();
    }

    /**
     * @public
     * @description Captures the current scroll position before a parent-triggered load-more
     * (for example the external pagination footer in channel.component).
     * @returns void
     */
    public captureScrollPosition(): void {
        if (this.scrollPreservation()) return;

        this.scrollPreservation.set(this.readScrollState());
    }

    /**
     * @public
     * @definition Toggles the genre overflow popover for a specific channel row.
     * @description Toggles the genre overflow popover for a specific channel row.
     * @param channelId - ID of the channel to toggle the popover for
     * @returns void
     */
    public toggleGenrePopover(channelId: string, event: MouseEvent): void {
        event.stopPropagation();
        if (this.activePopoverChannelId() === channelId) {
            this.closeGenrePopover();
            return;
        }
        const trigger = event.currentTarget as HTMLElement | null;
        const anchor = this.resolveGenrePopoverAnchor(trigger);
        if (!anchor) return;

        this.genrePopoverAnchor.set(anchor);
        this.activePopoverChannelId.set(channelId);
    }

    /**
     * @public
     * @definition Closes the genre overflow popover.
     * @description Closes the genre overflow popover.
     * @returns void
     */
    public closeGenrePopover(): void {
        this.activePopoverChannelId.set(null);
        this.genrePopoverAnchor.set(null);
    }

    /**
     * @public
     * @definition Ng On Destroy
     */
    public ngOnDestroy(): void {
        this.activePopoverChannelId.set(null);
        this.detachPopoverDismissal?.();
    }

    /**
     * @private
     * @description Dismisses the genre popover on scroll or resize — it is pinned to viewport
     * coordinates taken when it opened, so it would otherwise hang where the trigger used to be.
     * @remarks The scrollport is pantry's `.table-wrapper`, not the window, and scroll events do
     * not bubble — hence the capture-phase listener on `document`.
     * @returns void
     */
    private initGenrePopoverDismissal(): void {
        afterNextRender(
            () => {
                // The card's own tag list scrolls, and that scroll is caught here too — so it
                // is exempt, or the list would dismiss itself on the first wheel tick.
                const dismissOnScroll = (event: Event): void => {
                    if (!this.activePopoverChannelId()) return;

                    const target = event.target;
                    const popover = this.elementRef.nativeElement.querySelector(
                        '.channels-list__genre-popover',
                    );
                    if (target instanceof Node && popover?.contains(target)) return;

                    this.closeGenrePopover();
                };

                const dismissOnResize = (): void => {
                    if (this.activePopoverChannelId()) this.closeGenrePopover();
                };

                document.addEventListener('scroll', dismissOnScroll, true);
                window.addEventListener('resize', dismissOnResize);

                this.detachPopoverDismissal = (): void => {
                    document.removeEventListener('scroll', dismissOnScroll, true);
                    window.removeEventListener('resize', dismissOnResize);
                };
            },
            { injector: this.injector },
        );
    }

    /**
     * @public
     * @definition Handles global clicks to close the popover if clicking outside.
     * @description Handles global clicks to close the popover if clicking outside.
     * @param event - Mouse event
     */
    @HostListener('document:click', ['$event'])
    public onDocumentClick(event: MouseEvent): void {
        if (!this.activePopoverChannelId()) return;

        const target = event.target as HTMLElement;
        const popover = this.elementRef.nativeElement.querySelector(
            '.channels-list__genre-popover',
        );
        const trigger = this.elementRef.nativeElement.querySelector(
            '.channels-list__genre-overflow-trigger[aria-expanded="true"]',
        );

        if (popover?.contains(target) || trigger?.contains(target)) return;

        this.closeGenrePopover();
    }

    /**
     * @private
     * @description Measures the trigger and returns the viewport coordinates the overflow card
     * should be pinned to, flipping it above the trigger when there is no room below and
     * keeping it clear of the right edge.
     * @param trigger - The overflow trigger element
     * @returns The card's anchor, or null when there is nothing to measure (SSR)
     */
    private resolveGenrePopoverAnchor(trigger: HTMLElement | null): GenrePopoverAnchor | null {
        if (!trigger || typeof window === 'undefined') return null;

        const rect = trigger.getBoundingClientRect();
        const viewportHeight = window.innerHeight || document.documentElement.clientHeight;
        const viewportWidth = window.innerWidth || document.documentElement.clientWidth;
        const gap = ChannelsListComponent.POPOVER_GAP;
        const margin = ChannelsListComponent.POPOVER_VIEWPORT_MARGIN;

        const spaceBelow = viewportHeight - rect.bottom;
        const opensUpward =
            spaceBelow < ChannelsListComponent.POPOVER_MAX_HEIGHT + gap && rect.top > spaceBelow;

        const rightmostLeft = viewportWidth - ChannelsListComponent.POPOVER_MAX_WIDTH - margin;

        return {
            left: Math.max(margin, Math.min(rect.left, rightmostLeft)),
            top: opensUpward ? null : rect.bottom + gap,
            bottom: opensUpward ? viewportHeight - rect.top + gap : null,
            placement: opensUpward ? 'top' : 'bottom',
        };
    }

    /**
     * @private
     * @description Re-applies the saved scroll position after the table re-renders.
     * @param scrollTop - Scroll offset to restore
     * @returns void
     */
    private applyScrollPreservation(state: {
        elementScrolls: ReadonlyArray<{ element: HTMLElement; scrollTop: number }>;
        windowScrollY: number;
    }): void {
        for (const { element, scrollTop } of state.elementScrolls) {
            element.scrollTop = scrollTop;
        }

        if (typeof window !== 'undefined' && state.windowScrollY > 0) {
            window.scrollTo({ top: state.windowScrollY, left: 0, behavior: 'instant' });
        }
    }

    /**
     * @private
     * @description Reads scroll offsets from every scrollable ancestor and descendant.
     * @returns Captured scroll state for later restoration
     */
    private readScrollState(): {
        elementScrolls: ReadonlyArray<{ element: HTMLElement; scrollTop: number }>;
        windowScrollY: number;
    } {
        return {
            elementScrolls: this.collectScrollableElements().map((element) => ({
                element,
                scrollTop: element.scrollTop,
            })),
            windowScrollY: typeof window !== 'undefined' ? window.scrollY : 0,
        };
    }

    /**
     * @private
     * @description Saves the current scroll position when a load-more request starts
     * (detected via the isLoadingMore input going true). This handles the case where
     * the "Show More" button lives outside this component and bypasses onShowMoreRequested.
     * @returns void
     */
    private initScrollPreservationOnLoadingMore(): void {
        effect(() => {
            const loading = this.isLoadingMore();
            if (loading && !this.scrollPreservation()) {
                untracked(() => {
                    this.scrollPreservation.set(this.readScrollState());
                });
            }
        });
    }

    /**
     * @private
     * @description Restores scroll position whenever load-more updates finish rendering.
     * @returns void
     */
    private initScrollPreservationOnUpdate(): void {
        effect(() => {
            const preservation = this.scrollPreservation();
            const renderState = this.loadMoreRenderState();
            if (!preservation) return;

            untracked(() => {
                afterNextRender(
                    () => {
                        requestAnimationFrame(() => {
                            this.applyScrollPreservation(preservation);

                            if (!renderState.loadingMore) this.scrollPreservation.set(null);
                        });
                    },
                    { injector: this.injector },
                );
            });
        });
    }

    /**
     * @private
     * @description Collects scrollable ancestors (e.g. channel-content-wrapper) and descendants (e.g. table body).
     * @returns Unique scrollable elements related to this list
     */
    private collectScrollableElements(): HTMLElement[] {
        const seen = new Set<HTMLElement>();
        const scrollables: HTMLElement[] = [];
        const host = this.elementRef.nativeElement as HTMLElement;

        const track = (element: HTMLElement | null): void => {
            if (!element || seen.has(element)) return;

            if (this.isVerticallyScrollable(element)) {
                seen.add(element);
                scrollables.push(element);
            }
        };

        let current: HTMLElement | null = host;
        while (current) {
            track(current);
            current = current.parentElement;
        }

        for (const element of host.querySelectorAll('*') as NodeListOf<HTMLElement>) {
            track(element);
        }

        return scrollables;
    }

    /**
     * @private
     * @description Checks whether an element can scroll vertically.
     * @param element - DOM element to inspect
     * @returns True when the element has vertical overflow and scrollable content
     */
    private isVerticallyScrollable(element: HTMLElement): boolean {
        const style = window.getComputedStyle(element);
        const overflowY = style.overflowY;
        return (
            (overflowY === 'auto' || overflowY === 'scroll') &&
            element.scrollHeight > element.clientHeight
        );
    }

    /**
     * @public
     * @definition Formats a date value for display.
     * @description Formats a date value for display.
     * @param dateString - ISO date string
     * @returns string
     */
    public formatDate(dateString: string | undefined): string {
        return toDisplayDate(dateString);
    }
}
