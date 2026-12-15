import { HttpErrorResponse } from '@angular/common/http';
import {
    AfterViewInit,
    ChangeDetectionStrategy,
    Component,
    computed,
    DestroyRef,
    effect,
    inject,
    OnInit,
    signal,
    TemplateRef,
    untracked,
    viewChild,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Router } from '@angular/router';
import { AuthService, ExportService, HostsService } from '@core';
import {
    ApiHostAnalytics,
    ApiHostLocation,
    ApiHostStats,
    HostFilterParams,
} from '@core/services/hosts/hosts.interfaces';
import { LegendItemConfig, MONTH_OPTIONS } from '@features/dashboard/constants/dashboard.constants';
import { SubNavbarService } from '@layouts/main-layout/components/sub-navbar/sub-navbar.service';
import {
    Button,
    DropdownOption,
    GraphComponent,
    GraphConfig,
    GraphDataPoint,
    GraphVariant,
    Skeleton,
} from '@ntv360/component-pantry';

import {
    DEFAULT_OUTLINE_BTN_CONFIG,
    HideForDealerDirective,
    NtvTableCellDirective,
    PaginationInfoComponent,
    StatsCardComponent,
    StatsData,
    TableComponent,
    TableToolbarButton,
    TableToolbarComponent,
} from '@shared';
import { HostFilterComponent } from '@shared/components/host-filter/host-filter.component';
import { LeaderboardComponent } from '@shared/components/leaderboard/leaderboard.component';
import { LeaderboardItem } from '@shared/components/leaderboard/leaderboard.interfaces';
import { ConfirmationModalComponent } from '@shared/components/modals/confirmation-modal/confirmation-modal.component';
import { ToastService } from '@shared/components/toast/toast.service';
import { SVG_ICONS } from '@shared/constants';
import { BaseQueryParams } from '@shared/interfaces';
import {
    buildSharedGraphConfig,
    buildWeekTrendStats,
    createStatItem,
    generateYearOptions,
    getExportData,
    getOldestYearFromData,
    truncateText,
    withLoading,
} from '@shared/utils';
import { catchError, EMPTY, forkJoin, map, of, timer } from 'rxjs';
import { EditHostModalComponent } from './components';
import {
    ANALYTICS_OPEN_DELAY_MS,
    DELETE_HOST_ERROR_COPY,
    DELETE_HOST_MIN_LOADING_MS,
    DELETE_HOST_MODAL_COPY,
    DELETE_HOST_SUCCESS_COPY,
    EMPTY_HOST_FILTERS,
    GRAPH_MONTH_KEYS,
    HOST_GRAPH_COLORS,
    HOST_GRAPH_SERIES,
    HOST_GRAPH_SKELETON_DEFAULT,
    HOST_GRAPH_SKELETON_MIN_BAR,
    HOST_GRAPH_Y_TICKS,
    HOST_SEARCH_FIELDS,
    HOST_STATUS_ACCENT_COLORS,
    HOST_STATUS_TAGS,
    HOSTS_COLUMNS,
    HOSTS_TABLE_MIN_VISIBLE_COLUMNS,
    TOP_HOSTS_LIMIT,
} from './constants';
import { HostGraphSkeletonColumn, TopHostEntry, UiHostTable } from './interface';
import { isApiErrorWithMessage, isHostGraphApexInstance } from './utils';

/**
 * Component for managing and displaying the list of hosts.
 * Handles host statistics, table display, filtering, analytics chart,
 * and navigation to host details.
 *
 * @example
 * <app-hosts></app-hosts>
 */
@Component({
    selector: 'app-hosts',
    imports: [
        ConfirmationModalComponent,
        StatsCardComponent,
        TableToolbarComponent,
        Button,
        HostFilterComponent,
        LeaderboardComponent,
        PaginationInfoComponent,
        EditHostModalComponent,
        TableComponent,
        GraphComponent,
        Skeleton,
        NtvTableCellDirective,
        HideForDealerDirective,
    ],
    templateUrl: './hosts.component.html',
    changeDetection: ChangeDetectionStrategy.Eager,
    styleUrl: './hosts.component.scss',
})
export class HostsComponent implements OnInit, AfterViewInit {
    /**
     * Inject sub-navbar service to programmatically project content into its view.
     */
    private subNavbarService = inject(SubNavbarService);

    /**
     * Injected export service for CSV export.
     */
    private exportService = inject(ExportService);

    /**
     * Injected hosts service for API operations.
     */
    private hostsService = inject(HostsService);

    /** Raises the error toast when a host delete fails. */
    private toastService = inject(ToastService);

    /**
     * Inject router for navigation.
     */
    private router = inject(Router);

    /**
     * Inject destroy ref to destroy subscriptions and trigger cancellation callbacks.
     */
    private destroyRef = inject(DestroyRef);

    /**
     * Content reference to project into the sub-navbar component.
     */
    protected subNavBarContent = viewChild<TemplateRef<void>>('subNavBarContent');

    /** Reference to the toolbar, so a refresh can empty its search box */
    private toolbar = viewChild(TableToolbarComponent);

    /** The analytics graph — only present once the panel has loaded its first data. */
    private hostGraph = viewChild(GraphComponent);

    /**
     * Patches the analytics graph's axes where `ntv-graph` exposes no input:
     * - y-axis forced to {@link HOST_GRAPH_Y_TICKS} ticks — it asks for 20 but also sets
     *   `forceNiceScale`, which ApexCharts rounds down to ~10;
     * - bar chart x-axis kept a true category axis — the pantry's `tickPlacement: 'on'` makes
     *   ApexCharts convert a vertical bar chart's categories to a numeric axis, which pads bars
     *   away from the ends and leaves a wide gap after the last month.
     *
     * @remarks
     * Its inner ng-apexcharts instance is public, so the axes are patched on every (re)created
     * chart — `chartInstance` emits a fresh instance each time a data or filter change rebuilds
     * it — and re-checked after every update, since the Line/Bar switch reuses the instance.
     * The x-axis is rebuilt from the pantry's own `chartOptions().xaxis` (real month labels):
     * the live config is already converted, so copying it would carry the numeric labels over.
     */
    private readonly applyGraphAxes = effect(() => {
        const graph = this.hostGraph();
        const instance = graph?.chart?.chartInstance();
        if (!graph || !instance || !isHostGraphApexInstance(instance)) return;

        untracked(() => {
            const apply = (): void => {
                const { chart, xaxis, yaxis } = instance.w.config;
                const ticksOff =
                    yaxis[0]?.tickAmount !== HOST_GRAPH_Y_TICKS ||
                    yaxis[0]?.forceNiceScale !== false;
                const barAxisOff =
                    chart.type === 'bar' &&
                    (xaxis.tickPlacement !== 'between' || xaxis.convertedCatToNumeric === true);
                if (!ticksOff && !barAxisOff) return;

                graph.chart.updateOptions(
                    {
                        ...(ticksOff && {
                            yaxis: {
                                ...yaxis[0],
                                tickAmount: HOST_GRAPH_Y_TICKS,
                                forceNiceScale: false,
                            },
                        }),
                        ...(barAxisOff && {
                            xaxis: {
                                ...graph.chartOptions().xaxis,
                                type: 'category',
                                tickPlacement: 'between',
                            },
                        }),
                    },
                    false,
                    false,
                );
            };

            // ng-apexcharts hands out the instance before its async first render finishes (which
            // would repaint the original axes), and the Line/Bar switch updates it in place — so
            // re-check after both. The early return stops the `updated` event looping.
            instance.addEventListener('mounted', apply);
            instance.addEventListener('updated', apply);
            apply();
        });
    });

    /**
     * Signal to track whether the analytics panel is visible.
     */
    protected showAnalytics = signal<boolean>(false);

    /**
     * Guards against re-fetching analytics data on subsequent toggles.
     */
    /** Tracks if the analytics have been lazily loaded. */
    protected analyticsLoaded = signal<boolean>(false);

    /**
     * Signal to track whether to show the switch host modal.
     */
    protected showSwitchModal = signal<boolean>(false);

    /**
     * Signal to track the 'Don't show this message again' checkbox state.
     */
    protected dontShowAgain = signal<boolean>(false);

    /**
     * Loading state for the host analytics chart.
     */
    protected isChartLoading = signal<boolean>(false);

    /**
     * Loading state for the top hosts list.
     */
    protected isTopHostsLoading = signal<boolean>(false);

    /**
     * Dynamic top hosts list fetched from the backend.
     * Ranked by total license count descending.
     */
    protected topHostsData = signal<TopHostEntry[]>([]);

    /** Top hosts shaped for the leaderboard. */
    protected topHostItems = computed<LeaderboardItem[]>(() =>
        this.topHostsData().map((host) => ({
            id: host.id,
            name: host.name,
            value: host.licenses,
            label: 'License(s)',
        })),
    );

    /** Current page for hosts list pagination. */
    protected page = signal<number>(1);

    /** Number of items per page for hosts list. */
    protected limit = signal<number>(10);

    /** Total count of hosts available on the server. */
    protected totalCount = signal<number>(0);

    /** Current search term for filtering hosts. */
    protected searchTerm = signal<string>('');

    /** Hosts filter selection currently applied to the table. */
    protected hostFilters = signal<HostFilterParams>(EMPTY_HOST_FILTERS);

    /** Hosts filter control, queried so its dropdown can feed the toolbar's active-filter chips row. */
    protected hostFilterRef = viewChild(HostFilterComponent);

    /** Signal tracking the selected year for filtered data. */
    private readonly selectedYear = signal<number | null>(null);

    /** Signal tracking the selected month index (0 = Jan â€¦ 11 = Dec). */
    private readonly selectedMonth = signal<number | null>(null);

    /** The oldest year for which data exists â€” drives the Year dropdown range. */
    private readonly oldestDataYear = signal<number>(new Date().getFullYear() - 4);

    /** All 12 calendar months for the Month dropdown. */
    private readonly MONTH_OPTIONS = MONTH_OPTIONS;

    /**
     * List of legend items for the chart.
     */
    private readonly legendItems: LegendItemConfig[] = [
        { label: 'Total Host', modifier: 'total' },
        { label: 'New Host', modifier: 'new' },
    ];

    /**
     * Dynamically built Year options: from `oldestDataYear` signal up to
     * the current calendar year, newest first.
     */
    private readonly yearOptions = computed(() => generateYearOptions(this.oldestDataYear()));

    /**
     * Reference to navbar icon constants.
     */
    protected icons = SVG_ICONS;

    /**
     * Current year â€” displayed in the chart subtitle.
     */
    private readonly currentYear = new Date().getFullYear();

    /**
     * Path to the SVG sprite file.
     */
    protected spritePath = 'assets/icons/icons-sprite.svg';

    /**
     * Table columns definition for the hosts data table.
     */
    protected hostsColumns = inject(AuthService).isDealerScoped()
        ? HOSTS_COLUMNS.filter((column) => column.field !== 'dealerName')
        : HOSTS_COLUMNS;

    /** Filter groups of the "Filter by" dropdown, cloned since the dropdown mutates them */

    /** Minimum checked entries in the hosts table's Column Visibility panel */
    protected readonly minVisibleColumns: number = HOSTS_TABLE_MIN_VISIBLE_COLUMNS;

    /**
     * Reactive signal containing the mapped host data displayed in the table.
     */
    protected hostsData = signal<UiHostTable[]>([]);

    /**
     * Signal to track the global loading state for the component and its child table.
     */
    protected isLoading = signal<boolean>(true);

    /**
     * Signal to track rows currently selected by the user in the table.
     */
    private selectedRows = signal<UiHostTable[]>([]);

    /**
     * Computed signal for the list of statistics cards to display at the top of the page.
     * Derived from the HOSTS_STATS constant and populated with real-time data.
     *
     * @returns {StatsData[]} Array of statistics card configurations.
     */
    protected statsData = signal<StatsData[]>([]);

    /**
     * Loading state for the statistics cards at the top of the page.
     */
    protected isStatsLoading = signal<boolean>(true);

    /** Whether showMore is clicked, controls the showing of table loading overlay. For better UX */
    protected showMoreLoading = signal<boolean>(false);

    /**
     * Host analytics in the graph's sparse `dataPoints` shape — month rows, plus week rows
     * when a month is selected. See {@link mapAnalyticsToDataPoints}.
     */
    private chartDataPoints = signal<GraphDataPoint[]>([]);

    /** Whether the graph has received data at least once — gates its first-load skeleton. */
    protected hasChartData = signal<boolean>(false);

    /** One y-axis label placeholder per graph tick (ticks + the zero line). */
    protected graphSkeletonTicks: readonly number[] = Array.from(
        { length: HOST_GRAPH_Y_TICKS + 1 },
        (_, index) => index,
    );

    /** Top Hosts skeleton rows — one per listed host, with varied name widths to mimic real names. */
    protected topHostsSkeletonRows: readonly string[] = Array.from(
        { length: TOP_HOSTS_LIMIT },
        (_, index) => ['70%', '55%', '80%', '60%', '45%'][index % 5],
    );

    /**
     * Graph skeleton columns shaped by the current data: one per month (or per week when a month
     * is selected), with Total/New Host bars scaled to the largest value. Falls back to
     * {@link HOST_GRAPH_SKELETON_DEFAULT} before any data exists.
     */
    protected graphSkeletonColumns = computed<readonly HostGraphSkeletonColumn[]>(() => {
        const weekly = this.selectedMonth() !== null;
        const [totalKey, newKey] = HOST_GRAPH_SERIES;
        const rows = this.chartDataPoints()
            .filter((point) => (typeof point.week === 'number') === weekly)
            .sort((a, b) => (a.month ?? 0) - (b.month ?? 0) || (a.week ?? 0) - (b.week ?? 0));

        if (rows.length === 0) return HOST_GRAPH_SKELETON_DEFAULT;

        const max = Math.max(1, ...rows.map((row) => Number(row[totalKey] ?? 0)));
        const toHeight = (value: number | undefined): number =>
            Math.max(HOST_GRAPH_SKELETON_MIN_BAR, Math.round((Number(value ?? 0) / max) * 100));

        return rows.map((row) => ({ total: toHeight(row[totalKey]), new: toHeight(row[newKey]) }));
    });

    /**
     * Configuration for the graph filter dropdowns.
     */
    private readonly graphFilterConfigs = computed(() => [
        {
            placeholder: 'Month',
            options: this.MONTH_OPTIONS,
            handler: (opt: DropdownOption | null) => this.onMonthChange(opt),
        },
        {
            placeholder: 'Year',
            options: this.yearOptions(),
            handler: (opt: DropdownOption | null) => this.onYearChange(opt),
        },
    ]);

    /**
     * Computed GraphConfig for the host analytics ntv-graph component.
     *
     * @remarks
     * Fed through `dataPoints` rather than `series`: in its month (weekly) view the graph
     * re-slices a flat `series` as if it were a whole year and draws its own week labels,
     * whereas `dataPoints` charts exactly the months — or weeks — the API returned.
     */
    protected readonly hostGraphConfig = computed<GraphConfig>(() => {
        const month = this.selectedMonth();
        const year = this.selectedYear();

        return {
            ...buildSharedGraphConfig({
                data: { cumulative: [], monthly: [], categories: [] },
                seriesNames: HOST_GRAPH_SERIES,
                variant: GraphVariant.LineWithFilterLegend,
                padding: { left: 0, right: 0 },
            }),
            series: [],
            categories: undefined,
            colors: HOST_GRAPH_COLORS,
            dataPoints: this.chartDataPoints(),
            // Mirrors the graph's own Month/Year dropdowns so its view survives a re-render
            selectedMonth: month !== null ? GRAPH_MONTH_KEYS[month] : undefined,
            selectedYear: year !== null ? String(year) : undefined,
            header: 'Host Analytics',
            subHeader: 'Performance Overview',
            size: 'large',
            // Fills the 465px analytics column instead of the `large` preset's fixed chart height
            customSize: { height: '100%' },
        };
    });

    /**
     * Initializes the component by fetching all hosts and setting up destruction logic.
     *
     * @returns {void}
     */
    public ngOnInit(): void {
        this.getAllHosts();
        this.loadHostStats();

        this.destroyRef.onDestroy(() => {
            this.subNavbarService.clearContent();
        });
    }

    /**
     * Projects the local action template into the shared sub-navbar component.
     * Runs after the view initializes and the TemplateRef is available.
     *
     * @returns {void}
     */
    public ngAfterViewInit(): void {
        if (this.subNavBarContent())
            Promise.resolve().then(() =>
                this.subNavbarService.setContent(this.subNavBarContent()!),
            );
    }

    /** Controls visibility of the Edit Host modal. */
    protected showEditModal = signal<boolean>(false);

    /** Full host record being edited; null while it loads. */
    protected editHost = signal<ApiHostLocation | null>(null);

    /** Id of the host awaiting delete confirmation — null while the confirmation is closed. */
    protected pendingDeleteHostId = signal<string | null>(null);

    /** Whether the delete request is in flight — spins the confirmation's Delete button. */
    protected isDeletingHost = signal<boolean>(false);

    /** Whether the "Delete Host & Contents?" confirmation is shown. */
    protected showDeleteHostModal = computed(() => this.pendingDeleteHostId() !== null);

    /** Copy for the delete confirmation. */
    protected deleteHostModalCopy = DELETE_HOST_MODAL_COPY;

    /** Whether the "Hosts has been deleted" success modal is shown. */
    protected showDeleteHostSuccessModal = signal<boolean>(false);

    /** Copy for the delete success modal. */
    protected deleteHostSuccessCopy = DELETE_HOST_SUCCESS_COPY;

    /** Maps a row's `status` to its leading rail colour. */
    protected hostStatusAccentColors = HOST_STATUS_ACCENT_COLORS;

    /** Legend shown beside the table title. */
    protected hostStatusTags = HOST_STATUS_TAGS;

    /** Toolbar buttons shown beside the search bar. */
    protected toolbarButtons: TableToolbarButton[] = [
        { buttonName: 'Export', icon: 'export', ...DEFAULT_OUTLINE_BTN_CONFIG },
    ];

    /**
     * Toggles the analytics panel visibility.
     * On the first open, lazily fetches analytics data from the backend once the panel has
     * finished opening, so the heavy graph render does not freeze the opening animation.
     *
     * @returns {void}
     */
    protected toggleAnalytics(): void {
        this.showAnalytics.update((v) => !v);

        if (this.showAnalytics() && !this.analyticsLoaded()) {
            this.analyticsLoaded.set(true);
            this.isChartLoading.set(true);
            this.isTopHostsLoading.set(true);

            timer(ANALYTICS_OPEN_DELAY_MS)
                .pipe(takeUntilDestroyed(this.destroyRef))
                .subscribe(() => {
                    this.loadOldestYear();
                    this.loadAnalyticsChart();
                    this.loadTopHosts();
                });
        }
    }

    /**
     * Handles month selection from the Month dropdown.
     * Passing `null` resets to full-year view.
     *
     * @param {DropdownOption | null} option - The selected month option.
     * @returns {void}
     */
    private onMonthChange(option: DropdownOption | null): void {
        const value = option !== null ? (option.value as number) : null;
        if (value === this.selectedMonth()) return;
        this.selectedMonth.set(value);
        this.loadAnalyticsChart();
    }

    /**
     * Updates the year filter for the growth chart.
     *
     * @param {DropdownOption | null} option - The selected year option.
     * @returns {void}
     */
    private onYearChange(option: DropdownOption | null): void {
        const value = Number(option?.value);
        if (!value || value === this.selectedYear()) return;
        this.selectedYear.set(value);
        this.loadAnalyticsChart();
    }

    /**
     * Handles filter changes emitted by the ntv-graph built-in filter controls.
     * Maps the graph's string-based month/year to the component's numeric signals.
     */
    protected onGraphFilterChange(event: {
        timeFrame?: string;
        month?: string;
        year?: string;
    }): void {
        const monthIndex = event.month ? GRAPH_MONTH_KEYS.indexOf(event.month) : -1;
        const newMonth = monthIndex >= 0 ? monthIndex : null;
        const newYear = Number(event.year);

        const monthChanged = newMonth !== this.selectedMonth();
        const yearChanged = newYear && newYear !== this.selectedYear();

        if (monthChanged) this.selectedMonth.set(newMonth);
        if (yearChanged) this.selectedYear.set(newYear);
        if (monthChanged || yearChanged) this.loadAnalyticsChart();
    }

    /**
     * Handles the 'Add Host Place' action by opening the create-host wizard in a new tab.
     *
     * @returns {void}
     */
    protected onAddHostPlace(): void {
        const url = this.router.serializeUrl(this.router.createUrlTree(['/hosts/create']));
        window.open(url, '_blank', 'noopener');
    }

    /**
     * Handles the (debounced) search box value and refetches from page 1, matched server-side
     * against {@link HOST_SEARCH_FIELDS}.
     *
     * @remarks
     * A leading `#` is dropped — the `#` is how users write a tag, not part of the stored value —
     * so "#coffee" still searches for "coffee" (tags themselves aren't searchable server-side yet).
     *
     * @param {string} term - The search string from the search input.
     * @returns {void}
     */
    protected onSearch(term: string): void {
        const normalized = term.trim().replace(/^#+/, '');
        if (normalized === this.searchTerm()) return;

        this.searchTerm.set(normalized);
        this.page.set(1);
        this.getAllHosts(false, true);
    }

    /**
     * Applies a new filter selection and refetches from page 1.
     *
     * @param filters - The selection emitted by the hosts filter, empty once every chip is cleared.
     */
    protected onHostFiltersChanged(filters: HostFilterParams): void {
        this.hostFilters.set(filters);
        this.selectedRows.set([]);
        this.page.set(1);
        this.getAllHosts(false, true);
    }

    /**
     * Table refresh: clears the search, selection and hosts cache, then reloads page 1 under the
     * overlay loader. Column visibility is kept.
     */
    protected onTableReset(): void {
        this.toolbar()?.clearSearch();
        this.searchTerm.set('');
        this.hostFilterRef()?.reset();
        this.hostFilters.set(EMPTY_HOST_FILTERS);
        this.selectedRows.set([]);
        this.hostsService.clearCache();
        this.page.set(1);
        this.getAllHosts(false, true);
    }

    /**
     * Handles the "Show More" request from the table by incrementing the page.
     *
     *
     * @returns {void}
     */
    protected onShowMore(): void {
        if (this.hostsData().length < this.totalCount()) {
            this.page.update((p) => p + 1);
            this.getAllHosts(true);
        }
    }

    /**
     * Handles the 'Continue' action from the switch host modal.
     * Redirects to the dashboard and optionally saves the skip preference.
     *
     * @returns {void}
     */
    protected onModalContinue(): void {
        if (this.dontShowAgain()) localStorage.setItem('skipHostSwitchConfirmation', 'true');
        this.showSwitchModal.set(false);
        this.router.navigate(['/dashboard']);
    }

    /**
     * Handles the 'Stay on Current' action from the switch host modal.
     * Closes the confirmation dialog without taking any further action.
     *
     * @returns {void}
     */
    protected onModalStay(): void {
        this.showSwitchModal.set(false);
    }

    /**
     * Handles global toolbar actions like exporting the entire table or selected rows to Excel.
     *
     * @param {string} action - The name of the action to perform (e.g., 'Export').
     * @returns {void}
     *
     * @example
     * this.onToolbarAction('Export');
     */
    protected onToolbarAction(action: string): void {
        if (action === 'Export') {
            const dataToExport = getExportData(this.selectedRows(), this.hostsData());
            this.exportService.exportToExcel(dataToExport, 'Hosts', this.hostsColumns);
        }
    }

    /**
     * Handles row-level action clicks for editing or deleting specific hosts.
     *
     * @param {Object} event - The action event payload.
     * @param {string} event.action - The name of the action (e.g., 'Edit').
     * @param {UiHostTable} event.row - The mapped data object for the target row.
     * @returns {void}
     */
    protected onActionClick(event: { action: string; row: UiHostTable }): void {
        if (event.action === 'edit') this.openEditModal(event.row.id);
        else if (event.action === 'delete') this.requestDeleteHost(event.row.id);
    }

    /**
     * Opens the "Delete Host & Contents?" confirmation for a host — from its row Delete action
     * or the Edit Host modal's Delete Host button.
     *
     * @param hostId - The host location id to delete.
     */
    private requestDeleteHost(hostId: string): void {
        this.pendingDeleteHostId.set(hostId);
    }

    /** Closes the delete confirmation without deleting anything — ignored while a delete runs. */
    protected cancelDeleteHost(): void {
        if (this.isDeletingHost()) return;
        this.pendingDeleteHostId.set(null);
    }

    /**
     * Deletes the pending host via `DELETE /api/hosts/:id`, then closes the confirmation (and the
     * Edit Host modal, when the request came from there) and refreshes the table, stats cards and
     * — once loaded — the analytics panel, and shows the success modal.
     *
     * @remarks
     * The Delete button's spinner is held for at least {@link DELETE_HOST_MIN_LOADING_MS} so a
     * fast response can't flash it away unseen. A failure keeps the confirmation open and raises
     * an error toast with the API's message, so it is never silent.
     *
     * @returns {void}
     */
    protected confirmDeleteHost(): void {
        const hostId = this.pendingDeleteHostId();
        if (!hostId || this.isDeletingHost()) return;

        forkJoin([this.hostsService.delete(hostId), timer(DELETE_HOST_MIN_LOADING_MS)])
            .pipe(withLoading(this.isDeletingHost), takeUntilDestroyed(this.destroyRef))
            .subscribe({
                next: () => {
                    this.pendingDeleteHostId.set(null);
                    this.closeEditModal();
                    this.showDeleteHostSuccessModal.set(true);
                    this.refreshAfterHostDelete();
                },
                error: (error: unknown) => {
                    const apiMessage =
                        error instanceof HttpErrorResponse && isApiErrorWithMessage(error.error)
                            ? error.error.message
                            : DELETE_HOST_ERROR_COPY.fallbackMessage;
                    this.toastService.error(apiMessage, DELETE_HOST_ERROR_COPY.title);
                },
            });
    }

    /**
     * Reloads everything a deleted host appears in: the table from page 1, the stats cards, and
     * the analytics graph and Top Hosts when the panel has been opened.
     *
     * @private
     * @returns {void}
     */
    private refreshAfterHostDelete(): void {
        this.page.set(1);
        this.getAllHosts();
        this.loadHostStats();

        if (this.analyticsLoaded()) {
            this.loadAnalyticsChart();
            this.loadTopHosts();
        }
    }

    /** Closes the "Host has been deleted" success modal. */
    protected closeDeleteHostSuccessModal(): void {
        this.showDeleteHostSuccessModal.set(false);
    }

    /** Opens the delete confirmation for the host loaded in the Edit Host modal. */
    protected onEditModalDelete(): void {
        const hostId = this.editHost()?.hostLocationId;
        if (hostId) this.requestDeleteHost(hostId);
    }

    /**
     * Opens the Edit Host modal and loads the full host record behind the row.
     *
     * @param hostId - The host location id of the clicked row.
     */
    private openEditModal(hostId: string): void {
        this.editHost.set(null);
        this.showEditModal.set(true);

        this.hostsService
            .getHostById(hostId)
            .pipe(
                catchError(() => of(null)),
                takeUntilDestroyed(this.destroyRef),
            )
            .subscribe((host) => this.editHost.set(host));
    }

    /** Closes the Edit Host modal. */
    protected closeEditModal(): void {
        this.showEditModal.set(false);
        this.editHost.set(null);
    }

    /**
     * @protected
     * @description Closes the Edit Host modal and swaps the saved host into its table row in place.
     * @param host - The host the update returned
     */
    protected onHostUpdated(host: ApiHostLocation): void {
        this.closeEditModal();
        this.hostsData.update((rows) =>
            rows.map((row) =>
                row.id === host.hostLocationId ? this.mappedHostsData([host])[0] : row,
            ),
        );
        this.loadHostStats();
        if (this.analyticsLoaded()) this.loadTopHosts();
    }

    /**
     * Handles user clicks on specific table cells.
     * Redirects to the dealer profile if the 'dealerName' is clicked, or to host details otherwise.
     *
     * @param {Object} event - Detailed cell click event information.
     * @param {string} event.field - The property name of the clicked cell.
     * @param {UiHostTable[keyof UiHostTable]} event.value - The raw value inside the cell.
     * @param {UiHostTable} event.row - The full data object for the clicked row.
     * @returns {void}
     */
    protected onCellClick(event: {
        field: string;
        value: UiHostTable[keyof UiHostTable];
        row: UiHostTable;
    }): void {
        if (event.field === 'dealerName' && event.row.dealerId) {
            const url = `/dealers/${event.row.dealerId}`;
            window.open(url, '_blank');
            return;
        }

        if (event.row.id) {
            const url = `/hosts/${event.row.id}`;
            window.open(url, '_blank');
        }
    }

    /**
     * Opens the single host page of the clicked Top Hosts entry in a new tab.
     *
     * @param {string | number} id - Id of the clicked Top Hosts entry.
     * @returns {void}
     */
    protected onTopHostClick(id: string | number): void {
        window.open(`/hosts/${id}`, '_blank');
    }

    /**
     * Updates the reactive selection signal whenever the user checks/unchecks table rows.
     *
     * @param {UiHostTable[]} selectedRows - Array of currently selected mapped host rows.
     * @returns {void}
     */
    protected onSelectionChange(selectedRows: UiHostTable[]): void {
        this.selectedRows.set(selectedRows);
    }

    /**
     * Maps hosts stats response to ui stats card
     * @param stats api hosts stats data
     */
    private mapHostsStatsToUi(stats: ApiHostStats): void {
        const mappedStats: StatsData[] = [
            createStatItem({
                title: 'Total Hosts',
                description: 'All registered Hosts',
                iconKey: this.icons.mapOutline,
                iconColor: '#3ADB30',
                bgColor: 'rgba(58, 219, 48, 0.12)',
                total: stats.totalHosts.overall.toString(),
                stats: [
                    {
                        label: 'Active',
                        value: stats.activeHosts.overall.toString(),
                        colorClass: 'text-success-main',
                    },
                    {
                        label: 'Inactive',
                        value: stats.inactiveHosts.overall.toString(),
                        colorClass: 'text-danger-main',
                    },
                ],
            }),
            createStatItem({
                title: 'New Host Registered',
                description: 'Weekly Host registration comparison',
                iconKey: this.icons.mapOutline,
                iconColor: '#095AF3',
                bgColor: 'rgba(9, 90, 243, 0.12)',
                total: stats.totalHosts.thisWeek.toString(),
                stats: buildWeekTrendStats({
                    label: 'This Week',
                    current: stats.totalHosts.thisWeek,
                    previous: stats.totalHosts.lastWeek,
                }),
            }),
            createStatItem({
                title: 'Last Week',
                description: 'Compared to two weeks ago',
                iconKey: this.icons.mapOutline,
                iconColor: '#E73535',
                bgColor: 'rgba(231, 53, 53, 0.12)',
                total: stats.totalHosts.lastWeek.toString(),
                stats: buildWeekTrendStats({
                    label: 'Last Week',
                    current: stats.totalHosts.lastWeek,
                    previous: stats.totalHosts.twoWeeksAgo,
                    weeksAgo: 1,
                }),
            }),
        ];

        this.statsData.set(mappedStats);
    }

    /** ======================================= API Calls ================================ */

    /**
     * Fetches one page of hosts for the table. Each row already carries its `dealerName`,
     * `totalLicenses` and `timezoneName`, so no follow-up lookups are needed.
     *
     * @param {boolean} [isLoadMore=false] - If true, appends new data to existing hostsData instead of replacing.
     * @param {boolean} [isSearching=false] - Optional, defaults to `false`, controls which loading spinner to use, either the overlay or the whole table loading
     * @returns {void}
     */
    private getAllHosts(isLoadMore = false, isSearching = false): void {
        const loadingRef = isLoadMore || isSearching ? this.showMoreLoading : this.isLoading;
        const filters = this.hostFilters();
        const query: BaseQueryParams = {
            page: this.page(),
            limit: this.limit(),
            ...(this.searchTerm() && {
                search: this.searchTerm(),
                searchFields: HOST_SEARCH_FIELDS.join(','),
            }),
            fields: [
                'hostLocationId',
                'hostLocationName',
                'ownerId',
                'dealerName',
                'addressLine1',
                'city',
                'state',
                'zip',
                'timezoneName',
                'totalLicenses',
                'statusId',
            ],
        };

        this.hostsService
            .getAll(query, filters)
            .pipe(
                withLoading(loadingRef),
                catchError(() => EMPTY),
                takeUntilDestroyed(this.destroyRef),
            )
            .subscribe({
                next: (response) => {
                    const newData = this.mappedHostsData(response.data);

                    if (isLoadMore) this.hostsData.update((current) => [...current, ...newData]);
                    else this.hostsData.set(newData);

                    this.totalCount.set(response.meta.pagination.totalCount);
                },
            });
    }

    /**
     * Fetches host growth from `GET /api/hosts/analytics` for the selected year — or, with a
     * month selected, that month's weekly breakdown — and maps it into the chart's
     * total-host and new-host series.
     *
     * @private
     * @returns {void}
     */
    private loadAnalyticsChart(): void {
        const year = this.selectedYear() ?? new Date().getFullYear();
        const month = this.selectedMonth();

        this.hostsService
            .getAnalytics(month !== null ? { year, month: month + 1 } : { year })
            .pipe(
                withLoading(this.isChartLoading),
                catchError(() => EMPTY),
                takeUntilDestroyed(this.destroyRef),
            )
            .subscribe({
                next: (res) => {
                    this.chartDataPoints.set(this.mapAnalyticsToDataPoints(res));
                    this.hasChartData.set(true);
                },
            });
    }

    /**
     * Flattens a `GET /api/hosts/analytics` response into the graph's `dataPoints` rows: one
     * per month, plus one per week of that month when the API includes a `week` breakdown.
     *
     * @remarks
     * The graph charts only the rows present — the yearly view stops at the last month
     * returned (no empty Nov/Dec), and the month view draws exactly the weeks returned.
     *
     * @private
     * @param response - The analytics payload.
     * @returns Month rows and week rows keyed by the series names in {@link HOST_GRAPH_SERIES}.
     */
    private mapAnalyticsToDataPoints(response: ApiHostAnalytics): GraphDataPoint[] {
        const [totalKey, newKey] = HOST_GRAPH_SERIES;

        return (response?.dataPoints ?? []).flatMap((point) => [
            { month: point.month, [totalKey]: point.totalHost ?? 0, [newKey]: point.newHost ?? 0 },
            ...Object.entries(point.week ?? {}).map(([week, counts]) => ({
                month: point.month,
                week: Number(week),
                [totalKey]: counts.totalHost ?? 0,
                [newKey]: counts.newHost ?? 0,
            })),
        ]);
    }

    /**
     * Fetches host statistics from the dedicated stats endpoint.
     * For now, just logs the results.
     */
    private loadHostStats(): void {
        this.hostsService
            .getStats()
            .pipe(
                catchError(() => EMPTY),
                withLoading(this.isStatsLoading),
                takeUntilDestroyed(this.destroyRef),
            )
            .subscribe({
                next: (res) => {
                    this.mapHostsStatsToUi(res.data);
                },
            });
    }

    /**
     * Fetches the oldest year with data for the active dataset.
     * Used to populate the year dropdown range.
     *
     * @private
     * @returns {void}
     */
    private loadOldestYear(): void {
        this.hostsService
            .getAll({
                limit: 1,
                sortBy: 'createdAt',
                sortOrder: 'asc',
            })
            .pipe(
                map((response) => getOldestYearFromData(response.data)),
                catchError(() => EMPTY),
                takeUntilDestroyed(this.destroyRef),
            )
            .subscribe({
                next: (year) => this.oldestDataYear.set(year),
            });
    }

    /**
     * Fetches the Top 10 hosts ranked by license count from
     * `GET /api/hosts?sortBy=totalLicenses&sortOrder=DESC`.
     *
     * @private
     * @returns {void}
     */
    private loadTopHosts(): void {
        this.hostsService
            .getTopHosts(TOP_HOSTS_LIMIT)
            .pipe(
                withLoading(this.isTopHostsLoading),
                catchError(() => EMPTY),
                takeUntilDestroyed(this.destroyRef),
            )
            .subscribe({
                next: (res) => {
                    this.topHostsData.set(
                        res.data.map((host, i) => ({
                            id: host.hostLocationId,
                            rank: i + 1,
                            name: host.hostLocationName || host.hostLocationId,
                            licenses: host.totalLicenses ?? 0,
                        })),
                    );
                },
            });
    }

    /**
     * Maps the host data to a format that can be displayed in the table.
     *
     * @param {ApiHostLocation[]} data - Array of raw host objects from the API.
     * @returns {UiHostTable[]} Array of UI-consumable host records.
     *
     * @example
     * const tableData = this.mappedHostsData(response.data);
     */
    private mappedHostsData(data: ApiHostLocation[]): UiHostTable[] {
        return data.map((host) => ({
            id: host.hostLocationId ?? '',
            hostName: host.hostLocationName ?? '',
            dealerName: host.dealerName || 'none for now',
            dealerId: host.ownerId,
            address: host.addressLine1 ?? '',
            city: host?.city ?? '',
            state: host?.state ?? '',
            postalCode: host.zip ?? '',
            // Shown exactly as the API returns it — no fallback or formatting
            timezone: host.timezoneName ?? '',
            totalLicenses: host.totalLicenses ?? 0,
            status: host.statusId === 1 ? 'active' : 'inactive',
        }));
    }

    /**
     * Reference to shared truncateText utility for use in templates.
     */
    protected truncateText = truncateText;
}
