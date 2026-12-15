/** Angular imports */
import { DatePipe, isPlatformBrowser } from '@angular/common';
import {
    ChangeDetectionStrategy,
    Component,
    computed,
    DestroyRef,
    effect,
    inject,
    OnInit,
    PLATFORM_ID,
    signal,
    untracked,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Router } from '@angular/router';
import { catchError, EMPTY, map, of, Subscription } from 'rxjs';

/** Core imports */
import {
    ApiGetAllResponse,
    AuthService,
    DashboardService,
    DealerService,
    HostsService,
    LicensesService,
    MediaLibraryService,
    UsersService,
} from '@core';

/** Component imports */
import {
    DetailViewType,
    DropdownOption,
    FilterEvent,
    MonthKey,
    Skeleton,
} from '@ntv360/component-pantry';
import { EmptyComponent } from '@shared/components';

/** Local imports */
import { ActivityLogsService } from '@core/services/activity-logs/activity-logs.service';
import {
    ApiDashboardGlobal,
    ApiDashboardGraph,
    ApiDashboardRaspi,
    ApiDashboardTopDealer,
    DashboardGraphType,
} from '@core/services/dashboard/dashboard.interfaces';
import { PlayerMetric } from '@core/services/licenses/licenses.interfaces';
import { mapActivityFeedRowToUi } from '@features/activity-logs/utils/activity-logs.util';
import {
    DashboardChartData,
    DashboardDatasetKey,
    DashboardInstallationBar,
    DashboardKpiCard,
    DashboardLicenseMetrics,
    DashboardMonthPhase,
    DashboardPiSegment,
    DashboardRecentActivity,
    DashboardRoleBar,
    DashboardStatCard,
    DashboardTopDealer,
    DashboardUserTraits,
} from '@features/dashboard/interfaces/dashboard.interfaces';
import { SVG_ICONS } from '@shared/constants';
import { StatsData } from '@shared/interfaces';
import {
    formatDateLong,
    formatDateTime,
    generateYearOptions,
    getWeekRange,
    Logger,
    withLoading,
} from '@shared/utils';
import { AdminGrowthChartComponent, DealerOverviewComponent } from './components';
import {
    ACTIVITY_ICON_BY_ACTION,
    ACTIVITY_TONE_BY_ACTION,
    CHART_TYPE_OPTIONS,
    DashboardChartType,
    GRAPH_LEGEND_ITEMS,
    INSTALLATION_MONTH_OFFSETS,
    INSTALLATION_PHASE_LABELS,
    KPI_CARD_PRESENTATION,
    LICENSE_METRIC_CONFIGS,
    MONTH_KEYS,
    MONTH_OPTIONS,
    PI_VERSION_COLORS,
    RECENT_ACTIVITY_LIMIT,
    STAT_CARD_ICON_COLOR,
    STAT_CARDS_CONFIG,
    StatCardConfig,
    TOP_DEALERS_LIMIT,
} from './constants/dashboard.constants';
import { buildCountAxis, formatShare } from './utils/chart-scale.util';
import { buildPiGaugeArcs, PI_GAUGE_TRACK } from './utils/pi-gauge.util';

@Component({
    selector: 'app-dashboard',
    imports: [
        AdminGrowthChartComponent,
        DatePipe,
        DealerOverviewComponent,
        EmptyComponent,
        Skeleton,
    ],
    templateUrl: './dashboard.component.html',
    styleUrl: './dashboard.component.scss',
    changeDetection: ChangeDetectionStrategy.Eager,
    standalone: true,
})
export class DashboardComponent implements OnInit {
    //-----------------Private Services-----------------//
    /** Service for reading the authenticated user traits. */
    private readonly authService = inject(AuthService);

    /** Service for managing dashboard statistics and data via global endpoint. */
    private readonly dashboardService = inject(DashboardService);

    /** Service for managing host location data, providing methods to fetch and cache site information. */
    private readonly hostsService = inject(HostsService);

    /** Service for managing dealer and advertiser accounts, handling hierarchies and client assignments. */
    private readonly dealerService = inject(DealerService);

    /** Service for managing licenses, device hardware metadata, and installation status. */
    private readonly licensesService = inject(LicensesService);

    /** Service for managing media assets/content used by the dashboard overview. */
    private readonly assetService = inject(MediaLibraryService);

    /** Service for managing system users, roles, and administrative permissions. */
    private readonly usersService = inject(UsersService);

    /** Service for reading the activity feed shown in Recent Activity. */
    private readonly activityLogsService = inject(ActivityLogsService);

    /** In-app navigation to the single-dealer page from the Top Dealers card. */
    private readonly router = inject(Router);

    /**
     * The earliest year available in the backend records for the selected dataset.
     * Drives the dynamic range of the Year selection dropdown.
     */
    public readonly oldestDataYear = signal<number>(new Date().getFullYear() - 4);

    /**
     * Logged-in user traits, reactive so that an active dealer-impersonation
     * session (driven by `AuthService.userTraits()`) instantly flips the
     * dashboard to the dealer variant without remounting the component.
     */
    private readonly currentUserTraits = computed<DashboardUserTraits | null>(
        () => this.authService.userTraits() as DashboardUserTraits | null,
    );

    /** Whether the session's role has resolved; `isDealerScoped` reads true until it does. */
    protected readonly isRoleReady = computed<boolean>(() => this.authService.isRoleReady());

    /** Whether the session sees the dealer overview instead of this dashboard. */
    protected readonly isDealerScoped = computed<boolean>(() => this.authService.isDealerScoped());

    /** True when the current session is an admin or super admin account. */
    protected readonly isAdminAccount = computed(() =>
        this.isAdminTraits(this.currentUserTraits()),
    );

    //-----------------Private/Protected Signals and Declarations-----------------//
    /**
     * Managed reference for automatic RxJS subscription cleanup.
     * Utilized by `takeUntilDestroyed` to prevent memory leaks in the dashboard.
     */
    private readonly destroyRef = inject(DestroyRef);

    /** Identifier for the current execution platform (e.g., 'browser' or 'server'). */
    private readonly platformId = inject(PLATFORM_ID);

    /** Boolean flag indicating if the component is currently executing in a browser environment. */
    protected readonly isBrowser = isPlatformBrowser(this.platformId);

    /** Responsive breakpoint that matches the dashboard SCSS breakpoint. */
    private readonly responsiveBreakpoint = '(max-width: 1520px), (max-height: 860px)';

    /** Cached media query used to sync shell overflow with responsive state. */
    private responsiveMediaQuery: MediaQueryList | null = null;

    /**
     * Reactive signal holding the raw total counts for each primary dataset.
     * Updated via `loadOverview` and used by `statsData` to populate card totals.
     */
    private readonly overviewTotals = signal<Record<DashboardDatasetKey, number> | null>(null);

    /** Signal holding the total dashboard response for complex data mapping (like users/contents distribution). */
    private readonly dashboardGlobalData = signal<ApiDashboardGlobal | null>(null);

    /**
     * Signal holding the currently selected year filter for the dashboard data.
     * Initialized to the current year and affects all time-series aggregations.
     */
    public readonly selectedYear = signal<number | null>(null);

    /**
     * Reactive signal holding server-computed week stats for each primary dataset.
     */
    private readonly overviewStats = signal<Record<
        DashboardDatasetKey,
        { thisWeek: number; lastWeek: number }
    > | null>(null);

    /** Uploaded content items shown in the second bottom card. */
    public readonly uploadedContentItems = signal<Array<{ title: string; createdAtLabel: string }>>(
        [],
    );

    /**
     * Reactive signal holding raw version distribution of Raspberry Pi devices.
     * Consumed by the `donutChartConfig` computed for visualization.
     */
    public readonly piVersions = signal<Array<{ label: string; total: number }>>([]);

    /**
     * Loading state for the top-level overview cards and the recent activity feed.
     * True when `getOverview()` is in flight.
     */
    protected readonly isOverviewLoading = signal<boolean>(false);

    /**
     * Signal holding the processed series and categories for the `ntv-graph` component.
     * Initialized with empty structures and populated via the reactive filter stream.
     */
    public readonly chartData = signal<DashboardChartData>({
        categories: [],
        cumulative: [],
        monthly: [],
        totalActive: 0,
    });

    /**
     * Loading state for the primary growth chart.
     * True when `getChartData()` is in flight.
     */
    protected readonly isChartLoading = signal<boolean>(false);

    /**
     * Loading state for the primary growth chart.
     * True when `getChartData()` is in flight.
     */
    protected readonly isUploadedContentsLoading = signal<boolean>(false);

    /**
     * Loading state for the User Distribution card.
     */
    protected readonly isUsersDistLoading = signal<boolean>(false);

    /**
     * Pre-aggregated license summary returned by the BFF `/api/dashboard/license-summary` endpoint.
     * Replaces the old `rawLicenses` bulk download — contains only the computed results needed by the UI.
     */
    private readonly licenseSummary = signal<{
        piVersions: Array<{ label: string; total: number }>;
        topDealers: Array<{ name: string; percentage: number }>;
        licenseMetrics: DashboardLicenseMetrics;
        totalCount: number;
    } | null>(null);

    /**
     * Loading state for the Licenses-based cards (Pi Versions, Top Dealers).
     */
    protected readonly isLicensesLoading = signal<boolean>(false);

    /**
     * Loading state for the secondary summary cards at the bottom of the page.
     * True when `getPiVersions`, `getTopDealers`, etc., are being fetched.
     */
    protected readonly isExtraCardsLoading = signal<boolean>(false);

    /** Top dealers ranked by their share of all active licenses. */
    public readonly topDealers = signal<DashboardTopDealer[]>([]);

    /** Loading state for the Top Dealers card. */
    protected readonly isTopDealersLoading = signal<boolean>(false);

    /**
     * Signal tracking the detailed view type for the graph (Weekly vs Daily).
     * Defaults to 'weekly'. Only relevant when a specific month is selected.
     */
    public readonly selectedViewType = signal<DetailViewType>('weekly');

    //-----------------Public Signals and Declarations-----------------//
    /**
     * Boolean signal reflecting the global loading status of license-related operations.
     * Used by the UI to disable interactions or show loading spinners during background syncs.
     */
    public readonly isLoading = signal<boolean>(true);

    /** The current system date, refreshed on component init and used as a base for relative time calculations. */
    public readonly today = new Date();

    /** Managed subscription for graph data to cancel previous netcalls when statcards are clicked rapidly*/
    private graphDataSub?: Subscription;

    /** Subtitle text for the recent activity card, showing the current week range. */
    public readonly recentActivityWeekRangeLabel = computed((): string => {
        const { start, end } = getWeekRange(0, this.today);

        return `From ${formatDateLong(start)} to ${formatDateLong(end)}`;
    });

    /**
     * Signal tracking the currently active dataset for the growth chart and header statistics.
     * Defaults to 'hosts'. Impacted by clicks on the upper statistics cards.
     */
    public readonly selectedDataset = signal<DashboardDatasetKey>('hosts');

    /**
     * Signal tracking the visual presentation style of the primary growth chart.
     * Can be 'line' (standard growth) or 'bar' (comparative growth periods).
     */
    public readonly selectedChartType = signal<DashboardChartType | null>(null);

    /**
     * Signal holding the selected month index (0-indexed: 0 = Jan, 11 = Dec).
     * If null, the chart displays data for the entire selected year.
     * If -1, indicates the "Months" placeholder is active.
     */
    public readonly selectedMonth = signal<number | null>(null);

    /** Reference to the shared SVG icon identifier constants used across the dashboard template. */
    public readonly icons = SVG_ICONS;

    /** Static collection of legend indicators mapping chart series colors to their semantic meanings. */
    public readonly legendItems = GRAPH_LEGEND_ITEMS;

    /** Static configuration collection defining the various license status metrics (Online, Offline, etc.). */
    public readonly licenseMetricConfigs = LICENSE_METRIC_CONFIGS;

    /** The absolute path string for the main SVG icon sprite asset. */
    public readonly spritePath = 'assets/icons/icons-sprite.svg';

    /** Standard collection of month names and indices for use in the Month dropdown. */
    public readonly MONTH_OPTIONS = MONTH_OPTIONS;

    /** Total players across all Raspberry Pi versions. */
    protected readonly piTotal = computed<number>(() =>
        this.piVersions().reduce((sum, version) => sum + version.total, 0),
    );

    /** Path of the empty gauge behind the Raspberry Pi segments. */
    protected readonly piTrack = PI_GAUGE_TRACK;

    /** Gauge segments and tiles, one per Raspberry Pi version. */
    protected readonly piSegments = computed<DashboardPiSegment[]>(() => {
        const versions = this.piVersions();
        const total = this.piTotal();
        const arcs = buildPiGaugeArcs(versions.map((version) => version.total));

        return versions.map((version, index) => ({
            label: version.label,
            total: version.total.toLocaleString(),
            percent: formatShare(version.total, total),
            color: PI_VERSION_COLORS[index % PI_VERSION_COLORS.length],
            arc: arcs[index],
        }));
    });

    /** Position of the Raspberry Pi version being hovered or focused. */
    protected readonly activePiIndex = signal<number | null>(null);

    /** The Raspberry Pi version shown in the middle of the gauge, if any. */
    protected readonly activePiSegment = computed<DashboardPiSegment | null>(() => {
        const index = this.activePiIndex();

        return index === null ? null : (this.piSegments()[index] ?? null);
    });

    /** Total and monthly bars of the installations card. */
    protected readonly installations = computed(() => {
        const data = this.dashboardGlobalData()?.installations;
        const series = new Map(data?.monthly?.map((entry) => [entry.month, entry.count]));
        const knownCounts: Record<number, number> = {
            [-1]: data?.lastMonth ?? 0,
            0: data?.thisMonth ?? 0,
            1: data?.nextMonth ?? 0,
        };

        const months = INSTALLATION_MONTH_OFFSETS.flatMap((offset) => {
            const date = new Date(this.today.getFullYear(), this.today.getMonth() + offset, 1);
            const key = `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
            const count = series.get(key) ?? knownCounts[offset];
            const phase: DashboardMonthPhase = offset < 0 ? 'past' : offset ? 'next' : 'now';

            return count === undefined ? [] : [{ date, count, phase }];
        });
        const largest = Math.max(1, ...months.map((month) => month.count));

        return {
            total: (data?.overall ?? 0).toLocaleString(),
            months: months.map(({ date, count, phase }): DashboardInstallationBar => ({
                label: date.toLocaleString('en-US', { month: 'short' }),
                period: date.toLocaleString('en-US', { month: 'short', year: 'numeric' }),
                status: INSTALLATION_PHASE_LABELS[phase],
                value: count.toLocaleString(),
                phase,
                height: `${((count / largest) * 100).toFixed(1)}%`,
            })),
        };
    });

    /** Total and per-role bars of the users card. */
    protected readonly usersByRole = computed(() => {
        const users = this.dashboardGlobalData()?.users;
        const roles = [
            { label: 'Dealers', value: users?.dealer?.overall ?? 0 },
            { label: 'Super Admins', value: users?.superAdmin?.overall ?? 0 },
            { label: 'Dealer Admins', value: users?.dealerAdmin?.overall ?? 0 },
            { label: 'Sub-Dealers', value: users?.subDealer?.overall ?? 0 },
        ];
        const total = users?.all?.overall ?? 0;
        const axis = buildCountAxis(Math.max(0, ...roles.map((role) => role.value)));

        return {
            total: total.toLocaleString(),
            roles: roles.map((role): DashboardRoleBar => ({
                label: role.label,
                value: role.value.toLocaleString(),
                share: formatShare(role.value, total),
                width: `${((role.value / axis.max) * 100).toFixed(1)}%`,
            })),
            ticks: axis.ticks,
        };
    });

    /** Collection of chart presentation options for the Switch Graph dropdown. */
    public readonly CHART_TYPE_OPTIONS = CHART_TYPE_OPTIONS;

    //-----------------Computed Signals-----------------//
    /**
     * Derives a structured array of statistics card data from server-side totals and
     * pre-computed weekly stats.
     *
     * @returns {StatsData[]} Compiled list of stat card objects for the template.
     */
    public readonly statsData = computed<DashboardStatCard[]>(() => {
        const totals = this.overviewTotals();
        const statsMap = this.overviewStats();

        const selected = this.selectedDataset();

        return STAT_CARDS_CONFIG.map((config: StatCardConfig) => {
            const total = totals ? totals[config.datasetKey] || 0 : 0;
            const weeklyStats = statsMap?.[config.datasetKey] ?? { thisWeek: 0, lastWeek: 0 };

            return this.createStatCard(
                config.datasetKey,
                config.title,
                total,
                weeklyStats.thisWeek,
                weeklyStats.lastWeek,
                config.iconKey,
                selected === config.datasetKey ? 'dark' : 'light',
                config.customColor,
            );
        });
    });

    /**
     * Detailed breakdown for license-specific statuses (Online, Offline, Pending, etc.).
     * Reads pre-aggregated metrics from the BFF summary — instant, no local looping.
     *
     * @returns {DashboardLicenseMetrics | null} Raw metric counts for the dashboard header.
     */
    public readonly licenseMetrics = computed<DashboardLicenseMetrics | null>(() => {
        return this.licenseSummary()?.licenseMetrics ?? null;
    });

    /**
     * Computed list of license metrics with their current values.
     * Re-calculates whenever the licenseMetrics data or selection changes.
     *
     * @returns {Array<LicenseMetricConfig & { value: number }>} Normalized collection of metrics for the legend display.
     */
    public readonly licenseMetricItems = computed(() => {
        const metrics = this.licenseMetrics();
        if (!metrics) return [];

        return this.licenseMetricConfigs.map((cfg) => ({
            ...cfg,
            value: metrics[cfg.key] || 0,
        }));
    });

    /**
     * Dynamically built Year options: from `oldestDataYear` signal up to
     * the current calendar year, newest first.
     */
    public readonly yearOptions = computed<DropdownOption[]>(() => [
        ...generateYearOptions(this.oldestDataYear()),
    ]);

    /** KPI cards shown above the chart; the selected one drives the chart. */
    protected readonly kpiCards = computed<DashboardKpiCard[]>(() =>
        this.statsData().map((card) => {
            const thisWeek = Number(card.stats?.[0]?.value ?? 0);
            const lastWeek = Number(card.stats?.[1]?.value ?? 0);

            return {
                ...KPI_CARD_PRESENTATION[card.datasetKey],
                datasetKey: card.datasetKey,
                title: card.title,
                total: Number(card.total ?? 0).toLocaleString(),
                thisWeek,
                lastWeek,
                thisWeekDelta: `${thisWeek >= lastWeek ? '+' : ''}${thisWeek - lastWeek}`,
                isRising: thisWeek >= lastWeek,
                isSelected: card.datasetKey === this.selectedDataset(),
            };
        }),
    );

    /** Year the chart is showing. */
    protected readonly chartYear = computed<number>(
        () => this.selectedYear() ?? this.today.getFullYear(),
    );

    /** Chart title for the selected dataset, e.g. `Host Growth`. */
    protected readonly chartTitle = computed<string>(() => {
        const noun = this.selectedDataset().replace(/s$/, '');
        return `${noun.charAt(0).toUpperCase()}${noun.slice(1)} Growth`;
    });

    /** Chart description for the selected dataset and period. */
    protected readonly chartDescription = computed<string>(() => {
        const dataset = this.selectedDataset();
        const noun = `${dataset.charAt(0).toUpperCase()}${dataset.slice(1)}`;
        const month = this.selectedMonth();
        const period =
            month === null
                ? `per month in ${this.chartYear()}`
                : `per week in ${MONTH_OPTIONS[month + 1].label} ${this.chartYear()}`;

        return `${noun} gained and lost ${period}`;
    });

    /** Latest entries of the activity feed. */
    protected readonly recentActivity = signal<DashboardRecentActivity[]>([]);

    /** Loading state for the Recent Activity card. */
    protected readonly isActivityLoading = signal<boolean>(false);

    public readonly welcomeGreeting = computed<string>(() => {
        const traits = this.currentUserTraits();
        if (!traits?.data) return 'Welcome!';

        const clientType = traits.data.clientTypeName || 'Admin';
        const firstName = traits.data.firstName || 'User';
        return `Welcome ${clientType} ${firstName}!`;
    });

    /**
     * Display name for the current user, used as the uploader/actor label
     * on each Recent Activity row (rows are filtered to the current user).
     */
    public readonly currentUserName = computed<string>(() => {
        const data = this.currentUserTraits()?.data;
        if (!data) return '';
        return (
            [data.firstName, data.lastName].filter(Boolean).join(' ') ||
            data.userName ||
            data.emailAddress ||
            ''
        );
    });

    constructor() {
        effect(() => {
            if (!this.isRoleReady() || this.isDealerScoped()) return;
            untracked(() => this.refreshData());
        });
    }

    public ngOnInit(): void {
        this.syncShellOverflowWithLayout();
    }

    /**
     * Handles filter change events from the ntv-graph component.
     * Updates the dashboard signals which in turn triggers a data reload.
     *
     * @param event The filter event containing selected year and month.
     */
    public onGraphFilterChange(event: FilterEvent): void {
        if (event.year) {
            if (event.year === 'default') {
                this.selectedYear.set(null);
            } else {
                this.selectedYear.set(parseInt(event.year));
            }
        }

        if (event.month) {
            if (event.month === 'default') {
                this.selectedMonth.set(null);
            } else {
                const monthIdx = MONTH_KEYS.indexOf(event.month as MonthKey);
                if (monthIdx !== -1) {
                    this.selectedMonth.set(monthIdx);
                }
            }
        }

        if (event.viewType) {
            this.selectedViewType.set(event.viewType);
        }

        this.loadGraphData();
    }

    /** Keeps the shell overflow state aligned with the dashboard's responsive breakpoint. */
    private syncShellOverflowWithLayout(): void {
        if (!this.isBrowser) {
            return;
        }

        this.responsiveMediaQuery = window.matchMedia(this.responsiveBreakpoint);
    }

    /**
     * Triggers a global refresh of cached data by clearing internal service caches.
     * Reloads all dashboard metrics via the reactive stream to ensure 100% data freshness.
     *
     * @returns {void}
     */
    public refreshData(): void {
        this.licensesService.clearCache();
        this.hostsService.clearCache();
        this.dealerService.clearCache();
        this.usersService.clearCache();

        this.overviewTotals.set(null);
        this.overviewStats.set(null);
        this.piVersions.set([]);
        this.uploadedContentItems.set([]);

        this.loadOverview();
        this.loadExtraCards();
        this.loadRaspiVersions();
        this.loadGraphData();
        this.loadTopDealers();
        this.loadRecentActivity();
    }

    /**
     * Parallelizes the retrieval of secondary data cards.
     * Computes role-based user distribution and initial license metrics concurrently
     * to reduce perceived dashboard latency.
     *
     * @private
     * @returns {void}
     */
    private loadExtraCards(): void {
        this.loadUploadedContents();
        this.loadRaspiVersions();
    }

    /**
     * Loads the latest uploaded content titles from the media library API.
     * Only the title field is needed for the dashboard list.
     */
    private loadUploadedContents(): void {
        const query = {
            page: 1,
            limit: 10,
            sortBy: 'createdAt',
            sortOrder: 'desc' as const,
            fields: ['title', 'createdAt'],
        };

        this.assetService
            .getContents(query)
            .pipe(
                withLoading(this.isUploadedContentsLoading),
                map((response) =>
                    response.data.map((item) => ({
                        title: item.title,
                        createdAtLabel: item.createdAt ? formatDateTime(item.createdAt) : '',
                    })),
                ),
                catchError((error: unknown) => {
                    Logger.error('DashboardComponent', 'Error loading uploaded contents:', error);
                    return EMPTY;
                }),
                takeUntilDestroyed(this.destroyRef),
            )
            .subscribe({
                next: (items) => this.uploadedContentItems.set(items),
            });
    }

    /**
     * @private
     * @description Maps `/api/dashboard/raspi` payload into donut chart segments
     * @param response - API response with `data[]` of `{ model, count }`
     * @returns Donut chart rows sorted by count descending
     */
    private mapRaspiResponse(response: ApiDashboardRaspi): Array<{ label: string; total: number }> {
        return (response.data ?? [])
            .map((item) => {
                let label = (item.model ?? 'Unknown').trim();
                if (!label || label.toLowerCase() === 'unknown') {
                    label = 'Unknown Model';
                }
                const total = Number(item.count);
                return { label, total: Number.isFinite(total) ? total : 0 };
            })
            .filter((item) => item.total > 0)
            .sort((a, b) => b.total - a.total);
    }

    /**
     * Handles interaction with the statistics overview cards.
     * Switches the active dataset displayed in the growth chart and header.
     *
     * @param {number} idx - The numerical index of the clicked statistic card.
     * @returns {void}
     */
    public onStatClick(key: DashboardDatasetKey): void {
        this.selectedDataset.set(key);
        this.loadGraphData();
    }

    /**
     * Opens the selected dealer's single-dealer page (Licenses tab by default).
     *
     * @param dealerId - Dealer owner id from the Top Dealers row, or null when the API omits it.
     */
    public onTopDealerClick(dealerId: string | null): void {
        if (!dealerId) return;
        void this.router.navigate(['/dealers', dealerId]);
    }

    /**
     * Maps the ranked API rows into Top Dealers card rows, keeping the API order.
     *
     * @param dealers - Ranked rows from `GET /api/dashboard/top-dealers`.
     * @returns The top {@link TOP_DEALERS_LIMIT} dealers.
     */
    private mapTopDealers(dealers: ApiDashboardTopDealer[]): DashboardTopDealer[] {
        return dealers.slice(0, TOP_DEALERS_LIMIT).map((dealer) => ({
            dealerId: dealer.dealerId ?? null,
            name: dealer.dealerName || '—',
            activeLicenses: dealer.activeLicenseCount ?? 0,
            share: (dealer.percentage ?? 0) / 100,
        }));
    }

    /** Short month labels for the growth chart x-axis. */
    private readonly graphMonthLabels = [
        'Jan',
        'Feb',
        'Mar',
        'Apr',
        'May',
        'Jun',
        'Jul',
        'Aug',
        'Sep',
        'Oct',
        'Nov',
        'Dec',
    ];

    /** Week labels for the growth chart x-axis when a specific month is selected. */
    private readonly graphWeekLabels = ['Week 1', 'Week 2', 'Week 3', 'Week 4', 'Week 5'];

    /**
     * Type guard narrowing a dataset key to the four graph-capable entity types.
     *
     * @param key - The dataset key to test.
     * @returns `true` when the key maps to a `/api/dashboard/graph` type.
     */
    private isGraphType(key: DashboardDatasetKey): key is DashboardGraphType {
        return key === 'hosts' || key === 'dealers' || key === 'advertisers' || key === 'licenses';
    }

    /**
     * Maps a `/api/dashboard/graph` payload into the `<ntv-graph>` data shape.
     *
     * @remarks
     * Unwraps a `{ data }` envelope when present.
     * - **Yearly view**: `dataPoints` is an array of `{ month, growth, downturn }` objects
     *   projected onto a fixed 12-month series.
     * - **Monthly view**: `dataPoints` is a keyed object `{ '1': { growth, downturn }, ... }`
     *   representing weeks within the selected month, projected onto 4 weeks.
     *
     * @param response - Raw graph response (optionally `{ data }`-wrapped).
     * @param isMonthView - Whether a specific month is selected (weekly breakdown).
     * @returns Chart data with the appropriate series.
     */
    private mapGraphResponse(
        response: ApiDashboardGraph,
        isMonthView: boolean,
    ): DashboardChartData {
        const graph = (response as unknown as { data?: ApiDashboardGraph })?.data ?? response;

        if (isMonthView) {
            // Monthly view: backend returns an array with a single point containing a `week` object
            const monthPoint = graph?.dataPoints?.[0];
            const weekData = monthPoint?.week ?? {};
            const growth = new Array(5).fill(0);
            const downturn = new Array(5).fill(0);

            for (const [weekKey, values] of Object.entries(weekData)) {
                const index = parseInt(weekKey, 10) - 1;
                if (index >= 0 && index < 5) {
                    growth[index] = values?.growth ?? 0;
                    downturn[index] = values?.downturn ?? 0;
                }
            }

            return {
                categories: this.graphWeekLabels,
                cumulative: growth,
                monthly: downturn,
                totalActive: graph?.active ?? 0,
            };
        }

        // Yearly view: backend returns array of { month, growth, downturn }
        const points = graph?.dataPoints ?? [];
        const growth = new Array(12).fill(0);
        const downturn = new Array(12).fill(0);
        points.forEach((point) => {
            const index = point.month - 1;
            if (index >= 0 && index < 12) {
                growth[index] = point.growth ?? 0;
                downturn[index] = point.downturn ?? 0;
            }
        });

        return {
            categories: this.graphMonthLabels,
            cumulative: growth,
            monthly: downturn,
            totalActive: graph?.active ?? 0,
        };
    }

    /**
     * Factory utility to construct a standardized `StatsData` object for the dashboard template.
     * Simplifies the mapping from raw API counts to UI-ready card models.
     *
     * @private
     * @param {string} title - Descriptive label for the statistic card.
     * @param {number} total - Overall cumulative count across all time periods.
     * @param {number} thisWeek - Total records created in the current calendar week.
     * @param {number} lastWeek - Total records created in the previous calendar week.
     * @param {string} iconKey - Semantic key for the SVG icon to display.
     * @param {'dark' | 'light'} [variant='light'] - Visual theme determining text/bg contrast.
     * @param {Object} [customColor] - Optional manual color overrides for the card icon.
     * @returns {StatsData} Structured object optimized for the `ntv-stat-card` interface.
     */
    private createStatCard(
        datasetKey: DashboardDatasetKey,
        title: string,
        total: number,
        thisWeek: number,
        lastWeek: number,
        iconKey: string,
        variant: 'dark' | 'light' = 'light',
        customColor?: { iconColor: string; bgColor: string },
    ): DashboardStatCard {
        return {
            datasetKey,
            title,
            description: '',
            iconKey,
            variant,
            customColor,
            total: `${total}`,
            stats: [
                { label: 'This Week', value: `${thisWeek}`, colorClass: 'text-accent-main' },
                { label: 'Last Week', value: `${lastWeek}`, colorClass: 'text-accent-main' },
            ],
        };
    }

    /**
     * Builds an empty paginated response for non-admin roles that should skip
     * dealer/user fetches in the recent-activity stream.
     */
    private createEmptyPage<T>(): ApiGetAllResponse<T> {
        return {
            data: [],
            meta: {
                timestamp: new Date().toISOString(),
                statusCode: 200,
                pagination: {
                    totalCount: 0,
                    page: 1,
                    limit: 10,
                    totalPages: 0,
                    hasNextPage: false,
                    hasPreviousPage: false,
                },
            },
        };
    }

    /**
     * Normalizes the auth role into a binary admin/non-admin flag.
     */
    private isAdminTraits(traits: DashboardUserTraits | null): boolean {
        const roleCode = traits?.data?.roleCode?.toLowerCase() ?? '';
        const roleName = traits?.data?.roleName?.toLowerCase() ?? '';
        const clientTypeName = traits?.data?.clientTypeName?.toLowerCase() ?? '';

        return [roleCode, roleName, clientTypeName].some(
            (value) => value === 'admin' || value === 'super_admin' || value === 'super admin',
        );
    }

    /** ===================================== API Calls ============================================ */

    /**
     * Loads the overview statistics for the dashboard using the global endpoint.
     * Also calls licensesService.getStats() to get player UI and Server version info.
     *
     * @private
     * @returns {void}
     */
    private loadOverview(): void {
        const isAdmin = this.isAdminAccount();

        this.dashboardService
            .getGlobal()
            .pipe(
                map((global) => this.mapApiOverviewDataToUi(global, isAdmin)),
                withLoading(this.isOverviewLoading),
                catchError((error: unknown) => {
                    Logger.error('DashboardComponent', 'Error loading overview data:', error);
                    return EMPTY;
                }),
                takeUntilDestroyed(this.destroyRef),
            )
            .subscribe({
                next: ({ globalData, totals, stats }) => {
                    this.dashboardGlobalData.set(globalData);
                    this.overviewTotals.set(totals);
                    this.overviewStats.set(stats);
                },
            });
    }

    /**
     * Fetches graph data for the selected dataset, month, and year, then feeds it
     * into {@link chartData} for `<ntv-graph>`.
     *
     * @remarks
     * Driven by stats-card clicks and graph filter (year/month) changes. No-op for
     * dataset keys without a graph endpoint (users/assets).
     *
     * @returns {void}
     */
    private loadGraphData(): void {
        const type = this.selectedDataset();
        if (!this.isGraphType(type)) return;

        const now = new Date();
        const year = this.selectedYear() ?? now.getFullYear();
        const selectedMonth = this.selectedMonth();
        const isMonthView = selectedMonth !== null;
        const month = isMonthView ? selectedMonth + 1 : undefined;

        if (this.graphDataSub) {
            this.graphDataSub.unsubscribe();
        }
        this.graphDataSub = this.dashboardService
            .getGraph({ type, ...(month !== undefined && { month }), year })
            .pipe(
                withLoading(this.isChartLoading),
                map((response) => this.mapGraphResponse(response, isMonthView)),
                catchError((error: unknown) => {
                    Logger.error('DashboardComponent', 'Error loading graph data:', error);
                    return of<DashboardChartData>({
                        categories: isMonthView ? this.graphWeekLabels : this.graphMonthLabels,
                        cumulative: [],
                        monthly: [],
                        totalActive: 0,
                    });
                }),
                takeUntilDestroyed(this.destroyRef),
            )
            .subscribe((res) => this.chartData.set(res));
    }

    /** Opens the full Activity Logs page. */
    protected onViewActivityLogs(): void {
        void this.router.navigate(['/activity-logs']);
    }

    /** Loads the latest activity feed entries. Admin-only; other roles keep an empty list. */
    private loadRecentActivity(): void {
        if (!this.isAdminAccount()) {
            this.recentActivity.set([]);
            return;
        }

        this.activityLogsService
            .getFeed({ limit: RECENT_ACTIVITY_LIMIT })
            .pipe(
                withLoading(this.isActivityLoading),
                map((page) =>
                    page.data.map((row): DashboardRecentActivity => {
                        const entry = mapActivityFeedRowToUi(row);
                        return {
                            id: entry.id,
                            text: entry.activityTarget,
                            meta: `${entry.user} · ${entry.dateTime}`,
                            icon: ACTIVITY_ICON_BY_ACTION[entry.action] ?? SVG_ICONS.activity,
                            tone: ACTIVITY_TONE_BY_ACTION[entry.action] ?? 'teal',
                        };
                    }),
                ),
                catchError((error: unknown) => {
                    Logger.error('DashboardComponent', 'Error loading recent activity:', error);
                    return of<DashboardRecentActivity[]>([]);
                }),
                takeUntilDestroyed(this.destroyRef),
            )
            .subscribe((items) => this.recentActivity.set(items));
    }

    /**
     * Loads Raspberry Pi version distribution for the donut chart.
     *
     * @private
     * @returns {void}
     */
    private loadRaspiVersions(): void {
        this.isLicensesLoading.set(true);

        this.dashboardService
            .getRaspi()
            .pipe(
                map((response) => this.mapRaspiResponse(response)),
                catchError((error: unknown) => {
                    Logger.error('DashboardComponent', 'Error loading Raspberry Pi data:', error);
                    return of([]);
                }),
                takeUntilDestroyed(this.destroyRef),
            )
            .subscribe({
                next: (items) => {
                    this.piVersions.set(items);
                    this.isLicensesLoading.set(false);
                },
                error: () => this.isLicensesLoading.set(false),
            });
    }

    /**
     * Loads the ranked dealers for the Top Dealers card.
     *
     * @remarks
     * Ranking is done by `GET /api/dashboard/top-dealers`. Admin-only; other roles keep an empty list.
     *
     * @returns {void}
     */
    private loadTopDealers(): void {
        if (!this.isAdminAccount()) {
            this.topDealers.set([]);
            return;
        }

        this.dashboardService
            .getTopDealers()
            .pipe(
                withLoading(this.isTopDealersLoading),
                map((dealers) => this.mapTopDealers(dealers)),
                catchError((error: unknown) => {
                    Logger.error('DashboardComponent', 'Error loading top dealers:', error);
                    return of<DashboardTopDealer[]>([]);
                }),
                takeUntilDestroyed(this.destroyRef),
            )
            .subscribe((dealers) => this.topDealers.set(dealers));
    }

    /**
     * Maps the raw global API response into distinct UI-ready segments for the overview cards.
     *
     * @param global - The raw API response from the dashboard global endpoint.
     * @param isAdmin - Boolean flag indicating if the current user has admin privileges.
     * @returns An object containing the structured global data, dataset totals, and weekly stats.
     */
    private mapApiOverviewDataToUi(
        global: ApiDashboardGlobal,
        isAdmin: boolean,
    ): {
        globalData: ApiDashboardGlobal & {
            player: {
                playerServer: PlayerMetric;
                playerUi: PlayerMetric;
            };
        };
        totals: Record<DashboardDatasetKey, number>;
        stats: Record<DashboardDatasetKey, { thisWeek: number; lastWeek: number }>;
    } {
        const globalPayload = global as unknown as {
            data: ApiDashboardGlobal & {
                player: {
                    playerServer: PlayerMetric;
                    playerUi: PlayerMetric;
                };
            };
        };

        const getStats = (thisWeek = 0, lastWeek = 0) => ({ thisWeek, lastWeek });
        const emptyStats = getStats();

        const data = globalPayload.data;
        const { dealers, licenses, users, contents, hosts, advertisers } = data;

        // Admin users see all stats, non-admin users only see licenses and assets
        const totals: Record<DashboardDatasetKey, number> = {
            hosts: isAdmin ? (hosts?.totalHosts.overall ?? 0) : 0,
            dealers: isAdmin ? (dealers.totalDealers?.overall ?? 0) : 0,
            advertisers: isAdmin ? (advertisers?.totalAdvertisers?.overall ?? 0) : 0,
            licenses: licenses.totalLicenses?.overall ?? 0,
            users: isAdmin ? (users.all?.overall ?? 0) : 0,
            assets: contents.totalContents?.overall ?? 0,
        };

        const stats: Record<DashboardDatasetKey, { thisWeek: number; lastWeek: number }> = {
            hosts: isAdmin
                ? getStats(hosts?.totalHosts?.thisWeek, hosts?.totalHosts?.lastWeek)
                : emptyStats,
            dealers: isAdmin
                ? getStats(dealers.totalDealers?.thisWeek, dealers.totalDealers?.lastWeek)
                : emptyStats,
            advertisers: isAdmin
                ? getStats(
                      advertisers?.totalAdvertisers?.thisWeek,
                      advertisers?.totalAdvertisers?.lastWeek,
                  )
                : emptyStats,
            licenses: getStats(licenses.totalLicenses?.thisWeek, licenses.totalLicenses?.lastWeek),
            users: isAdmin ? getStats(users.all?.thisWeek, users.all?.lastWeek) : emptyStats,
            assets: getStats(contents.totalContents?.thisWeek, contents.totalContents?.lastWeek),
        };

        return {
            globalData: data,
            totals,
            stats,
        };
    }
}
