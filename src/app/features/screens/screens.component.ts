/** Angular Imports */
import {
    AfterViewInit,
    Component,
    computed,
    DestroyRef,
    inject,
    OnDestroy,
    signal,
    TemplateRef,
    viewChild,
} from '@angular/core';
import { rxResource, takeUntilDestroyed, toObservable } from '@angular/core/rxjs-interop';
import { Router } from '@angular/router';

/** Third Party Imports */
import { Button } from '@ntv360/component-pantry';
import { finalize } from 'rxjs';

/** Core Imports */
import { ExportService, ScreensService, TemplatesService } from '@core';
import { SubNavbarService } from '@layouts/main-layout/components';
import {
    ConfirmationModalComponent,
    FilterDropdownComponent,
    FilterOption,
    StatsCardComponent,
    StatsData,
    TableComponent,
    TableFilter,
    TableToolbarButton,
    TableToolbarComponent,
} from '@shared';
import { ToastService } from '@shared/components/toast/toast.service';
import { SEARCH_MIN_LENGTH, SVG_ICONS } from '@shared/constants';
import { FilterOperator, TableColumn } from '@shared/interfaces';

/** Local Imports */
import {
    CREATE_SCREEN_TEMPLATE_LIMIT,
    EMPTY_SCREENS_STATS,
    SCREENS_COLUMNS,
    SCREENS_FILTER_SECTIONS,
} from './constants';
import { UIScreens } from './interfaces';
import { filterAllowedTemplates, mapScreensStatsToUi } from './utils';

@Component({
    selector: 'app-screens',
    standalone: true,
    imports: [
        Button,
        ConfirmationModalComponent,
        FilterDropdownComponent,
        StatsCardComponent,
        TableComponent,
        TableToolbarComponent,
    ],
    templateUrl: './screens.component.html',
    styleUrl: './screens.component.scss',
})
export class ScreensComponent implements AfterViewInit, OnDestroy {
    /** Export service for CSV export */
    private exportService = inject(ExportService);

    /** Router for navigation */
    private router = inject(Router);

    /** Screens API service */
    private screensService = inject(ScreensService);

    /** Templates API service, for the Template filter options */
    private templatesService = inject(TemplatesService);

    /** Teardown reference for subscriptions */
    private destroyRef = inject(DestroyRef);

    /** Sub-Navbar service used to project content into its view */
    private subNavbarService = inject(SubNavbarService);

    /** Toast service for failed deletes. */
    private toastService = inject(ToastService);

    /** Content to project into the sub-navbar */
    protected subNavBarContent = viewChild<TemplateRef<unknown>>('subNavBarContent');

    /** Navbar icon constants */
    public icons = SVG_ICONS;

    /** Path to the SVG sprite file */
    public spritePath: string = 'assets/icons/icons-sprite.svg';

    /** Screens stats for the stats cards */
    private statsResource = rxResource({
        stream: () => this.screensService.getStats(),
    });

    /** Stats cards to display; zeros until the stats load, or when the request fails */
    public statsData = computed<StatsData[]>(() =>
        mapScreensStatsToUi(
            this.statsResource.hasValue() ? this.statsResource.value() : EMPTY_SCREENS_STATS,
        ),
    );

    /** Whether the stats cards are loading */
    public isStatsLoading = computed<boolean>(() => this.statsResource.isLoading());

    /** Table columns definition */
    public screensColumns: TableColumn[] = SCREENS_COLUMNS;

    /** Screen rows loaded so far */
    public screensData = signal<UIScreens[]>([]);

    /** Total screens matching the current query */
    public totalCount = signal<number>(0);

    /** Whether the table is loading */
    public isLoading = signal<boolean>(true);

    /** Whether a "Show More" or search request is in flight */
    public isShowMoreLoading = signal<boolean>(false);

    /** Current search term sent to the API */
    public searchTerm = signal<string>('');

    /** Checked Filter by values sent to the API, keyed by filter field */
    private filters = signal<Record<string, FilterOperator>>({});

    /** Screen types offered in the Screen Type filter section */
    private screenTypesResource = rxResource({
        stream: () => this.screensService.getScreenTypes(),
    });

    /** Templates offered in the Template filter section */
    private templatesResource = rxResource({
        stream: () =>
            this.templatesService.getAll({ page: 1, limit: CREATE_SCREEN_TEMPLATE_LIMIT }),
    });

    /** Filter by sections, rebuilt once the screen types and templates load */
    protected filterOptions = computed<FilterOption[]>(() => {
        const { screenType, template } = SCREENS_FILTER_SECTIONS;
        const screenTypes = this.screenTypesResource.value() ?? [];
        const templates = filterAllowedTemplates(this.templatesResource.value() ?? []);

        return [
            {
                label: screenType.label,
                expanded: false,
                children: screenTypes.map((type) => ({
                    label: type.name.charAt(0).toUpperCase() + type.name.slice(1),
                    value: type.screenTypeId,
                    id: screenType.id,
                    checked: false,
                })),
            },
            {
                label: template.label,
                expanded: false,
                children: templates.map((item) => ({
                    label: item.name,
                    value: item.templateId,
                    id: template.id,
                    checked: false,
                })),
            },
        ];
    });

    /** Header sort the table reports; null keeps the API default (newest first) */
    private sort = signal<TableFilter | null>(null);

    /** Page requested from the API */
    private page = signal<number>(1);

    /** Increment to refetch the current query */
    private refreshTrigger = signal<number>(0);

    /** Whether the in-flight request appends to the loaded rows */
    private isLoadMore: boolean = false;

    /** Screen waiting on the delete confirmation, or `null` while none is. */
    public screenToDelete = signal<UIScreens | null>(null);

    /** Whether the delete request is in flight. */
    public isDeleting = signal<boolean>(false);

    /** Whether the Screen Deleted modal is showing. */
    public showDeleteSuccessModal = signal<boolean>(false);

    /** Rows currently selected in the table */
    public selectedRows = signal<UIScreens[]>([]);

    /** Toolbar buttons, reacting to selection changes */
    public toolbarButtons = computed<TableToolbarButton[]>(() => {
        const selectionCount = this.selectedRows().length;
        return [
            {
                buttonName: 'Bulk Delete',
                icon: 'delete',
                variant: selectionCount > 2 ? 'danger' : 'secondary',
            },
            {
                buttonName: 'Export',
                icon: 'export',
                variant: 'accent',
            },
        ];
    });

    constructor() {
        this.initScreensStream();
    }

    /** Projects the content into the sub-navbar once the view initializes */
    public ngAfterViewInit(): void {
        const content = this.subNavBarContent();
        if (content) this.subNavbarService.setContent(content);
    }

    /** Removes the projected Create Screen button so it doesn't linger on the next page */
    public ngOnDestroy(): void {
        this.subNavbarService.clearContent();
    }

    /**
     * Handles toolbar action clicks.
     *
     * @param action - The clicked button name, e.g. `'Bulk Delete'`.
     */
    public onToolbarAction(action: string): void {
        if (action !== 'Export') return;

        const dataToExport = this.selectedRows().length ? this.selectedRows() : this.screensData();
        this.exportService.exportToExcel(dataToExport, 'Screens', this.screensColumns);
    }

    /**
     * Handles a search from the toolbar; terms under the minimum length clear the search.
     *
     * @param term - The debounced search string.
     */
    public onSearch(term: string): void {
        const trimmed = term.trim();
        const next = trimmed.length >= SEARCH_MIN_LENGTH ? trimmed : '';

        if (next === this.searchTerm()) return;

        this.isShowMoreLoading.set(true);
        this.isLoadMore = false;
        this.page.set(1);
        this.searchTerm.set(next);
    }

    /**
     * Applies the checked Filter by options; sections with nothing checked are left out.
     * @param groups - The sections holding at least one checked option
     */
    protected onFilterChange(groups: FilterOption[]): void {
        const next: Record<string, FilterOperator> = {};

        for (const option of groups.flatMap((group) => group.children ?? [])) {
            if (!option.checked || !option.id || !option.value) continue;
            next[option.id] = { _in: [...(next[option.id]?._in ?? []), option.value] };
        }

        if (JSON.stringify(next) === JSON.stringify(this.filters())) return;

        this.isShowMoreLoading.set(true);
        this.isLoadMore = false;
        this.page.set(1);
        this.filters.set(next);
    }

    /**
     * Re-sorts the screens from the first page when a header sort changes.
     * @param event - The table state.
     */
    protected onTableStateChange(event: TableFilter): void {
        const current = this.sort();
        const isSame =
            current?.sortField === event?.sortField && current?.sortOrder === event?.sortOrder;
        if (isSame) return;

        this.isShowMoreLoading.set(true);
        this.isLoadMore = false;
        this.page.set(1);
        this.sort.set(event);
    }

    /** Requests the next page of screens and appends it to the loaded rows */
    public onShowMore(): void {
        if (this.screensData().length >= this.totalCount()) return;

        this.isLoadMore = true;
        this.isShowMoreLoading.set(true);
        this.page.update((p) => p + 1);
    }

    /**
     * Handles action button clicks from the table.
     *
     * @param event - The action name and its row.
     */
    public onActionClick(event: { action: string; row: UIScreens }): void {
        if (event.action === 'delete') this.screenToDelete.set(event.row);
    }

    /** Closes the delete confirmation, unless the delete is still running. */
    public onDeleteModalClose(): void {
        if (this.isDeleting()) return;
        this.screenToDelete.set(null);
    }

    /** Deletes the screen, then swaps the confirmation for the Screen Deleted modal. */
    public onConfirmDelete(): void {
        const screen = this.screenToDelete();
        if (!screen || this.isDeleting()) return;

        this.isDeleting.set(true);
        this.screensService
            .deleteScreen(screen.id)
            .pipe(
                finalize(() => this.isDeleting.set(false)),
                takeUntilDestroyed(this.destroyRef),
            )
            .subscribe({
                next: () => {
                    this.screenToDelete.set(null);
                    this.selectedRows.update((rows) => rows.filter((row) => row.id !== screen.id));
                    this.showDeleteSuccessModal.set(true);
                },
                error: () =>
                    this.toastService.error(
                        'The screen could not be deleted. Try again.',
                        'Delete failed',
                    ),
            });
    }

    /** Closes the Screen Deleted modal and reloads the list. */
    public onDeleteSuccessModalClose(): void {
        this.showDeleteSuccessModal.set(false);
        this.refreshTrigger.update((n) => n + 1);
    }

    /**
     * Opens the selected row's Single Screen page.
     *
     * @param event - The clicked field, its value and its row.
     */
    public onCellClick(event: { field: string; value: unknown; row: UIScreens }): void {
        if (event.row.id) this.router.navigate(['/screens', event.row.id]);
    }

    /**
     * Stores the rows selected in the table.
     *
     * @param selectedRows - The currently selected rows.
     */
    public onSelectionChange(selectedRows: UIScreens[]): void {
        this.selectedRows.set(selectedRows);
    }

    /** Opens the Create Screen flow at its first step */
    public onCreateScreen(): void {
        this.router.navigate(['/screens/create']);
    }

    /** Subscribes to the screens stream that feeds the table */
    private initScreensStream(): void {
        this.screensService
            .getScreensStream({
                searchTerm$: toObservable(this.searchTerm),
                filters$: toObservable(this.filters),
                refreshTrigger$: toObservable(this.refreshTrigger),
                page$: toObservable(this.page),
                sort$: toObservable(this.sort),
            })
            .pipe(takeUntilDestroyed(this.destroyRef))
            .subscribe({
                next: (response) => {
                    if (this.isLoadMore) {
                        this.screensData.update((rows) => [...rows, ...response.data]);
                    } else {
                        this.screensData.set(response.data);
                    }
                    this.isLoadMore = false;
                    this.totalCount.set(response.total);
                    this.isShowMoreLoading.set(false);
                    this.isLoading.set(false);
                },
                error: () => {
                    this.isLoadMore = false;
                    this.isShowMoreLoading.set(false);
                    this.isLoading.set(false);
                },
            });
    }
}
