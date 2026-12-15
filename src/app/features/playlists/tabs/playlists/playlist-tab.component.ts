/** Angular Imports */
import {
    ChangeDetectionStrategy,
    Component,
    computed,
    DestroyRef,
    effect,
    inject,
    OnInit,
    output,
    signal,
    untracked,
    viewChild,
} from '@angular/core';
import { rxResource, takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router } from '@angular/router';
import { catchError, EMPTY, map, of, switchMap } from 'rxjs';

/** Core Imports */
import {
    ApiPagination,
    ApiPlaylist,
    AuthService,
    ExportService,
    PlaylistPushUpdatesPayload,
    PlaylistScreensPushResult,
    PlaylistScreensService,
    PlaylistsService,
    SocketService,
} from '@core';
import { EditPlaylistInfoDto, PlaylistDto } from '@core/dto';

/** Shared Imports */
import {
    Actions,
    BaseQueryParams,
    ConfirmationModalComponent,
    SavingModalComponent,
    SortOrder,
    TableCellClickPayload,
    TableComponent,
    TableFilter,
    TableToolbarButton,
    TableToolbarComponent,
} from '@shared';
import {
    FilterDropdownComponent,
    FilterOption,
} from '@shared/components/filter-dropdown/filter-dropdown.component';
import {
    Logger,
    resolveNextCopyLabelName,
    searchHandler,
    stripCopyLabel,
    withLoading,
    withMinimumDuration,
} from '@shared/utils';

/** Local Imports */
import {
    CreatePlaylistModalComponent,
    PlaylistEditInfoModalComponent,
    PlaylistEditInfoValue,
} from '../../components/ui';
import {
    PLAYLIST_ASSIGNMENT_FILTER_OPTIONS,
    PLAYLIST_CLONE_MODAL_MIN_MS,
    PLAYLIST_EXPORT_FIELDS,
    PLAYLIST_SEARCH_FIELDS,
    PLAYLIST_TABLE_FIXED_HEIGHT,
    TECH_MAGIC_PLAYLIST_COLUMNS,
    TOOLBAR_BUTTONS,
} from '../../constants';
import { CreatePlaylistFormValue, UiPlaylistTable } from '../../interfaces';
import { toLicenseLabel, toPushResultModal } from '../../utils/push-updates.util';

/**
 * "Playlists" tab of the Playlists module (extracted from what was previously
 * `PlaylistsComponent`, which is now the tab-switching shell — see
 * `playlists/playlists.component.ts`, which still owns the stats cards). Owns everything else
 * specific to the Playlists tab: the search/create toolbar, the playlist table, and all of its
 * row-action modals (Delete, Clone, Push Updates, Edit Info).
 */
@Component({
    selector: 'app-playlist-tab',
    imports: [
        TableToolbarComponent,
        TableComponent,
        ConfirmationModalComponent,
        FilterDropdownComponent,
        PlaylistEditInfoModalComponent,
        CreatePlaylistModalComponent,
        SavingModalComponent,
    ],
    templateUrl: './playlist-tab.component.html',
    changeDetection: ChangeDetectionStrategy.Eager,
    styleUrl: './playlist-tab.component.scss',
})
export class PlaylistTabComponent implements OnInit {
    /** Handles navigation and routing logic. */
    private router = inject(Router);

    /** Access to the current route's query params (used for the `search` param). */
    private route = inject(ActivatedRoute);

    /** Manages WebSocket connection and message handling. */
    private socketService = inject(SocketService);

    /** Manages playlist data operations and API interactions. */
    private playlistsService = inject(PlaylistsService);

    /** Provides the current authenticated user, used to stamp cloned playlists. */
    private authService = inject(AuthService);

    /** Clean up subscriptions and resources when the component is destroyed. */
    private destroyRef = inject(DestroyRef);

    /** Saves the XLSX workbook the export endpoint returns */
    private exportService = inject(ExportService);

    /** Pushes the latest content to a playlist's licenses and waits for the dispatch outcome */
    private playlistScreensService = inject(PlaylistScreensService);

    /** The Playlist Data table, read for the columns it currently shows */
    private playlistTable = viewChild(TableComponent);

    /** Mapped playlist data for the table */
    protected playlistData = signal<UiPlaylistTable[]>([]);

    /** True while the XLSX export request is in flight; blocks repeat clicks. */
    protected isExporting = signal<boolean>(false);

    /** Toolbar buttons; Export reads "Exporting..." and is disabled while a download runs. */
    protected toolbarButtons = computed<TableToolbarButton[]>(() =>
        TOOLBAR_BUTTONS.map((button) =>
            button.buttonName === 'Export' && this.isExporting()
                ? { ...button, buttonName: 'Exporting...', variant: 'secondary', disabled: true }
                : button,
        ),
    );

    /** Playlist table columns */
    protected tableColumns = TECH_MAGIC_PLAYLIST_COLUMNS;

    /** Reference to the playlists API fields for initial sorting */
    private API_FIELD_CREATED_AT: string = 'createdAt';

    /** Reference to the playlists API fields for initial sorting */
    private API_FIELD_BUSINESS_NAME: string = 'clientInformation.businessName';

    /** "Assigned" / "Unassigned" options for the toolbar's "Filter by" dropdown. */
    protected assignmentFilterOptions: FilterOption[] = PLAYLIST_ASSIGNMENT_FILTER_OPTIONS;

    /**
     * Selected assignment-status filter value ('assigned' | 'unassigned' | '' for cleared).
     *
     * @remarks
     * UI only for now (see {@link PLAYLIST_ASSIGNMENT_FILTER_OPTIONS}): this narrows only the
     * rows already loaded into {@link playlistData}, not a server query, so it does not see
     * rows beyond the current page until "Show More" loads them in.
     */
    protected assignmentFilter = signal<string>('');

    /**
     * {@link playlistData}, narrowed by {@link assignmentFilter}. "Assigned" keeps rows with at
     * least one entry in `assignedLicenses`; "Unassigned" keeps rows with none.
     */
    protected filteredPlaylistData = computed<UiPlaylistTable[]>(() => {
        const rows = this.playlistData();
        const filter = this.assignmentFilter();

        if (filter === 'assigned')
            return rows.filter((row) => (row.assignedLicenses?.length ?? 0) > 0);
        if (filter === 'unassigned')
            return rows.filter((row) => (row.assignedLicenses?.length ?? 0) === 0);
        return rows;
    });

    /**
     * True while a search, sort, filter, or other non-pagination table-state change is
     * re-fetching rows for an already-rendered table. Feeds `app-table`'s `loadingOverlay`
     * input so these reloads refresh the rows in place (lightweight overlay) instead of
     * swapping in the full skeleton.
     */
    protected isFiltering = signal<boolean>(false);

    /** True while a "Delete" confirmation's API request is in flight. */
    protected isDeletingPlaylist = signal<boolean>(false);

    /** Visibility of the Delete confirmation modal. */
    protected showDeleteConfirmationModal = signal<boolean>(false);

    /** Visibility of the shared success/error result modal. */
    protected showResultModal = signal<boolean>(false);

    /** Starts true so the table skeleton shows immediately on first visit. */
    protected isLoadingPlaylists = signal<boolean>(true);

    /** Playlist row pending deletion, shown in the Delete confirmation modal. */
    protected selectedPlaylistToDelete = signal<UiPlaylistTable | null>(null);

    /**
     * Guards against `searchHandler`'s synthetic first emission (see the constructor):
     * `toObservable` replays the `searchKey` signal's current value on subscribe, which would
     * otherwise duplicate `loadPlaylists()`'s request on first render. Set true the
     * first time either the `next` or `onEmpty` branch runs; every emission after that is a
     * real user-driven search change.
     */
    private hasHandledInitialSearchEmission = false;

    /** True while a "Clone" action is fetching/creating the duplicate playlist. */
    protected isCloningPlaylist = signal<boolean>(false);

    /** Visibility of the Push Updates confirmation modal. */
    protected showPushUpdatesModal = signal<boolean>(false);

    /** Playlist row pending a Push Updates broadcast. */
    protected selectedPlaylistToPushUpdates = signal<UiPlaylistTable | null>(null);

    /** The pending row's id, whose real license count {@link pushLicenseCountResource} fetches; undefined while the modal is closed. */
    private pushLicenseCountRequest = computed<string | undefined>(
        () => this.selectedPlaylistToPushUpdates()?.id,
    );

    /** Retrieves the number of licenses this playlist is assigned to. Used to display in the confirmation mdoal */
    private pushLicenseCountResource = rxResource<number, string | undefined>({
        params: () => this.pushLicenseCountRequest(),
        stream: ({ params }) =>
            params ? this.playlistScreensService.getTotalLicenseCount(params) : of(0),
    });

    /** The real license count once loaded; null while still fetching so the message can say so instead of showing a stale or wrong number. */
    protected pushLicenseCount = computed<number | null>(() =>
        this.pushLicenseCountResource.hasValue() ? this.pushLicenseCountResource.value() : null,
    );

    /** Push request sent to the push resource; undefined keeps it idle. */
    private pushPayload = signal<PlaylistPushUpdatesPayload | undefined>(undefined);

    /**
     * Push of the latest content to the targeted licenses. The REST response alone only confirms
     * dispatch, so the service also waits for each device's real outcome before resolving.
     */
    private pushResource = rxResource<
        PlaylistScreensPushResult,
        PlaylistPushUpdatesPayload | undefined
    >({
        params: () => this.pushPayload(),
        stream: ({ params }) => this.playlistScreensService.pushUpdates(params),
    });

    /** True while a Push Updates request is in flight. */
    protected isPushingUpdates = computed<boolean>(() => this.pushResource.isLoading());

    /** Visibility of the Playlist Edit Info modal (NTV-438). */
    protected showEditPlaylistModal = signal<boolean>(false);

    /** Playlist row currently open in the Playlist Edit Info modal. */
    protected selectedPlaylistToEdit = signal<UiPlaylistTable | null>(null);

    /** True while the Playlist Edit Info modal's save request is in flight. */
    protected isSavingPlaylistInfo = signal<boolean>(false);

    /** Visibility of the Create Playlist modal. Opened by the shell via {@link openCreatePlaylistModal}. */
    protected showCreatePlaylistModal = signal<boolean>(false);

    /** True while a Create Playlist request is in flight. */
    protected isCreatingPlaylist = signal<boolean>(false);

    /**
     * Caption shown inside the Push Updates confirmation modal, stating how many licenses are
     * associated with the playlist before the user confirms the broadcast (NTV-460 UAC 3.2.2.3.3).
     */
    protected pushUpdatesMessage = computed<string>(() => {
        const count = this.pushLicenseCount();
        if (count === null) return 'Checking how many licenses this playlist reaches…';
        return `You are about to push playlist updates to ${toLicenseLabel(count)}. Are you sure you want to continue?`;
    });

    /** Loading indicator for "Show More" fetches; rendered as a table overlay. */
    protected isPaginating = signal<boolean>(false);

    /** Confirmation modal configuration for success or error messages */
    protected modalConfig = signal<{
        type: 'success' | 'error' | 'warning';
        title: string;
        message: string;
    }>({
        type: 'success',
        title: '',
        message: '',
    });

    /**
     * When true, closing the result modal should refetch the playlists table.
     * Used by flows that mutate the list (e.g. delete); kept false for flows that
     * don't (e.g. Push Updates) so the modal close doesn't trigger an API call.
     */
    private resultModalShouldRefetch = signal<boolean>(false);

    /** When true, closing the result modal should notify the shell to refresh the stats cards. */
    private resultModalShouldEmitCreated = signal<boolean>(false);

    /** Emitted after a playlist is created and the success modal is closed, so the shell can refresh its stats cards. */
    public playlistCreated = output<void>();

    /** Emitted when data mutation happens ig.eg delete or cloning so the kpi stats would be updated */
    public reloadStats = output<void>();

    /**
     * The `search` query param's value at load time, captured once so `app-table-toolbar` (and,
     * through it, the searchbar) can be seeded with it — `searchKey` below changes on every
     * keystroke, so binding the toolbar's initial value to it directly would fight the user's
     * typing.
     */
    protected readonly initialSearchValue = this.route.snapshot.queryParamMap.get('search') ?? '';

    /** Holds the debounced search key value for searching playlists by playlist or dealer name */
    protected searchKey = signal<string>(this.initialSearchValue);

    /** Holds the current page for pagination */
    protected currentPage = signal<number>(1);

    /**
     * Pagination configuration for the playlists table.
     * Controls the current page and page size limit.
     */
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
        this.filteredPlaylistData().length < this.pagination().limit
            ? 'auto'
            : PLAYLIST_TABLE_FIXED_HEIGHT,
    );

    /** Holds the current table state including filters, sorting and pagination */
    protected tableState = signal<TableFilter>({
        filters: {},
        page: 1,
        pageSize: 15,
        sortField: 'createdAt',
        sortOrder: SortOrder.DESC,
    });

    constructor() {
        // Skipped when a `search` term was restored from the URL: the searchHandler pipeline
        // below replays the signal's current value on subscribe, so it already loads the
        // matching (filtered) results — calling this too would just race it with a duplicate,
        // unfiltered request.
        if (!this.initialSearchValue) this.loadPlaylists();

        /**
         * Search playlists by playlist name or dealer name (see `PLAYLIST_SEARCH_FIELDS`)
         */
        searchHandler(
            this.searchKey,
            () => {
                // When searchKey has value it means the user is searching so show filtering skeleton
                // Otherwise show the loading skeleton
                // But when searchkey has value on page load, like hardcoded/typed in the url address directly
                // This should NOT show the filtering but loading skeleton instead so it can be turned off since it starts with true
                const loadingSignal = this.hasHandledInitialSearchEmission
                    ? this.isFiltering
                    : this.isLoadingPlaylists;

                return this.playlistsService
                    .getPlaylists(this.constructQueryParams(this.tableState(), 1))
                    .pipe(
                        withLoading(loadingSignal),
                        catchError(() => EMPTY),
                        takeUntilDestroyed(this.destroyRef),
                    );
            },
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
                    this.reloadPlaylists();
                },
            },
        );

        effect(() => {
            const result = this.pushResource.value();
            if (result) untracked(() => this.onPushCompleted(result));
        });

        effect(() => {
            const error = this.pushResource.error();
            if (error) untracked(() => this.onPushFailed(error));
        });
    }

    /** Open socket connection */
    ngOnInit(): void {
        this.socketService.connect();
    }

    /**
     * Opens the details view for a specific row in a new tab.
     * @param event - The payload containing the clicked cell data and row identifier.
     */
    protected onCellClick(event: TableCellClickPayload<string, UiPlaylistTable>): void {
        window.open(`/playlists/${event.row.id}`, '_blank');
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

        // Stored even when nothing actionable changed, so `constructQueryParams` always
        // reads the live sort/filter state — mirrors dealers.component.ts's `onTableStateChange`.
        this.tableState.set(next);

        if (unchanged) return;

        this.reloadPlaylists();
    }

    /**
     * Loads the next page of playlists and appends it to the table.
     * Called when the table's "Show More" button is clicked.
     */
    protected onShowMoreRequested(): void {
        this.loadMorePlaylists();
    }

    /**
     * Applies the toolbar's Assigned/Unassigned selection to {@link assignmentFilter}.
     * @param value - The selected option's `value` ('assigned' | 'unassigned'), or '' when
     * `app-filter-dropdown`'s own "clear" control fires.
     */
    protected onAssignmentFilterChange(value: string): void {
        this.assignmentFilter.set(value);
    }

    /**
     * Applies a new search term and mirrors it into the `search` query param, so refreshing the
     * page (or sharing the URL) restores the same filtered view.
     * @param value - The debounced search term emitted by `app-table-toolbar`.
     */
    protected onSearchValueChange(value: string): void {
        this.searchKey.set(value);

        this.router.navigate([], {
            relativeTo: this.route,
            queryParams: { search: value || null },
            queryParamsHandling: 'merge',
            replaceUrl: true,
        });
    }

    /**
     * Orchestrates row-level operations based on the provided action type.
     * Manages asynchronous workflows for features like screen capture and data removal.
     * @param payload - Data containing the action identifier and the target row object.
     */
    protected async onTableAction(payload: {
        action: string;
        row: UiPlaylistTable;
    }): Promise<void> {
        switch (payload.action.toLowerCase()) {
            case Actions.DELETE:
                this.selectedPlaylistToDelete.set(payload.row);
                this.showDeleteConfirmationModal.set(true);
                break;
            case Actions.EDIT:
                this.selectedPlaylistToEdit.set(payload.row);
                this.showEditPlaylistModal.set(true);
                break;
            case Actions.CLONE:
                this.onClonePlaylist(payload.row);
                break;
            case Actions.PUSH_UPDATES:
                if (!payload.row.assignedLicenses.length) break;
                this.selectedPlaylistToPushUpdates.set(payload.row);
                this.showPushUpdatesModal.set(true);
                break;
            default:
                break;
        }
    }

    /**
     * Handles the confirmation of the playlist deletion.
     */
    protected onConfirmDelete(): void {
        const playlist = this.selectedPlaylistToDelete();
        if (playlist) this.deletePlaylistById(playlist.id);
    }

    /**
     * Handles closing the result modal and reloads the playlist data
     */
    protected onResultModalClose(): void {
        this.showResultModal.set(false);

        if (this.resultModalShouldRefetch()) {
            this.resultModalShouldRefetch.set(false);
            this.reloadPlaylists();
            this.reloadStats.emit();
        }

        if (this.resultModalShouldEmitCreated()) {
            this.resultModalShouldEmitCreated.set(false);
            this.playlistCreated.emit();
        }
    }

    /**
     * Handles the cancellation of the playlist deletion.
     */
    protected onCancelDelete(): void {
        this.showDeleteConfirmationModal.set(false);
        this.selectedPlaylistToDelete.set(null);
    }

    /**
     * Confirms the Push Updates action: sends the playlist's latest content to every license
     * assigned to the selected row and waits for the dispatch outcome. The modal stays open with
     * a loading state until {@link onPushCompleted} or {@link onPushFailed} settles it —
     * "Push Updates Sent" is only shown once the request actually succeeds.
     */
    protected onConfirmPushUpdates(): void {
        const playlist = this.selectedPlaylistToPushUpdates();
        if (!playlist) return;

        // `licenseIds: null` has the push resolve every license actually assigned to the
        // playlist itself (the same source {@link pushLicenseCountResource} counts from) rather
        // than trusting the row's own `assignedLicenses` — a playlist with none reaches this as
        // `licenseCount: 0` in the response, which `toPushResultModal` reports as "not sent"
        // rather than this needing its own pre-check.
        this.pushPayload.set({
            playlistId: playlist.id,
            licenseIds: null,
            licenseCount: this.pushLicenseCount() ?? 0,
        });
    }

    /**
     * Cancels the Push Updates confirmation modal.
     */
    protected onCancelPushUpdates(): void {
        this.showPushUpdatesModal.set(false);
        this.selectedPlaylistToPushUpdates.set(null);
    }

    /**
     * Closes the confirmation, disarms the push and shows the result once the push request
     * settles — success, partial (some licenses skipped or failed), or a hard failure.
     * @param result - What was dispatched, skipped and failed, and whether the wait timed out
     */
    private onPushCompleted(result: PlaylistScreensPushResult): void {
        const playlist = this.selectedPlaylistToPushUpdates();
        this.showPushUpdatesModal.set(false);
        this.selectedPlaylistToPushUpdates.set(null);
        this.pushPayload.set(undefined);
        this.resultModalShouldRefetch.set(false);
        this.modalConfig.set(toPushResultModal(result, playlist?.playlistName));
        this.showResultModal.set(true);
    }

    /**
     * Logs the failure, disarms the push and shows the error result.
     * @param error - Error raised by the push request
     */
    private onPushFailed(error: unknown): void {
        Logger.error('PlaylistTabComponent', 'Failed to push updates', error);
        this.showPushUpdatesModal.set(false);
        this.selectedPlaylistToPushUpdates.set(null);
        this.pushPayload.set(undefined);
        this.resultModalShouldRefetch.set(false);
        this.modalConfig.set({
            type: 'error',
            title: 'Push Updates Failed',
            message: 'Failed to push updates to this playlist. Please try again.',
        });
        this.showResultModal.set(true);
    }

    /**
     * Handles the Playlist Edit Info modal's Save action: persists the new name/description via
     * {@link PlaylistsService.updatePlaylistInfo}, updates the row in place on success, and
     * surfaces the result through the shared result modal (matching the Delete/Push Updates flows
     * above).
     */
    protected onSavePlaylistInfo(payload: PlaylistEditInfoValue): void {
        const playlist = this.selectedPlaylistToEdit();
        if (!playlist) return;

        const dto: EditPlaylistInfoDto = {
            playlistName: payload.playlistName,
            description: payload.description,
        };

        this.playlistsService
            .updatePlaylistInfo(playlist.id, dto)
            .pipe(
                withLoading(this.isSavingPlaylistInfo),
                catchError(() => {
                    this.modalConfig.set({
                        type: 'error',
                        title: 'Update Failed',
                        message: `An error occurred while updating '${playlist.playlistName}'. Please try again.`,
                    });
                    this.showEditPlaylistModal.set(false);
                    this.selectedPlaylistToEdit.set(null);
                    this.resultModalShouldRefetch.set(false);
                    this.showResultModal.set(true);
                    return EMPTY;
                }),
                takeUntilDestroyed(this.destroyRef),
            )
            .subscribe({
                next: () => {
                    this.playlistData.update((rows) =>
                        rows.map((row) =>
                            row.id === playlist.id
                                ? {
                                      ...row,
                                      playlistName: dto.playlistName,
                                      description: dto.description,
                                  }
                                : row,
                        ),
                    );
                    this.modalConfig.set({
                        type: 'success',
                        title: 'Playlist Updated',
                        message: `'${dto.playlistName}' has been successfully updated.`,
                    });
                    this.showEditPlaylistModal.set(false);
                    this.selectedPlaylistToEdit.set(null);
                    this.resultModalShouldRefetch.set(false);
                    this.showResultModal.set(true);
                },
            });
    }

    /**
     * Cancels the Playlist Edit Info modal without persisting any changes.
     */
    protected onCancelEditPlaylist(): void {
        this.showEditPlaylistModal.set(false);
        this.selectedPlaylistToEdit.set(null);
    }

    /** Opens the Create Playlist modal. Called by the shell's toolbar button. */
    public openCreatePlaylistModal(): void {
        this.showCreatePlaylistModal.set(true);
    }

    /** Closes the Create Playlist modal without creating anything. */
    protected onCreatePlaylistModalClose(): void {
        this.showCreatePlaylistModal.set(false);
    }

    /**
     * Creates the playlist. The table and stats only refresh once the success modal is closed.
     * @param value - The name, description and dealer assignment collected by the modal.
     */
    protected onCreatePlaylistConfirm(value: CreatePlaylistFormValue): void {
        const dto: PlaylistDto = {
            playlistName: value.playlistName,
            description: value.playlistDescription,
            ownerId: value.ownerId,
            contents: [],
            isFullscreen: false,
            createdBy: this.authService.user()?.data.userId ?? '',
        };

        this.playlistsService
            .createPlaylist(dto)
            .pipe(
                withLoading(this.isCreatingPlaylist),
                catchError(() => {
                    this.modalConfig.set({
                        type: 'error',
                        title: 'Create Failed',
                        message: `An error occurred while creating '${value.playlistName}'. Please try again.`,
                    });
                    this.showCreatePlaylistModal.set(false);
                    this.resultModalShouldRefetch.set(false);
                    this.showResultModal.set(true);
                    return EMPTY;
                }),
                takeUntilDestroyed(this.destroyRef),
            )
            .subscribe({
                next: () => {
                    this.modalConfig.set({
                        type: 'success',
                        title: 'Playlist Created',
                        message: `'${value.playlistName}' has been successfully created.`,
                    });
                    this.showCreatePlaylistModal.set(false);
                    this.resultModalShouldRefetch.set(true);
                    this.resultModalShouldEmitCreated.set(true);
                    this.showResultModal.set(true);
                },
            });
    }

    /**
     * Clones a playlist under a new name, then reloads the first page with the full skeleton so
     * the copy shows at the top under the default newest-first sort.
     *
     * The clone is named "<original> - Copy", then " - Copy 2", " - Copy 3"… using the smallest
     * free number. Cloning a clone numbers from the original name instead of stacking labels —
     * see {@link resolveNextCopyLabelName}. Duplicating the contents themselves, including
     * blocks, is handled server-side by `POST /api/playlists/{id}/clone` (NTV-458) — see
     * {@link PlaylistsService.clonePlaylist}.
     *
     * @param row - The playlist row the user chose "Clone" on.
     */
    private onClonePlaylist(row: UiPlaylistTable): void {
        if (this.isCloningPlaylist()) return;

        this.playlistsService
            .getPlaylistById(row.id)
            .pipe(
                switchMap((sourceRes) => {
                    const source = sourceRes.data;
                    return this.playlistsService
                        .searchPlaylistsByName(stripCopyLabel(source.playlistName))
                        .pipe(
                            map((namesRes) => ({
                                source,
                                existingNames: namesRes.data.map((p) => p.playlistName),
                            })),
                        );
                }),
                switchMap(({ source, existingNames }) => {
                    const newName = resolveNextCopyLabelName(source.playlistName, existingNames);
                    return this.playlistsService.clonePlaylist(row.id, { playlistName: newName });
                }),
                withMinimumDuration(PLAYLIST_CLONE_MODAL_MIN_MS),
                withLoading(this.isCloningPlaylist),
                catchError(() => {
                    this.modalConfig.set({
                        type: 'error',
                        title: 'Clone Failed',
                        message: `An error occurred while cloning '${row.playlistName}'. Please try again.`,
                    });
                    this.resultModalShouldRefetch.set(false);
                    this.showResultModal.set(true);
                    return EMPTY;
                }),
                takeUntilDestroyed(this.destroyRef),
            )
            .subscribe({
                next: () => {
                    this.reloadPlaylists();
                    this.reloadStats.emit();
                },
            });
    }

    /**
     * Compares two table states to avoid redundant API calls when the table
     * re-emits its initial state on mount.
     *
     * @param current - The table's previously stored filter/sort/pagination state.
     * @param next - The newly emitted table filter/sort/pagination state.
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
     * Constructs the query parameters for the API based on the table filter state.
     * Maps UI field names to API field names and formats filters.
     *
     * @param state - The current table filter state.
     * @param page - Page to request; defaults to `state.page`.
     * @returns The constructed BaseQueryParams object.
     */
    private constructQueryParams(state: TableFilter, page: number = state.page): BaseQueryParams {
        const filters: Record<string, any> = {};

        // Map UI filter fields to API fields
        Object.entries(state.filters).forEach(([key, value]) => {
            if (!value) return;

            let apiKey = key;
            if (key === 'publishedDate') apiKey = this.API_FIELD_CREATED_AT;
            if (key === 'assignedTo') apiKey = this.API_FIELD_BUSINESS_NAME;

            filters[apiKey] = { _ilike: value };
        });

        // Map UI sort field to API field
        let sortBy = state.sortField;
        if (sortBy === 'publishedDate') sortBy = this.API_FIELD_CREATED_AT;
        if (sortBy === 'assignedTo') sortBy = this.API_FIELD_BUSINESS_NAME;

        const search = this.searchKey();

        return {
            page,
            limit: state.pageSize,
            sortBy: sortBy || 'createdAt',
            sortOrder: state.sortOrder,
            filters: Object.keys(filters).length > 0 ? filters : undefined,
            ...(search && { search, searchFields: PLAYLIST_SEARCH_FIELDS.join(',') }),
        };
    }

    /**
     * Maps the raw API playlist response into the UI table row format.
     * Extracts and transforms properties to match the expected table column fields:
     * `playlistName`, `publishedDate`, `assignedTo`, `totalContent`, and `status`.
     *
     * @param data The array of raw API playlist objects
     * @param append When true, appends mapped rows to the existing table data instead of replacing it.
     */
    private mapDataToUi(data: ApiPlaylist[], append = false): void {
        const mapped = data.map((playlist) => {
            const assignedLicenses = playlist.assignedLicenses ?? [];

            return {
                id: playlist.playlistId,
                playlistName: playlist.playlistName,
                publishedDate: playlist.createdAt
                    ? new Date(playlist.createdAt).toLocaleDateString('en-US', {
                          year: 'numeric',
                          month: 'short',
                          day: 'numeric',
                      })
                    : '--',
                assignedTo: playlist.clientInformation?.businessName ?? '--',
                totalContent: playlist.totalContent ?? 0,
                assignedLicenses,
                status: (assignedLicenses.length > 0 ? 'Assigned' : 'Unassigned') as
                    'Assigned' | 'Unassigned',
                description: playlist.description ?? '',
            };
        });

        if (append) this.playlistData.update((prev) => [...prev, ...mapped]);
        else this.playlistData.set(mapped);
    }

    /** ================================ API Calls ===================================== */

    /**
     * Loads the first page of playlists behind the full skeleton ({@link isLoadingPlaylists}).
     * Used on initial render and after a clone. Sort, filter and search changes go through
     * {@link reloadPlaylists} instead, which keeps the rows on screen under an overlay.
     */
    private loadPlaylists(): void {
        this.currentPage.set(1);

        this.playlistsService
            .getPlaylists(this.constructQueryParams(this.tableState()))
            .pipe(
                withLoading(this.isLoadingPlaylists),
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

    /**
     * Reloads the table rows in place for a sort, filter, or search change.
     * Called directly and synchronously from {@link onTableStateChange} — no debounced,
     * signal-watching pipeline in between — mirroring dealers.component.ts's `reloadTable()`.
     */
    private reloadPlaylists(): void {
        this.currentPage.set(1);

        this.playlistsService
            .getPlaylists(this.constructQueryParams(this.tableState()))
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

    /**
     * Loads more playlists for "Show More" pagination and appends them to the table.
     * Mirrors dealers.component.ts's `loadMoreDealers()`/`fetchMoreDealers()`.
     */
    private loadMorePlaylists(): void {
        if (this.isPaginating() || this.isFiltering() || this.isLoadingPlaylists()) return;

        // Stop once all rows are loaded.
        if (this.playlistData().length >= this.pagination().totalCount) return;

        const nextPage = this.currentPage() + 1;

        this.playlistsService
            .getPlaylists(this.constructQueryParams(this.tableState(), nextPage))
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

    /**
     * Deletes playlist by its playlist id
     */
    private deletePlaylistById(playlistId: string): void {
        this.playlistsService
            .deletePlaylistById(playlistId)
            .pipe(
                withLoading(this.isDeletingPlaylist),
                catchError(() => {
                    this.modalConfig.set({
                        type: 'error',
                        title: 'Delete Failed',
                        message: 'An error occurred while deleting the playlist. Please try again.',
                    });
                    this.showDeleteConfirmationModal.set(false);
                    this.resultModalShouldRefetch.set(false);
                    this.showResultModal.set(true);
                    return EMPTY;
                }),
                takeUntilDestroyed(this.destroyRef),
            )
            .subscribe({
                next: () => {
                    this.modalConfig.set({
                        type: 'success',
                        title: 'Playlist Deleted',
                        message: 'The playlist has been successfully deleted.',
                    });
                    this.showDeleteConfirmationModal.set(false);
                    this.resultModalShouldRefetch.set(true);
                    this.showResultModal.set(true);
                    this.selectedPlaylistToDelete.set(null);
                },
            });
    }

    /**
     * @protected
     * @description Exports every row matching the sort, filters and search, not only loaded pages.
     */
    protected onExport(): void {
        if (this.isExporting()) return;

        const state = this.tableState();
        const params = this.constructQueryParams(state);
        const dataColumns = (this.playlistTable()?.exportColumns() ?? this.tableColumns)
            .map((col) => col.field)
            .filter((field) => PLAYLIST_EXPORT_FIELDS.includes(field));

        this.playlistsService
            .exportPlaylists({
                // Same `search` + `searchFields` as the list query, so the export matches the
                // list's total — a separate `playlistName` filter would AND-narrow it further.
                ...params,
                page: 1,
                limit: Math.max(this.pagination().totalCount, state.pageSize),
                columns: ['rowNumber', ...dataColumns].join(','),
            })
            .pipe(
                withLoading(this.isExporting),
                catchError(() => {
                    this.modalConfig.set({
                        type: 'error',
                        title: 'Export Failed',
                        message:
                            'An error occurred while exporting the playlists. Please try again.',
                    });
                    this.showResultModal.set(true);
                    return EMPTY;
                }),
                takeUntilDestroyed(this.destroyRef),
            )
            .subscribe({
                next: (res) => this.exportService.saveAttachment(res, 'Playlist Data.xlsx'),
            });
    }
}
