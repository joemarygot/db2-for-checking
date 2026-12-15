/** Angular Imports */
import {
    Component,
    computed,
    DestroyRef,
    inject,
    OnDestroy,
    OnInit,
    signal,
    viewChild,
} from '@angular/core';
import { rxResource, takeUntilDestroyed, toObservable } from '@angular/core/rxjs-interop';
import { catchError, EMPTY } from 'rxjs';

/** Third Party Imports */
import { Button, DropdownOption } from '@ntv360/component-pantry';

/** Core Imports */
import {
    ActivityLogFilters,
    ActivityLogsService,
    ApiActivityKpi,
    ApiActivityLogMeta,
    ExportService,
} from '@core';
import { SubNavbarService } from '@layouts/main-layout/components';

/** Shared Imports */
import {
    ConfirmationModalComponent,
    DropdownComponent,
    FilterDropdownComponent,
    FilterOption,
    NtvTableCellDirective,
    PaginationInfoComponent,
    StatsCardComponent,
    StatsData,
    TableComponent,
    TableToolbarButton,
    TableToolbarComponent,
} from '@shared';
import { SEARCH_MIN_LENGTH, SVG_ICONS, SVG_SPRITE_PATH } from '@shared/constants';
import { TableColumn } from '@shared/interfaces';
import { withLoading } from '@shared/utils';

/** Feature Imports */
import { formatActivityTimestamp } from '@features/dealers/components/dealer-activity-tab/dealer-activity-tab.utils';

/** Local Imports */
import {
    ACTIVITY_LOGS_ACTION_MODIFIERS,
    ACTIVITY_LOGS_COLUMNS,
    ACTIVITY_LOGS_EXPORT_FILE_NAME,
    ACTIVITY_LOGS_NO_CHANGES,
    ACTIVITY_LOGS_PAGE_SIZE,
    ACTIVITY_LOGS_ROLE_MODIFIERS,
    ACTIVITY_LOGS_SEARCH_PLACEHOLDER,
    ACTIVITY_LOGS_TABLE_TITLE,
    ACTIVITY_LOGS_TIMEFRAMES,
    EMPTY_ACTIVITY_KPI,
} from './constants/activity-logs.constants';
import {
    ActivityLogDetailField,
    ActivityTimeframe,
    UiActivityLog,
} from './interfaces/activity-logs.interfaces';
import {
    buildActivityFilterOptions,
    mapActivityFeedRowToUi,
    mapActivityKpiToStats,
    resolveActivityFilterSelection,
    resolveActivityTimeRange,
} from './utils/activity-logs.util';

@Component({
    selector: 'app-activity-logs',
    standalone: true,
    imports: [
        Button,
        ConfirmationModalComponent,
        DropdownComponent,
        FilterDropdownComponent,
        NtvTableCellDirective,
        PaginationInfoComponent,
        StatsCardComponent,
        TableComponent,
        TableToolbarComponent,
    ],
    templateUrl: './activity-logs.component.html',
    styleUrl: './activity-logs.component.scss',
})
export class ActivityLogsComponent implements OnInit, OnDestroy {
    /** Activity logs API service */
    private activityLogsService = inject(ActivityLogsService);

    /** Sub-navbar service, used to hide its date */
    private subNavbarService = inject(SubNavbarService);

    /** Saves the exported file */
    private exportService = inject(ExportService);

    /** Teardown reference for subscriptions */
    private destroyRef = inject(DestroyRef);

    /** Icon key lookup */
    public icons: typeof SVG_ICONS = SVG_ICONS;

    /** Path to the SVG sprite */
    public spritePath: string = SVG_SPRITE_PATH;

    /** Table column definitions */
    public columns: TableColumn[] = ACTIVITY_LOGS_COLUMNS;

    /** Search placeholder */
    public searchPlaceholder: string = ACTIVITY_LOGS_SEARCH_PLACEHOLDER;

    /** Title of the activity table */
    public tableTitle: string = ACTIVITY_LOGS_TABLE_TITLE;

    /** Activity table, read for its skeleton state */
    private table = viewChild(TableComponent);

    /** Whether the table shows its skeleton, which also hides the table's own title row */
    public isTableSkeleton = computed<boolean>(() => this.table()?.showSkeleton() ?? true);

    /** Placeholder when an activity has no field changes */
    public noChangesText: string = ACTIVITY_LOGS_NO_CHANGES;

    /** Timeframe dropdown options */
    public timeframeOptions: DropdownOption[] = ACTIVITY_LOGS_TIMEFRAMES.map(
        ({ label, value }) => ({
            label,
            value,
        }),
    );

    /** Timeframe dropdown placeholder */
    public timeframePlaceholder: string = ACTIVITY_LOGS_TIMEFRAMES[0].label;

    /** KPI totals for the stats cards */
    private kpiResource = rxResource<ApiActivityKpi, unknown>({
        stream: () => this.activityLogsService.getKpi(),
    });

    /** Stats cards; zeros until the totals load or when the request fails */
    public statsData = computed<StatsData[]>(() =>
        mapActivityKpiToStats(
            this.kpiResource.hasValue() ? this.kpiResource.value() : EMPTY_ACTIVITY_KPI,
        ),
    );

    /** Whether the stats cards are loading */
    public isStatsLoading = computed<boolean>(() => this.kpiResource.isLoading());

    /** Supported filter values */
    private metaResource = rxResource<ApiActivityLogMeta, unknown>({
        stream: () => this.activityLogsService.getMeta(),
    });

    /** Filter by sections, rebuilt once the supported values load */
    public filterOptions = computed<FilterOption[]>(() =>
        buildActivityFilterOptions(
            this.metaResource.hasValue() ? this.metaResource.value() : undefined,
        ),
    );

    /** Search term sent to the API */
    public searchTerm = signal<string>('');

    /** Selected timeframe */
    public timeframe = signal<ActivityTimeframe>('all');

    /** Selected module, empty for all */
    public moduleFilter = signal<string>('');

    /** Selected action, empty for all */
    public actionFilter = signal<string>('');

    /** Filters shared by the feed and the export */
    public filters = computed<ActivityLogFilters>(() => ({
        ...resolveActivityTimeRange(
            ACTIVITY_LOGS_TIMEFRAMES.find((option) => option.value === this.timeframe()),
        ),
        search: this.searchTerm() || undefined,
        module: this.moduleFilter() || undefined,
        action: this.actionFilter() || undefined,
        sort: 'desc',
    }));

    /** Cursor of the page to load, null for the first page */
    private cursor = signal<string | null>(null);

    /** Increment to reload from the first page */
    private refreshTrigger = signal<number>(0);

    /** Whether the in-flight request appends to the loaded rows */
    private isLoadMore: boolean = false;

    /** Rows loaded so far */
    public rows = signal<UiActivityLog[]>([]);

    /** Cursor of the next page, null on the last page */
    public nextCursor = signal<string | null>(null);

    /** Total matching activities from the API, null when it sends none */
    private totalCount = signal<number | null>(null);

    /**
     * Y in "Showing X of Y items", which also drives Show More; without an API total it is the
     * loaded rows plus one page while a cursor remains, until the feed returns a total.
     */
    public displayTotal = computed<number>(
        () =>
            this.totalCount() ??
            this.rows().length + (this.nextCursor() ? ACTIVITY_LOGS_PAGE_SIZE : 0),
    );

    /** Whether the first page is loading */
    public isLoading = signal<boolean>(true);

    /** Whether a filter, refresh or Show More request is in flight */
    public isPageLoading = signal<boolean>(false);

    /** Id of the expanded row, null when all are collapsed */
    public expandedId = signal<string | null>(null);

    /** Whether the export is in flight */
    public isExporting = signal<boolean>(false);

    /** Whether the export failure prompt is open */
    public showExportErrorModal = signal<boolean>(false);

    /** Toolbar buttons */
    public toolbarButtons = computed<TableToolbarButton[]>(() => [
        { buttonName: 'Export', icon: 'export', disabled: this.isExporting() },
    ]);

    constructor() {
        this.initFeedStream();
    }

    /** Hides the sub-navbar date */
    public ngOnInit(): void {
        this.subNavbarService.setHideDate(true);
    }

    /** Restores the sub-navbar date for the next page */
    public ngOnDestroy(): void {
        this.subNavbarService.setHideDate(false);
    }

    /**
     * Applies a search; terms under the minimum length clear it.
     *
     * @param term - Debounced search string.
     */
    public onSearch(term: string): void {
        const trimmed = term.trim();
        const next = trimmed.length >= SEARCH_MIN_LENGTH ? trimmed : '';
        if (next === this.searchTerm()) return;

        this.resetPaging();
        this.searchTerm.set(next);
    }

    /**
     * Applies the selected timeframe.
     *
     * @param option - Selected option, or null when cleared.
     */
    public onTimeframeChange(option: DropdownOption | null): void {
        const next = (option?.value as ActivityTimeframe | undefined) ?? 'all';
        if (next === this.timeframe()) return;

        this.resetPaging();
        this.timeframe.set(next);
    }

    /**
     * Applies the checked Module and Action options; "All" clears a section.
     *
     * @param groups - Sections with a checked option.
     */
    public onFilterChange(groups: FilterOption[]): void {
        const { module: nextModule, action: nextAction } = resolveActivityFilterSelection(groups);
        if (nextModule === this.moduleFilter() && nextAction === this.actionFilter()) return;

        this.resetPaging();
        this.moduleFilter.set(nextModule);
        this.actionFilter.set(nextAction);
    }

    /** Reloads the feed from the first page and refreshes the KPI totals */
    public onRefresh(): void {
        this.resetPaging();
        this.refreshTrigger.update((count) => count + 1);
        this.kpiResource.reload();
    }

    /** Loads the next page and appends it */
    public onShowMore(): void {
        const next = this.nextCursor();
        if (!next || this.isPageLoading()) return;

        this.isLoadMore = true;
        this.isPageLoading.set(true);
        this.cursor.set(next);
    }

    /**
     * Handles toolbar button clicks.
     *
     * @param action - Clicked button name.
     */
    public onToolbarAction(action: string): void {
        if (action === 'Export') this.onExport();
    }

    /** Downloads the filtered feed as XLSX */
    public onExport(): void {
        this.showExportErrorModal.set(false);
        this.activityLogsService
            .exportFeed(this.filters())
            .pipe(
                withLoading(this.isExporting),
                catchError(() => {
                    this.showExportErrorModal.set(true);
                    return EMPTY;
                }),
                takeUntilDestroyed(this.destroyRef),
            )
            .subscribe({
                next: (response) =>
                    this.exportService.saveAttachment(response, ACTIVITY_LOGS_EXPORT_FILE_NAME),
            });
    }

    /** Closes the export failure prompt */
    public closeExportErrorModal(): void {
        this.showExportErrorModal.set(false);
    }

    /**
     * Expands the clicked row, or collapses it when already open.
     *
     * @param id - Row id emitted by the table chevron.
     */
    public toggleRow(id: unknown): void {
        const rowId = String(id);
        this.expandedId.update((current) => (current === rowId ? null : rowId));
    }

    /**
     * Resolves the role badge modifier class.
     *
     * @param role - Role label.
     * @returns BEM modifier class.
     */
    public roleClass(role: string): string {
        return `activity-logs__tag--${ACTIVITY_LOGS_ROLE_MODIFIERS[role] ?? 'default'}`;
    }

    /**
     * Resolves the action badge modifier class.
     *
     * @param action - Action label.
     * @returns BEM modifier class.
     */
    public actionClass(action: string): string {
        return `activity-logs__tag--${ACTIVITY_LOGS_ACTION_MODIFIERS[action] ?? 'default'}`;
    }

    /**
     * Builds the Event section of an expanded row.
     *
     * @param row - Activity row.
     * @returns Label and value pairs.
     */
    public eventFields(row: UiActivityLog): ActivityLogDetailField[] {
        const { logId, module, target } = row.details;
        return [
            { label: 'Log ID', value: logId },
            { label: 'Timestamp', value: formatActivityTimestamp(row.createdAt) },
            { label: 'Module', value: module },
            { label: 'Target', value: target },
        ];
    }

    /**
     * Builds the Session section of an expanded row.
     *
     * @param row - Activity row.
     * @returns Label and value pairs.
     */
    public sessionFields(row: UiActivityLog): ActivityLogDetailField[] {
        const { ipAddress, device } = row.details;
        return [
            { label: 'User', value: row.user },
            { label: 'Role', value: row.role },
            { label: 'IP Address', value: ipAddress },
            { label: 'Device', value: device },
        ];
    }

    /** Starts the next request from the first page and collapses any open row */
    private resetPaging(): void {
        this.isLoadMore = false;
        this.isPageLoading.set(true);
        this.expandedId.set(null);
        this.cursor.set(null);
    }

    /** Subscribes to the feed stream that fills the table */
    private initFeedStream(): void {
        this.activityLogsService
            .getFeedStream({
                filters$: toObservable(this.filters),
                cursor$: toObservable(this.cursor),
                refreshTrigger$: toObservable(this.refreshTrigger),
                limit: ACTIVITY_LOGS_PAGE_SIZE,
            })
            .pipe(takeUntilDestroyed(this.destroyRef))
            .subscribe((page) => {
                const mapped = page.data.map((row) => mapActivityFeedRowToUi(row));
                this.rows.update((rows) => (this.isLoadMore ? [...rows, ...mapped] : mapped));
                this.nextCursor.set(
                    page.meta?.nextCursor ?? page.meta?.pagination?.nextCursor ?? null,
                );
                this.totalCount.set(
                    page.meta?.pagination?.totalCount ?? page.meta?.totalCount ?? null,
                );
                this.isLoadMore = false;
                this.isPageLoading.set(false);
                this.isLoading.set(false);
            });
    }
}
