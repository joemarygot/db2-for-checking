/** Angular Imports */
import { Component, computed, DestroyRef, inject, signal, viewChild } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { catchError, EMPTY } from 'rxjs';

/** Core Imports */
import { ApiBlock, ApiPagination, AuthService, BlocksService, ExportService } from '@core';

/** Shared Imports */
import {
    Actions,
    BaseQueryParams,
    ConfirmationModalComponent,
    NtvTableCellDirective,
    SortOrder,
    TableCellClickPayload,
    TableComponent,
    TableFilter,
    TableToolbarButton,
    TableToolbarComponent,
} from '@shared';
import { searchHandler, withLoading } from '@shared/utils';

/** Local Imports */
import {
    BLOCK_SEARCH_FIELDS,
    BLOCK_SORT_FIELDS,
    BLOCK_TABLE_COLUMNS,
    PLAYLIST_TABLE_FIXED_HEIGHT,
    TOOLBAR_BUTTONS,
} from '../../constants';
import { UiBlockPlaylistLink, UiBlockTable } from '../../interfaces';

/**
 * "Blocks" tab of the Playlists module (see `playlists.component.ts` for the tab-switching
 * shell). Mirrors `PlaylistTabComponent`'s table/toolbar/delete-modal structure and its
 * load / reload / show-more / search flow, against `GET /api/blocks`.
 */
@Component({
    selector: 'app-blocks-tab',
    imports: [
        TableToolbarComponent,
        TableComponent,
        NtvTableCellDirective,
        ConfirmationModalComponent,
    ],
    templateUrl: './blocks-tab.component.html',
    styleUrl: './blocks-tab.component.scss',
})
export class BlocksTabComponent {
    /** Resolves the signed-in user's role for role-gated toolbar actions */
    private authService: AuthService = inject(AuthService);

    /** Manages block data operations */
    private blocksService = inject(BlocksService);

    /** Clean up subscriptions and resources when the component is destroyed. */
    private destroyRef = inject(DestroyRef);

    /** Saves the XLSX workbook the export endpoint returns */
    private exportService = inject(ExportService);

    /** The Block Data table, read for the columns it currently shows */
    private blockTable = viewChild(TableComponent);

    /** Mapped block data for the table */
    protected blockData = signal<UiBlockTable[]>([]);

    /** Block table columns */
    protected tableColumns = BLOCK_TABLE_COLUMNS;

    /** Starts true so the table skeleton shows immediately on first visit. */
    protected isLoadingBlocks = signal<boolean>(true);

    /** True while a sort or search reload is in flight; rendered as a table overlay. */
    protected isFiltering = signal<boolean>(false);

    /** Loading indicator for "Show More" fetches; rendered as a table overlay. */
    protected isPaginating = signal<boolean>(false);

    /** True while the XLSX export request is in flight; blocks repeat clicks. */
    protected isExporting = signal<boolean>(false);

    /** Hides Export from Dealer users, and until the role resolves so it never flashes. */
    private isExportHidden = computed<boolean>(() => {
        const role = this.authService.effectiveRoleName()?.toLowerCase();
        return !role || role === 'dealer';
    });

    /** Toolbar buttons; Export is hidden from Dealer users and reads "Exporting..." mid-download. */
    protected toolbarButtons = computed<TableToolbarButton[]>(() =>
        TOOLBAR_BUTTONS.filter(
            (button) => button.buttonName !== 'Export' || !this.isExportHidden(),
        ).map((button) =>
            button.buttonName === 'Export' && this.isExporting()
                ? { ...button, buttonName: 'Exporting...', variant: 'secondary', disabled: true }
                : button,
        ),
    );

    /** True while a "Delete" confirmation's request is in flight. */
    protected isDeletingBlock = signal<boolean>(false);

    /** Visibility of the Delete confirmation modal. */
    protected showDeleteConfirmationModal = signal<boolean>(false);

    /** Visibility of the shared success/error result modal. */
    protected showResultModal = signal<boolean>(false);

    /** Block row pending deletion, shown in the Delete confirmation modal. */
    protected selectedBlockToDelete = signal<UiBlockTable | null>(null);

    /** Holds the search box's value; searched with a debounce through `searchHandler`. */
    protected searchKey = signal<string>('');

    /**
     * Guards against `searchHandler`'s synthetic first emission: `toObservable` replays the
     * `searchKey` signal's current value on subscribe, which would otherwise duplicate
     * `loadInitialBlocks()`'s request on first render. See `PlaylistTabComponent`.
     */
    private hasHandledInitialSearchEmission = false;

    /** Confirmation modal configuration for success or error messages */
    protected modalConfig = signal<{
        type: 'success' | 'error';
        title: string;
        message: string;
    }>({
        type: 'success',
        title: '',
        message: '',
    });

    /** Holds the curent page value for pagination */
    protected currentPage = signal<number>(1);

    /** Pagination info for the blocks table, sourced from `BlocksService.getBlocks`'s response. */
    protected pagination = signal<ApiPagination>({
        hasNextPage: true,
        hasPreviousPage: false,
        limit: 15,
        page: 1,
        totalCount: 0,
        totalPages: 0,
    });

    /**
     * Table height: sized to its rows while fewer than a page are shown, then fixed at
     * {@link PLAYLIST_TABLE_FIXED_HEIGHT} so a full list (or "Show More") scrolls inside it.
     */
    protected tableHeight = computed<string>(() =>
        this.blockData().length < this.pagination().limit ? 'auto' : PLAYLIST_TABLE_FIXED_HEIGHT,
    );

    /** Holds the current table state including sorting and pagination */
    protected tableState = signal<TableFilter>({
        filters: {},
        page: 1,
        pageSize: this.pagination().limit,
        sortField: 'createdAt',
        sortOrder: SortOrder.DESC,
    });

    constructor() {
        this.loadInitialBlocks();

        searchHandler(
            this.searchKey,
            () =>
                this.blocksService.getBlocks(this.constructQueryParams(this.tableState())).pipe(
                    withLoading(this.isFiltering),
                    catchError(() => EMPTY),
                    takeUntilDestroyed(this.destroyRef),
                ),
            this.destroyRef,
            {
                next: (res) => {
                    this.hasHandledInitialSearchEmission = true;
                    this.currentPage.set(1);
                    this.pagination.set(res.meta.pagination);
                    this.mapDataToUi(res.data);
                },
                onEmpty: () => {
                    if (!this.hasHandledInitialSearchEmission) {
                        this.hasHandledInitialSearchEmission = true;
                        return;
                    }
                    this.reloadBlocks();
                },
            },
        );
    }

    /**
     * Orchestrates row-level operations based on the provided action type.
     * @param payload - Data containing the action identifier and the target row object.
     */
    protected onTableAction(payload: { action: string; row: UiBlockTable }): void {
        switch (payload.action.toLowerCase()) {
            case Actions.DELETE:
                this.selectedBlockToDelete.set(payload.row);
                this.showDeleteConfirmationModal.set(true);
                break;
            default:
                break;
        }
    }

    /**
     * @protected
     * @description Opens the clicked row's dealer on the Single Dealer Page in a new tab.
     * @param event - The clicked cell's field, value and row
     */
    protected onCellClick(event: TableCellClickPayload<string, UiBlockTable>): void {
        if (event.field !== 'assignedTo' || !event.row.dealerId) return;
        window.open(`/dealers/${event.row.dealerId}`, '_blank');
    }

    /**
     * @protected
     * @description Opens the clicked playlist on the Single Playlist Page in a new tab.
     * @param playlist - The playlist name that was clicked in the Playlist cell
     */
    protected onPlaylistClick(playlist: UiBlockPlaylistLink): void {
        window.open(`/playlists/${playlist.id}`, '_blank');
    }

    /**
     * Reloads the table rows when sort or filters actually change.
     * @param event - The table state change payload.
     */
    protected onTableStateChange(event: TableFilter): void {
        const current = this.tableState();
        const next: TableFilter = {
            ...event,
            page: 1,
            pageSize: current.pageSize,
            sortField: event.sortField ?? current.sortField,
            sortOrder: event.sortField ? event.sortOrder : current.sortOrder,
        };
        const unchanged = this.isSameTableState(current, next);
        this.tableState.set(next);

        if (unchanged) return;

        this.reloadBlocks();
    }

    /** Loads the next page of blocks and appends it to the table ("Show More"). */
    protected onShowMoreRequested(): void {
        this.loadMoreBlocks();
    }

    /** Handles the confirmation of the block deletion. */
    protected onConfirmDelete(): void {
        const block = this.selectedBlockToDelete();
        if (block) this.deleteBlockById(block.id);
    }

    /** Handles the cancellation of the block deletion. */
    protected onCancelDelete(): void {
        this.showDeleteConfirmationModal.set(false);
        this.selectedBlockToDelete.set(null);
    }

    /** Handles closing the result modal. */
    protected onResultModalClose(): void {
        this.showResultModal.set(false);
    }

    /**
     * Compares two table states to avoid redundant API calls when the table re-emits its
     * initial state on mount.
     *
     * @param current - The previously stored table state.
     * @param next - The newly emitted table state.
     * @returns True when `next` is equivalent to `current` and no reload is needed.
     */
    private isSameTableState(current: TableFilter, next: TableFilter): boolean {
        return (
            current.page === next.page &&
            current.pageSize === next.pageSize &&
            current.sortField === next.sortField &&
            current.sortOrder === next.sortOrder &&
            JSON.stringify(current.filters) === JSON.stringify(next.filters)
        );
    }

    /**
     * Builds the `GET /api/blocks` query from the table state and the search box.
     *
     * @param state - The current table state.
     * @param page - Page to request; defaults to `state.page`.
     * @returns The query parameters for {@link BlocksService.getBlocks}.
     */
    private constructQueryParams(state: TableFilter, page: number = state.page): BaseQueryParams {
        const search = this.searchKey().trim();

        return {
            page,
            limit: state.pageSize,
            sortBy: BLOCK_SORT_FIELDS[state.sortField] ?? 'createdAt',
            sortOrder: state.sortOrder,
            ...(search && { search, searchFields: BLOCK_SEARCH_FIELDS.join(',') }),
        };
    }

    /**
     * Formats a duration in seconds as `m:ss`, or `h:mm:ss` from an hour up.
     *
     * @param totalSeconds - Duration in seconds, as `totalDuration` returns it.
     * @returns The formatted duration, or `'—'` when missing.
     */
    private formatDuration(totalSeconds: number | null | undefined): string {
        if (totalSeconds === null || totalSeconds === undefined || Number.isNaN(totalSeconds))
            return '—';

        const seconds = Math.max(0, Math.round(totalSeconds));
        const hrs = Math.floor(seconds / 3600);
        const mins = Math.floor((seconds % 3600) / 60);
        const secs = String(seconds % 60).padStart(2, '0');

        return hrs > 0 ? `${hrs}:${String(mins).padStart(2, '0')}:${secs}` : `${mins}:${secs}`;
    }

    /**
     * Maps the raw API block response into the UI table row format.
     *
     * @param data - The array of raw block objects.
     * @param append - When true, appends the rows to the table instead of replacing it.
     */
    private mapDataToUi(data: ApiBlock[], append = false): void {
        const mapped = data.map((block) => {
            const playlists = (block.playlists ?? [])
                .filter((playlist) => Boolean(playlist.playlistName))
                .map((playlist) => ({ id: playlist.playlistId, name: playlist.playlistName }));

            return {
                id: block.blockId,
                blockName: block.blockName,
                playlistName:
                    playlists.length > 0
                        ? playlists.map((playlist) => playlist.name).join(', ')
                        : '—',
                playlists,
                assignedTo: block.dealer ? `${block.dealer?.clientInformation?.businessName}` : '—',
                dealerId: block.dealer ? (block.dealer.userId ?? block.dealerId) : null,
                totalContent: block.totalContent ?? 0,
                totalDuration: this.formatDuration(block.totalDuration),
            };
        });

        if (append) this.blockData.update((prev) => [...prev, ...mapped]);
        else this.blockData.set(mapped);
    }

    /** ================================ API Calls ===================================== */

    /**
     * Loads the first page of blocks on initial render. The only place the full-skeleton
     * {@link isLoadingBlocks} is set; later reloads use the overlay signals instead.
     */
    private loadInitialBlocks(): void {
        this.blocksService
            .getBlocks(this.constructQueryParams(this.tableState()))
            .pipe(
                withLoading(this.isLoadingBlocks),
                catchError(() => EMPTY),
                takeUntilDestroyed(this.destroyRef),
            )
            .subscribe({
                next: (res) => {
                    this.pagination.set(res.meta.pagination);
                    this.mapDataToUi(res.data);
                },
            });
    }

    /** Reloads the table rows in place for a sort or search change. */
    private reloadBlocks(): void {
        this.currentPage.set(1);

        this.blocksService
            .getBlocks(this.constructQueryParams(this.tableState()))
            .pipe(
                withLoading(this.isFiltering),
                catchError(() => EMPTY),
                takeUntilDestroyed(this.destroyRef),
            )
            .subscribe({
                next: (res) => {
                    this.pagination.set(res.meta.pagination);
                    this.mapDataToUi(res.data);
                },
            });
    }

    /** Loads the next page of blocks for "Show More" and appends it to the table. */
    private loadMoreBlocks(): void {
        if (this.isPaginating() || this.isFiltering() || this.isLoadingBlocks()) return;

        // Stop once all rows are loaded.
        if (this.blockData().length >= this.pagination().totalCount) return;

        const nextPage = this.currentPage() + 1;

        this.blocksService
            .getBlocks(this.constructQueryParams(this.tableState(), nextPage))
            .pipe(
                withLoading(this.isPaginating),
                catchError(() => EMPTY),
                takeUntilDestroyed(this.destroyRef),
            )
            .subscribe({
                next: (res) => {
                    this.currentPage.set(nextPage);
                    this.pagination.set(res.meta.pagination);
                    this.mapDataToUi(res.data, true);
                },
            });
    }

    /** Deletes a block by its id, then reloads the table so paging stays consistent. */
    private deleteBlockById(blockId: string): void {
        this.blocksService
            .deleteBlockById(blockId)
            .pipe(
                withLoading(this.isDeletingBlock),
                catchError(() => {
                    this.modalConfig.set({
                        type: 'error',
                        title: 'Delete Failed',
                        message: 'An error occurred while deleting the block. Please try again.',
                    });
                    this.showDeleteConfirmationModal.set(false);
                    this.showResultModal.set(true);
                    return EMPTY;
                }),
                takeUntilDestroyed(this.destroyRef),
            )
            .subscribe({
                next: () => {
                    this.modalConfig.set({
                        type: 'success',
                        title: 'Block Deleted',
                        message: 'The block has been successfully deleted.',
                    });
                    this.showDeleteConfirmationModal.set(false);
                    this.selectedBlockToDelete.set(null);
                    this.showResultModal.set(true);
                    this.reloadBlocks();
                },
            });
    }

    /**
     * @protected
     * @description Exports every matching row, not only the loaded pages, in visible column order.
     */
    protected onExport(): void {
        if (this.isExporting()) return;

        const state = this.tableState();
        const dataColumns = (this.blockTable()?.exportColumns() ?? this.tableColumns)
            .map((col) => col.field)
            .filter((field) => field !== 'actions');

        this.blocksService
            .exportBlocks({
                ...this.constructQueryParams(state, 1),
                limit: Math.max(this.pagination().totalCount, state.pageSize),
                columns: ['rowNumber', ...dataColumns].join(','),
            })
            .pipe(
                withLoading(this.isExporting),
                catchError(() => {
                    this.modalConfig.set({
                        type: 'error',
                        title: 'Export Failed',
                        message: 'An error occurred while exporting the blocks. Please try again.',
                    });
                    this.showResultModal.set(true);
                    return EMPTY;
                }),
                takeUntilDestroyed(this.destroyRef),
            )
            .subscribe({
                next: (res) => this.exportService.saveAttachment(res, 'Block Data.xlsx'),
            });
    }
}
