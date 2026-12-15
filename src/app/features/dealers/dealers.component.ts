/** Angular imports */
import { isPlatformBrowser } from '@angular/common';
import {
    AfterViewInit,
    ChangeDetectionStrategy,
    Component,
    computed,
    DestroyRef,
    inject,
    OnDestroy,
    PLATFORM_ID,
    signal,
    TemplateRef,
    viewChild,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Router } from '@angular/router';
import { catchError, EMPTY, forkJoin, from, map, Observable, of, switchMap } from 'rxjs';

/** Third Party Imports */
import { Button, Modal, TableStateEvent } from '@ntv360/component-pantry';

/** Core imports */
import { DealerService, ExportService, FilestackUploadService } from '@core';

/** Local imports */
import {
    ApiDealerInformation,
    ApiDealerStats,
    ApiDealerTableRecord,
} from '@core/services/dealer/dealer.interface';
import { LayoutService } from '@core/services/layout/layout.service';
import { SubNavbarService } from '@layouts/main-layout/components/sub-navbar/sub-navbar.service';
import {
    BaseQueryParams,
    ConfirmationModalComponent,
    PaginationInfoComponent,
    SortOrder,
    StatsCardComponent,
    TableComponent,
    TableFilter,
    TableToolbarButton,
    TableToolbarComponent,
} from '@shared';
import {
    FilterDropdownComponent,
    FilterOption,
} from '@shared/components/filter-dropdown/filter-dropdown.component';
import { SVG_ICONS } from '@shared/constants';
import { StatsData } from '@shared/interfaces/stats.interface';
import {
    buildWeekTrendStats,
    searchHandler,
    toExportColumns,
    withLoading,
    withMinimumDuration,
} from '@shared/utils';
import { DealerAnalyticsChartComponent } from './components/dealer-analytics-chart/dealer-analytics-chart.component';
import { EditDealerModalComponent } from './components/edit-dealer-modal/edit-dealer-modal.component';
import {
    buildDealerPatchBody,
    DealerEditHydration,
    DealerEditSubmitPayload,
    isDealerPatchEmpty,
    mapDealerToEditHydration,
    withDealerProfilePicture,
} from './components/single-dealer';
import {
    buildRiskStatusYears,
    buildSetupProgressYears,
    DEALER_DEFAULT_SORT,
    DEALER_EXPORT_BUTTON,
    DEALER_EXPORT_COLUMN_KEYS,
    DEALER_EXPORT_FALLBACK_FILE_NAME,
    DEALER_FILTER_COLUMN_FIELDS,
    DEALER_FILTER_OPTIONS,
    DEALER_PAGE_SIZE,
    DEALER_RISK_ACCENT_COLORS,
    DEALER_RISK_TAGS,
    DEALERS_TABLE_COLUMNS,
    RISK_STATUS_SERIES,
    SETUP_PROGRESS_SERIES,
} from './constants';
import { DealerAnalyticsYear } from './interfaces';

/**
 * How long the blocking save modal stays up at minimum. A patch that resolves in well under a
 * second would otherwise flash the modal on and straight back off, reading as a glitch rather
 * than as confirmation that the save was picked up.
 */
const MIN_SAVE_MODAL_MS: number = 2000;

/**
 * Days counted as one month when rendering dealer age. A flat 30 rather than the 30.44
 * calendar average, so the month boundary sits exactly where the Age column's copy says it
 * does — a 28-day February is still reported in days.
 */
const DAYS_PER_MONTH: number = 30;

@Component({
    selector: 'app-dealers',
    standalone: true,
    imports: [
        StatsCardComponent,
        ConfirmationModalComponent,
        TableToolbarComponent,
        TableComponent,
        PaginationInfoComponent,
        Button,
        DealerAnalyticsChartComponent,
        FilterDropdownComponent,
        EditDealerModalComponent,
        Modal,
    ],
    templateUrl: './dealers.component.html',
    changeDetection: ChangeDetectionStrategy.Eager,
    styleUrl: './dealers.component.scss',
})
export class DealersComponent implements AfterViewInit, OnDestroy {
    /** Service in controlling the main layout height,
      wether or not made it 100vh only, overflow hidden
      */
    private layoutService = inject(LayoutService);

    /** Subnavbar projection template (Show Analytics button). */
    protected subNavBarContent = viewChild<TemplateRef<any>>('subNavBarContent');

    /** Subnavbar service used to project content into the layout subnavbar. */
    protected subNavbarService = inject(SubNavbarService);

    /** Reference to the toolbar, so a refresh can empty its search box. */
    private readonly toolbar = viewChild(TableToolbarComponent);

    /** Reference to the Dealer Data table, read for the columns it currently shows. */
    private readonly dealerTable = viewChild(TableComponent);

    /** True when running in browser; used to gate ApexCharts rendering for SSR. */
    protected readonly isBrowser = signal(isPlatformBrowser(inject(PLATFORM_ID)));

    /** Toggles the analytics charts section. */
    public showAnalytics = signal<boolean>(false);

    /** SVG sprite icon key map used for `<use href>` references. */
    public icons: Record<string, string> = SVG_ICONS;

    /** Copy of the filter options shown in the "Filter by" dropdown */
    public filterOptions = signal<FilterOption[]>(structuredClone(DEALER_FILTER_OPTIONS));

    /** Currently selected (checked) filter options. */
    protected selectedFilters = signal<FilterOption[]>([]);

    /**
     * Table columns the active filters narrow, so the table can flag any that are hidden.
     */
    protected filteredColumnFields = computed(() => {
        const fields = new Set<string>();

        // The dropdown emits a pruned *tree*, not a flat list — the top level is the group
        // ("Age"), which carries no `id`; only its leaves do. Same walk as buildDropdownParams.
        const collect = (options: FilterOption[]): void => {
            for (const option of options) {
                if (option.children?.length) {
                    collect(option.children);
                    continue;
                }

                const field =
                    option.checked && option.id
                        ? DEALER_FILTER_COLUMN_FIELDS[option.id]
                        : undefined;
                if (field) fields.add(field);
            }
        };
        collect(this.selectedFilters());

        return [...fields];
    });

    /**
     * Serialized dropdown params that produced the rows currently on screen.
     * Used to skip refetching when an emission leaves the query unchanged.
     */
    private appliedDropdownParams = '{}';

    /**
     * Updates filter selections when the grouped dropdown emits a change.
     *
     * @remarks
     * Compares the resulting query params rather than the emitted array, since the
     * dropdown mutates options in place and can re-emit a selection that is
     * functionally identical. Mirrors the {@link isSameTableState} guard.
     *
     * @param options - The checked filter options.
     */
    public onFilterOptionClick(options: FilterOption[]): void {
        this.selectedFilters.set(options);

        const nextParams = JSON.stringify(this.buildDropdownParams());
        if (nextParams === this.appliedDropdownParams) return;

        this.appliedDropdownParams = nextParams;
        this.currentPage.set(1);
        this.reloadTable();
    }

    /**
     * Configuration object for the timezone dropdown, including options and placeholder.
     */
    public timezoneConfig = signal({
        options: [] as { label: string; value: number }[],
        placeholder: 'Timezone',
        fullWidth: false,
    });

    /** Series of the Dealer Setup Progress Overview line chart. */
    public readonly setupProgressSeries = SETUP_PROGRESS_SERIES;

    /** Values of the Dealer Setup Progress Overview line chart. */
    public setupProgressYears = signal<DealerAnalyticsYear[]>(buildSetupProgressYears([]));

    /** Whether the setup progress values are being fetched. */
    public isSetupProgressLoading = signal<boolean>(false);

    /** Guards the setup progress fetch so it only runs on the first analytics open. */
    private setupProgressRequested = false;

    /** Series of the Risk Status Overview bar chart. */
    public readonly riskStatusSeries = RISK_STATUS_SERIES;

    /** Values of the Risk Status Overview bar chart. */
    public riskStatusYears = signal<DealerAnalyticsYear[]>(buildRiskStatusYears([]));

    /** Whether the risk values are being fetched. */
    public isRiskStatusLoading = signal<boolean>(false);

    /** Guards the risk stats fetch so it only runs on the first analytics open. */
    private riskStatsRequested = false;

    /**
     * Destroy ref used to clean up the dealer data subscription.
     */
    private readonly destroyRef = inject(DestroyRef);

    /**
     * Export service used to generate Excel files from the dealer table data.
     */
    private readonly exportService = inject(ExportService);

    /**
     * Dealer service used to fetch dealer dashboard stats.
     */
    private readonly dealerService = inject(DealerService);

    /**
     * Upload service used to persist a replaced dealer avatar before patching the record.
     */
    private readonly filestackService = inject(FilestackUploadService);

    /** In-app navigation to single-dealer (`/dealers/:id`). */
    private readonly router = inject(Router);

    /** Dealer table columns */
    protected dealerTableColumns = DEALERS_TABLE_COLUMNS;

    /** Risk legend rendered beside the table title. */
    protected dealerRiskTags = DEALER_RISK_TAGS;

    /** Maps a row's `riskStatus` to its leading rail colour. */
    protected dealerRiskAccentColors = DEALER_RISK_ACCENT_COLORS;

    /** Holds the defualt sorting params when nothing is applied yet or when sorting params is resetted */
    protected sortingParams = signal<BaseQueryParams>({
        sortBy: 'createdAt',
        sortOrder: 'desc',
    });

    /**
     * Data for the dealers table.
     */
    protected dealerData = signal<ApiDealerTableRecord[]>([]);

    /**
     * Dealer dashboard stats returned by the API.
     */
    private dealerStats = signal<ApiDealerStats | null>(null);

    /**
     * Total dealer count from the API pagination metadata.
     */
    public readonly dealerTotalCount = signal<number>(0);

    /**
     * Current page for pagination (starting at 1).
     */
    protected currentPage = signal<number>(1);

    /**
     * Whether a load-more request is in progress.
     */
    protected loadingMore = signal<boolean>(false);
    protected isDeletingDealer = signal<boolean>(false);

    /**
     * Single loading source for the initial dealers dashboard data.
     */
    protected readonly isPageLoading = signal<boolean>(true);

    /**
     * Search term entered in the toolbar searchbar.
     */
    protected searchTerm = signal<string>('');

    /**
     * Tracks the current state of the table (sorting, filtering, pagination)
     */
    protected tableState = signal<TableFilter | null>(null);

    /**
     * Page size for paginated requests.
     */
    private readonly pageSize = DEALER_PAGE_SIZE;

    /**
     * Collects checked leaf filter options from the dropdown into flat query params.
     *
     * @remarks
     * Each leaf's `id` becomes a query-param key and its `value` becomes the param value.
     * When multiple values share the same `id` they are joined with a comma
     * (e.g. `totalLicenses=licenses_0_5&host=month_0_3`).
     *
     * @returns A flat `Record<string, string>` ready to be spread directly into the request params.
     */
    private buildDropdownParams(): Record<string, string> {
        const accumulated: Record<string, string[]> = {};

        const collectLeaves = (opts: FilterOption[]) => {
            opts.forEach((opt) => {
                if (opt.children && opt.children.length > 0) {
                    collectLeaves(opt.children);
                } else if (opt.checked && opt.id && opt.value) {
                    if (!accumulated[opt.id]) {
                        accumulated[opt.id] = [];
                    }
                    accumulated[opt.id].push(opt.value);
                }
            });
        };

        collectLeaves(this.selectedFilters());

        return Object.fromEntries(
            Object.entries(accumulated).map(([key, values]) => [key, values.join(',')]),
        );
    }

    /**
     * List of stats cards to display.
     */
    public statsData = computed<StatsData[]>(() => {
        const stats = this.dealerStats();

        if (!stats) return [];

        return [
            {
                title: 'Total Dealers',
                description: 'All registered Dealers',
                iconKey: 'briefcase',
                customColor: {
                    iconColor: '#3ADB30',
                    bgColor: 'rgba(58, 219, 48, 0.12)',
                },
                total: String(stats.totalDealers.overall),
                stats: [
                    {
                        label: 'Active',
                        value: String(stats.activeDealers.overall),
                        colorClass: 'text-success-main',
                    },
                    {
                        label: 'Inactive',
                        value: String(stats.inactiveDealers.overall),
                        colorClass: 'text-danger-main',
                    },
                ],
            },
            {
                title: 'New Dealer Registrations',
                description: 'Weekly dealer registration comparison',
                iconKey: 'briefcase',
                customColor: {
                    iconColor: '#095AF3',
                    bgColor: 'rgba(9, 90, 243, 0.12)',
                },
                total: String(stats.totalDealers.thisWeek),
                stats: buildWeekTrendStats({
                    label: 'This Week',
                    current: stats.totalDealers.thisWeek,
                    previous: stats.totalDealers.lastWeek,
                }),
            },
            {
                title: 'Last Week',
                description: 'Compared to two weeks ago',
                iconKey: 'briefcase',
                customColor: {
                    iconColor: '#E73535',
                    bgColor: 'rgba(231, 53, 53, 0.12)',
                },
                total: String(stats.totalDealers.lastWeek),
                stats: buildWeekTrendStats({
                    label: 'Last Week',
                    current: stats.totalDealers.lastWeek,
                    previous: stats.totalDealers.twoWeeksAgo,
                    weeksAgo: 1,
                }),
            },
        ];
    });

    /**
     * Signal to track selected rows in the table.
     */
    public selectedRows = signal<any[]>([]);

    /**
     * Tracks the dealer targeted by a single-row delete action.
     */
    protected selectedDealer = signal<ApiDealerTableRecord | null>(null);

    /**
     * Controls visibility of the delete confirmation modal.
     */
    public showDeleteConfirmationModal = signal<boolean>(false);

    /**
     * Controls visibility of the edit dealer modal.
     */
    public showEditDealerModal = signal<boolean>(false);

    /**
     * Form-ready payload bound to `<app-edit-dealer-modal [dealer]>`.
     */
    public editDealerHydration = signal<DealerEditHydration>(mapDealerToEditHydration(null));

    /**
     * True for the whole edit dealer save — avatar upload included. Guards against duplicate
     * submits and raises the blocking progress modal.
     */
    protected isSavingDealer = signal<boolean>(false);

    /**
     * Message shown above the edit dealer form when its record could not be fetched. Also
     * dismisses the modal's loading overlay, which otherwise waits on a record that never lands.
     */
    public editDealerError = signal<string | null>(null);

    /**
     * Controls visibility of the status (success/error) modal.
     */
    public showStatusModal = signal<boolean>(false);

    /**
     * The type of status modal to display.
     */
    public statusModalType = signal<'success' | 'error' | 'warning'>('success');

    /**
     * Title displayed in the status modal.
     */
    public statusModalTitle = signal<string>('');

    /**
     * Message displayed in the status modal.
     */
    public statusModalMessage = signal<string>('');

    /**
     * Handle for the pending status modal auto-close, or null when none is scheduled.
     */
    private statusModalTimer: ReturnType<typeof setTimeout> | null = null;

    /**
     * Confirmation title for the delete modal.
     */
    public deleteConfirmationTitle = computed(() =>
        this.selectedDealer() ? 'Confirm Delete' : 'Confirm Bulk Delete',
    );

    /**
     * Body copy for the delete confirmation modal.
     *
     * @remarks
     * Returns an HTML string (rendered via `[innerHTML]` in the shared
     * confirmation modal) so the dealer business name or the selected-count
     * can be bolded with `<strong>`. Two shapes:
     * - Single delete: when `selectedDealer()` is set, names the dealer being
     *   removed (`Are you sure you want to delete <strong>{businessName}</strong>?`).
     * - Bulk delete: when no single dealer is targeted, uses the current
     *   `selectedRows()` length (`Are you sure you want to delete
     *   <strong>{count}</strong> selected item(s)?`).
     */
    public deleteConfirmationMessage = computed(() => {
        const selectedDealer = this.selectedDealer();

        if (selectedDealer) {
            return `Are you sure you want to delete <strong>${selectedDealer.businessName}</strong>? This action cannot be undone.`;
        }

        const selectedCount = this.selectedRows().length;

        return `Are you sure you want to delete <strong>${selectedCount}</strong> selected item(s)? This action cannot be undone.`;
    });

    /**
     * Signal to track the loading state for the table.
     */
    public tableLoading = signal<boolean>(false);

    /**
     * Signal to track the loading state for the table.
     */
    public isLoading = signal<boolean>(false);

    /**
     * Signal to track filter, search, and sort driven refreshes.
     *
     * @remarks
     * Kept separate from {@link isLoading} so these refreshes render the lightweight
     * overlay instead of the skeleton — the rows stay on screen and the table avoids
     * the `MIN_LOADING_TIME` floor it would otherwise sit through on every change.
     */
    public isFiltering = signal<boolean>(false);

    /** True while the export request is in flight; blocks repeat clicks. */
    protected isExporting = signal<boolean>(false);

    /** Toolbar buttons; Export reads "Exporting..." and is disabled while a download runs. */
    public toolbarButtons = computed<TableToolbarButton[]>(() =>
        this.isExporting()
            ? [
                  {
                      ...DEALER_EXPORT_BUTTON,
                      buttonName: 'Exporting...',
                      variant: 'secondary',
                      disabled: true,
                  },
              ]
            : [DEALER_EXPORT_BUTTON],
    );

    constructor() {
        this.loadInitialData();

        searchHandler(
            this.searchTerm,
            (searchTerm) => {
                let params: BaseQueryParams = {
                    page: 1,
                    limit: this.pageSize,
                    ...this.buildDropdownParams(),
                };
                if (searchTerm) {
                    params.search = searchTerm;
                    params.searchFields = [
                        'clientInformation.alias',
                        'clientInformation.businessName',
                    ];
                }
                params = this.appendTableStateParams(params);
                return this.dealerService.getDealers(params).pipe(withLoading(this.isFiltering));
            },
            this.destroyRef,
            {
                next: (res) => {
                    const mappedData = this.mapDataToUI(res.data);
                    this.currentPage.set(1);
                    this.dealerData.set(mappedData);
                    this.dealerTotalCount.set(
                        res.meta?.pagination?.totalCount || mappedData.length,
                    );
                },
                onEmpty: () => {
                    this.reloadTable();
                },
            },
        );
    }

    ngAfterViewInit(): void {
        if (this.subNavBarContent()) {
            this.subNavbarService.setContent(this.subNavBarContent()!);
        }
    }

    ngOnDestroy(): void {
        this.subNavbarService.clearContent();
        this.clearStatusModalTimer();
    }

    /**
     * Toggles the analytics charts section.
     */
    public toggleAnalytics(): void {
        this.showAnalytics.update((v) => !v);

        if (this.showAnalytics()) {
            this.loadSetupProgressStats();
            this.loadRiskStats();
        }
    }

    /**
     * Loads the setup progress statistics behind the analytics line chart.
     *
     * @remarks
     * Deferred to the first analytics open so a collapsed panel costs no request.
     * Failures leave the zeroed values in place.
     */
    private loadSetupProgressStats(): void {
        if (this.setupProgressRequested) return;
        this.setupProgressRequested = true;

        this.dealerService
            .getSetupProgressStats()
            .pipe(
                withLoading(this.isSetupProgressLoading),
                catchError(() => {
                    this.setupProgressRequested = false;
                    return EMPTY;
                }),
                takeUntilDestroyed(this.destroyRef),
            )
            .subscribe({
                next: (stats) => this.setupProgressYears.set(buildSetupProgressYears(stats)),
            });
    }

    /**
     * Loads the license risk statistics behind the analytics bar chart.
     *
     * @remarks
     * Deferred to the first analytics open so a collapsed panel costs no request.
     * Failures leave the zeroed values in place.
     */
    private loadRiskStats(): void {
        if (this.riskStatsRequested) return;
        this.riskStatsRequested = true;

        this.dealerService
            .getDealerRiskStats()
            .pipe(
                withLoading(this.isRiskStatusLoading),
                catchError(() => {
                    this.riskStatsRequested = false;
                    return EMPTY;
                }),
                takeUntilDestroyed(this.destroyRef),
            )
            .subscribe({
                next: (stats) => this.riskStatusYears.set(buildRiskStatusYears(stats)),
            });
    }

    /**
     * Handles action click events from the table.
     */
    public onActionClick(event: { action: string; row: ApiDealerTableRecord }): void {
        const action = event.action.toLowerCase();

        if (action === 'delete') {
            this.selectedDealer.set(event.row);
            this.showDeleteConfirmationModal.set(true);
            return;
        }

        if (action === 'edit') {
            this.openEditDealerModal(event.row);
            return;
        }
    }

    /**
     * Opens the edit dealer modal for a row and fetches the full dealer record
     * so the form can hydrate. The modal opens immediately and re-hydrates once
     * the record lands.
     *
     * @param row - The dealer row whose edit action was clicked.
     */
    public openEditDealerModal(row: ApiDealerTableRecord): void {
        const userId = row?.clientInformation?.ownerId;
        if (userId == null || userId === '') return;

        this.editDealerHydration.set(mapDealerToEditHydration(null));
        this.editDealerError.set(null);
        this.showEditDealerModal.set(true);

        this.dealerService
            .getDealerByUserId(String(userId))
            .pipe(
                catchError(() => {
                    this.editDealerError.set(
                        'We could not load this dealer. Please close and try again.',
                    );
                    return EMPTY;
                }),
                takeUntilDestroyed(this.destroyRef),
            )
            .subscribe({
                next: (res) => {
                    const record = res?.data ?? null;
                    if (!record) {
                        this.editDealerError.set('This dealer record is no longer available.');
                        return;
                    }
                    this.editDealerHydration.set(mapDealerToEditHydration(record));
                },
            });
    }

    /**
     * Persists edit dealer modal changes through `PATCH /api/dealers/:userId`, then refreshes
     * the table.
     *
     * @remarks
     * Account fields go out in the `user` block and business fields in `clientInformation`, each
     * carrying only what changed — the endpoint is partial by contract. A replaced avatar is
     * uploaded to Filestack first and its CDN url rides along as `user.profilePicture`, so the
     * patch only fires once the image is safely stored. `withLoading` sits on the outer chain, so
     * the blocking progress modal covers every save rather than just the ones carrying an image.
     * `patchDealer` clears the dealer cache itself, so the refetch below sees fresh data.
     *
     * @param payload - Normalized form values emitted by the modal.
     */
    public onUpdateDealer(payload: DealerEditSubmitPayload): void {
        if (this.isSavingDealer()) return;

        const userId = payload.userId;

        if (!userId) return;

        const patchBody = buildDealerPatchBody(payload, this.editDealerHydration());
        const profileImage = payload.profileImageFile ?? null;

        if (!profileImage && isDealerPatchEmpty(patchBody)) {
            this.closeEditDealerModal();
            return;
        }

        this.editDealerError.set(null);

        const uploadedUrl$: Observable<string | null> = profileImage
            ? from(this.filestackService.uploadFile(profileImage)).pipe(map((urls) => urls.cdnUrl))
            : of(null);

        uploadedUrl$
            .pipe(
                switchMap((profilePicture) =>
                    this.dealerService.patchDealer(
                        userId,
                        withDealerProfilePicture(patchBody, userId, profilePicture),
                    ),
                ),
                withMinimumDuration(MIN_SAVE_MODAL_MS),
                withLoading(this.isSavingDealer),
                catchError(() => {
                    this.closeEditDealerModal();
                    this.showStatus(
                        'error',
                        'Update Failed',
                        `Failed to update ${payload.businessName || 'this dealer'}. Please try again later.`,
                    );
                    return EMPTY;
                }),
                takeUntilDestroyed(this.destroyRef),
            )
            .subscribe({
                next: () => {
                    this.closeEditDealerModal();

                    this.showStatus(
                        'success',
                        'Successfully Updated',
                        `${payload.businessName || 'Dealer'} has been successfully updated. All changes have been saved and are now live.`,
                        { autoClose: false },
                    );
                },
            });
    }

    /**
     * Closes the edit dealer modal.
     */
    public closeEditDealerModal(): void {
        this.showEditDealerModal.set(false);
    }

    /**
     * Handles cell click events from the table.
     * Only columns with `hasRedirect` emit `cellClick` (see `DEALERS_TABLE_COLUMNS`).
     */
    public onCellClick(event: { field: string; value: any; row: any }): void {
        const navigableFields = new Set(['dealerAlias', 'businessName']);
        if (!navigableFields.has(event.field)) {
            return;
        }
        const id = event.row?.clientInformation.ownerId;
        if (id == null || id === '') {
            return;
        }
        void this.router.navigate(['/dealers', String(id)]);
    }

    /**
     * Handles selection change events from the table.
     */
    public onSelectionChange(selectedRows: any[]): void {
        this.selectedRows.set(selectedRows);
    }

    /**
     * Loads the next page of dealers and appends to existing data.
     * Called when the table's "show more" button is clicked.
     */
    public loadMoreDealers(): void {
        // Prevent concurrent requests
        if (this.loadingMore() || this.tableLoading()) return;

        // Check if there are more pages to load
        const totalCount = this.dealerTotalCount();
        const currentDataLength = this.dealerData().length;
        if (currentDataLength >= totalCount) return;

        this.tableLoading.set(true);
        const nextPage = this.currentPage() + 1;

        let params: BaseQueryParams = {
            page: nextPage,
            limit: this.pageSize,
            ...this.sortingParams(),
            ...this.buildDropdownParams(),
        };
        if (this.searchTerm()) {
            params.search = this.searchTerm();
            params.searchFields = ['clientInformation.alias', 'clientInformation.businessName'];
        }
        params = this.appendTableStateParams(params);

        this.fetchMoreDealers(params, nextPage);
    }

    /**
     * Handles toolbar action click events.
     */
    public onToolbarAction(action: string): void {
        if (action === 'Bulk Delete') {
            if (this.selectedRows().length <= 1) return;

            this.selectedDealer.set(null);
            this.showDeleteConfirmationModal.set(true);
            return;
        }

        if (action === 'Export') {
            this.exportDealers();
            return;
        }
    }

    /**
     * Downloads every dealer in the database, not only the rows loaded in the table.
     * Only the columns the table shows are sent, so the table's search, filters, date range, sort
     * and pagination never narrow the file, and its selection is ignored.
     */
    protected exportDealers(): void {
        if (this.isExporting()) return;

        const fields = this.dealerTable()
            ?.exportColumns()
            .map((column) => column.field);

        this.dealerService
            .exportDealers({ columns: toExportColumns(fields ?? [], DEALER_EXPORT_COLUMN_KEYS) })
            .pipe(
                withLoading(this.isExporting),
                catchError(() => {
                    this.showStatus(
                        'error',
                        'Export Failed',
                        'An error occurred while exporting the dealers. Please try again.',
                    );
                    return EMPTY;
                }),
                takeUntilDestroyed(this.destroyRef),
            )
            .subscribe({
                next: (response) =>
                    this.exportService.saveAttachment(response, DEALER_EXPORT_FALLBACK_FILE_NAME),
            });
    }

    /**
     * Closes the bulk delete confirmation modal.
     */
    public closeDeleteConfirmationModal(): void {
        this.showDeleteConfirmationModal.set(false);
        this.selectedDealer.set(null);
    }

    /**
     * Closes the status modal and clears its content.
     */
    public closeStatusModal(): void {
        this.clearStatusModalTimer();
        if (this.statusModalType() === 'success') {
            this.loadInitialData();
        }
        this.showStatusModal.set(false);
        this.statusModalMessage.set('');
        this.statusModalTitle.set('');
    }

    /**
     * Confirms the bulk delete action for the currently selected dealer rows.
     */
    public onConfirmDelete(): void {
        const selectedDealer = this.selectedDealer();

        if (selectedDealer) {
            this.deleteSingleDealerById(
                String(selectedDealer.clientInformation?.ownerId),
                selectedDealer.businessName,
            );
            return;
        }

        const selectedDealerIds = this.selectedRows().map((row) => String(row.id));
        const deleteCount = selectedDealerIds.length;

        if (deleteCount === 0) return;

        this.deleteBulkDealersByIds(selectedDealerIds);
    }

    /**
     * Shows a status modal with the specified type, title, and message.
     *
     * @param type - The type of modal ('success' | 'error' | 'warning' | 'info')
     * @param title - The title for the modal
     * @param message - The message for the modal
     * @param options - Set `autoClose: false` to keep the modal up until dismissed. Success
     * modals auto-close after 3 seconds by default; other types always wait for the user.
     */
    private showStatus(
        type: 'success' | 'error' | 'warning',
        title: string,
        message: string,
        options?: { autoClose?: boolean },
    ): void {
        this.clearStatusModalTimer();

        this.statusModalType.set(type);
        this.statusModalTitle.set(title);
        this.statusModalMessage.set(message);
        this.showStatusModal.set(true);

        if (type !== 'success' || options?.autoClose === false) {
            return;
        }

        this.statusModalTimer = setTimeout(() => {
            this.statusModalTimer = null;
            this.closeStatusModal();
        }, 3000);
    }

    /**
     * Cancels a pending status modal auto-close, if one is scheduled.
     */
    private clearStatusModalTimer(): void {
        if (this.statusModalTimer === null) return;

        clearTimeout(this.statusModalTimer);
        this.statusModalTimer = null;
    }

    /**
     * Handles table state changes, including pagination and filtering.
     * @param event - The table state change payload.
     */
    protected onTableStateChange(event: TableFilter): void {
        const current = this.tableState();
        const unchanged = this.isSameTableState(current, event);

        // Stored even when nothing actionable changed, so `appendTableStateParams` always
        // reads the live sort.
        this.tableState.set(event);

        // The refresh button already refetched through `onTableReset`.
        if (unchanged || event.refreshTriggered) return;

        // Reset to page 1 for any sort or filter changes
        this.currentPage.set(1);
        this.reloadTable();
    }

    /**
     * Puts the page back to how it is on a fresh load, with the latest dealers, when the table's
     * refresh button is clicked.
     *
     * Empties the search box and unticks every Filter by option (which also removes its chips and
     * counter). The table itself returns its columns to their default visibility and drops the
     * sort, the column filters and the selection. The dealer cache is dropped first — a refresh that replays the
     * cached response for the same query would show nothing new. The stat cards stay as they are.
     *
     * @param event - The cleared table state.
     */
    protected onTableReset(event: TableStateEvent): void {
        // The cleared state in the shape this page keeps: no column filters and no sort.
        this.tableState.set({
            filters: {},
            sortField: '',
            sortOrder: SortOrder.ASC,
            page: event.page,
            pageSize: event.pageSize,
        });

        const hadSearch = !!this.searchTerm();
        this.toolbar()?.clearSearch();
        this.searchTerm.set('');
        this.filterOptions.set(structuredClone(DEALER_FILTER_OPTIONS));
        this.selectedFilters.set([]);
        this.appliedDropdownParams = '{}';

        this.dealerService.clearCache();
        this.currentPage.set(1);

        if (!hadSearch) this.reloadTable();
    }

    /**
     * Checks if two table states are identical.
     * @param current - The current table state.
     * @param next - The new table state.
     * @returns True if both states are functionally identical.
     */
    private isSameTableState(current: TableFilter | null, next: TableFilter): boolean {
        if (!current) {
            return !next.sortField && Object.keys(next.filters ?? {}).length === 0;
        }

        return (
            (current.sortField || null) === (next.sortField || null) &&
            current.sortOrder === next.sortOrder &&
            JSON.stringify(current.filters) === JSON.stringify(next.filters)
        );
    }

    /**
     * Helper to append tableState sorting and filtering to query parameters.
     */
    private appendTableStateParams(params: BaseQueryParams): BaseQueryParams {
        const state = this.tableState();
        if (!state?.sortField) {
            params.sortBy = DEALER_DEFAULT_SORT.field;
            params.sortOrder = DEALER_DEFAULT_SORT.order;
        } else {
            params.sortBy = state.sortField;
            params.sortOrder = state.sortOrder;
        }

        if (!state) return params;

        // Merge table column filters if any exist
        if (state.filters && Object.keys(state.filters).length > 0) {
            const tableFilters: Record<string, any> = {};
            Object.entries(state.filters).forEach(([key, value]) => {
                if (value !== undefined && value !== null && value !== '') {
                    tableFilters[key] = { _ilike: value };
                }
            });

            if (Object.keys(tableFilters).length > 0) {
                params.filters = { ...(params.filters || {}), ...tableFilters };
            }
        }

        return params;
    }

    /**
     * Formats the API's day-based dealer age for the Age column.
     *
     * `GET /api/dealers` reports age in days. Under a month the age stays in days so a young
     * dealer doesn't read as `0`; from a whole month up it reads in months, with any leftover
     * days appended in the short `3m 17d` form.
     *
     * @param age - Age in days.
     * @returns `15 days`, `1 month`, or `3m 17d`; the placeholder for a non-numeric age.
     */
    private formatDealerAge(age: number): string {
        if (!Number.isFinite(age)) return '—';

        const days = Math.max(0, Math.floor(age));
        if (days < DAYS_PER_MONTH) return `${days} ${days === 1 ? 'day' : 'days'}`;

        const months = Math.floor(days / DAYS_PER_MONTH);
        const remainingDays = days % DAYS_PER_MONTH;
        if (!remainingDays) return `${months} ${months === 1 ? 'month' : 'months'}`;

        return `${months}m ${remainingDays}d`;
    }

    /** ========================= API Calls ============================= */

    /**
     * Loads the dealer table rows and stats together on the initial page load.
     * Only called once from the constructor. For filter/search-driven refreshes
     * use {@link reloadTable} instead so the stat cards don't flicker.
     */
    private loadInitialData(): void {
        this.isLoading.set(true);

        let params: BaseQueryParams = {
            page: 1,
            limit: this.pageSize,
            ...(this.searchTerm() && { search: this.searchTerm() }),
            ...this.sortingParams(),
            ...this.buildDropdownParams(),
        };
        params = this.appendTableStateParams(params);

        forkJoin({
            dealers: this.dealerService.getDealers(params).pipe(
                catchError(() => {
                    return EMPTY;
                }),
            ),
            stats: this.dealerService.getDealerStats().pipe(
                map((response) => response.data ?? null),
                catchError(() => {
                    return of(null);
                }),
            ),
        })
            .pipe(withLoading(this.isPageLoading), takeUntilDestroyed(this.destroyRef))
            .subscribe({
                next: ({ dealers, stats }) => {
                    this.dealerTotalCount.set(dealers.meta.pagination.totalCount);
                    this.currentPage.set(1);
                    this.dealerData.set(this.mapDataToUI(dealers.data));
                    this.dealerStats.set(stats);
                    this.isLoading.set(false);
                },
                error: () => {
                    this.isLoading.set(false);
                },
            });
    }

    /**
     * Reloads only the dealer table rows based on the current filter/search/pagination state.
     * Called by filter, search, timezone, and date-range change handlers.
     * Does NOT re-fetch stats so stat cards remain stable during filtering.
     */
    private reloadTable(): void {
        this.currentPage.set(1);

        let params: BaseQueryParams = {
            page: 1,
            limit: this.pageSize,
            ...this.sortingParams(),
            ...this.buildDropdownParams(),
        };
        if (this.searchTerm()) {
            params.search = this.searchTerm();
            params.searchFields = ['clientInformation.alias', 'clientInformation.businessName'];
        }
        params = this.appendTableStateParams(params);

        this.dealerService
            .getDealers(params)
            .pipe(
                withLoading(this.isFiltering),
                catchError(() => {
                    return EMPTY;
                }),
                takeUntilDestroyed(this.destroyRef),
            )
            .subscribe({
                next: (response) => {
                    this.dealerTotalCount.set(response.meta.pagination.totalCount);
                    this.dealerData.set(this.mapDataToUI(response.data));
                },
            });
    }

    /**
     * Fetches more dealers for pagination and appends to the table.
     */
    private fetchMoreDealers(params: BaseQueryParams, nextPage: number): void {
        this.dealerService
            .getDealers(params)
            .pipe(
                withLoading(this.loadingMore),
                catchError(() => {
                    return EMPTY;
                }),
                takeUntilDestroyed(this.destroyRef),
            )
            .subscribe({
                next: (response) => {
                    this.dealerData.update((current) => [
                        ...current,
                        ...this.mapDataToUI(response.data),
                    ]);
                    this.dealerTotalCount.set(response.meta.pagination.totalCount);
                    this.currentPage.set(nextPage);
                    this.tableLoading.set(false);
                },
                error: () => {
                    this.tableLoading.set(false);
                },
            });
    }

    /**
     * Deletes a single dealer by id.
     */
    private deleteSingleDealerById(id: string, dealerName: string): void {
        this.dealerService
            .deleteSingleDealer(id)
            .pipe(
                withLoading(this.isDeletingDealer),
                catchError(() => {
                    this.closeDeleteConfirmationModal();
                    this.showStatus(
                        'error',
                        'Deletion Failed',
                        `Failed to delete ${dealerName}. Please try again later.`,
                    );
                    return EMPTY;
                }),
                takeUntilDestroyed(this.destroyRef),
            )
            .subscribe({
                next: () => {
                    this.closeDeleteConfirmationModal();
                    this.showStatus(
                        'success',
                        'Successfully Deleted',
                        `${dealerName} has been successfully deleted.`,
                    );
                },
            });
    }

    /**
     * Deletes multiple dealers by their ids.
     */
    private deleteBulkDealersByIds(ids: string[]): void {
        this.dealerService
            .deleteBulkDealers(ids)
            .pipe(withLoading(this.isDeletingDealer), takeUntilDestroyed(this.destroyRef))
            .subscribe({
                next: () => {
                    const selectedIdSet = new Set(ids);
                    this.dealerData.update((dealers) =>
                        dealers.filter(
                            (dealer) =>
                                !selectedIdSet.has(String(dealer.clientInformation?.ownerId)),
                        ),
                    );
                    this.selectedRows.set([]);
                    this.closeDeleteConfirmationModal();
                    this.showStatus(
                        'success',
                        'Successfully Deleted',
                        `${ids.length} dealer(s) have been successfully deleted.`,
                    );
                },
                error: () => {
                    this.closeDeleteConfirmationModal();
                    this.showStatus(
                        'error',
                        'Bulk Delete Failed',
                        'Failed to delete the selected dealers. Please try again later.',
                    );
                },
            });
    }

    /**
     * Maps raw dealer data from the API to the UI table row format.
     * @param data - The array of dealer information from the API
     * @returns An array of mapped table rows
     */
    private mapDataToUI(data: ApiDealerInformation[]): ApiDealerTableRecord[] {
        return data.map((dealer: ApiDealerInformation) => ({
            id: dealer.clientInformation.ownerId,
            dealerAlias: dealer.clientInformation.alias ?? '',
            businessName: dealer.clientInformation.businessName ?? '',
            contactPerson: (dealer.clientInformation.metadata?.['contactPerson'] ||
                'N/A') as string,
            age: this.formatDealerAge(dealer.age),
            licenses: dealer.licenses,
            hosts: dealer.hosts,
            advertisers: dealer.advertisers,
            status:
                dealer.status.statusLabel.charAt(0).toUpperCase() +
                dealer.status.statusLabel.slice(1),
            clientInformation: dealer.clientInformation,
            riskStatus: dealer.riskStatus,
        }));
    }
}
