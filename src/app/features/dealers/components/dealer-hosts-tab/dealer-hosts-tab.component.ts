/** Angular Imports */
import { Component, computed, DestroyRef, inject, input, signal, viewChild } from '@angular/core';
import { takeUntilDestroyed, toObservable } from '@angular/core/rxjs-interop';

/** Core Imports */
import { ApiHostLocation } from '@core/services/hosts/hosts.interfaces';
import { HostsService } from '@core/services/hosts/hosts.service';

/** Shared Imports */
import {
    BaseQueryParams,
    FilterDropdownComponent,
    FilterOption,
    Logger,
    NtvTableCellDirective,
    SortOrder,
    TableComponent,
    TableFilter,
    TableToolbarComponent,
} from '@shared';
import { SEARCH_MIN_LENGTH } from '@shared/constants';
import { FilterOperator, QueryFilter } from '@shared/interfaces/filter-operator.interface';

/** Local Imports */
import {
    SINGLE_DEALER_HOST_ACTIVE_STATUS_ID,
    SINGLE_DEALER_HOST_DEFAULT_SORT,
    SINGLE_DEALER_HOST_FIELDS,
    SINGLE_DEALER_HOST_PAGE_SIZE,
    SINGLE_DEALER_HOST_SEARCH_FIELDS,
    SINGLE_DEALER_HOST_SEARCH_PLACEHOLDER,
    SINGLE_DEALER_HOST_SORT_FIELDS,
    SINGLE_DEALER_HOST_STATUS_FILTER,
    SINGLE_DEALER_HOST_STATUS_FILTER_ID,
    SINGLE_DEALER_HOST_TABLE_COLUMNS,
    SINGLE_DEALER_HOST_TOOLBAR_BUTTONS,
} from '../../constants/single-dealer-host-table.constants';
import { SingleDealerHostRow, SingleDealerHostStatusFilter } from './dealer-hosts-tab.interfaces';
import { mapDealerHostToRow } from './dealer-hosts-tab.utils';

/**
 * Hosts tab of the single dealer page: the dealer's hosts in a searchable, sortable, filterable
 * table that loads {@link SINGLE_DEALER_HOST_PAGE_SIZE} rows at a time.
 *
 * @remarks Follows the Licenses page's scaffold: signals for every query input, converted with
 * `toObservable` and fed to one service stream subscribed in the constructor.
 */
@Component({
    selector: 'app-dealer-hosts-tab',
    imports: [
        FilterDropdownComponent,
        NtvTableCellDirective,
        TableComponent,
        TableToolbarComponent,
    ],
    templateUrl: './dealer-hosts-tab.component.html',
    styleUrl: './dealer-hosts-tab.component.scss',
})
export class DealerHostsTabComponent {
    /** Injected hosts service, source of the dealer-scoped hosts stream. */
    private hostsService = inject(HostsService);

    /** Injected DestroyRef for automated cleanup of RxJS subscriptions. */
    private destroyRef = inject(DestroyRef);

    /** Id of the dealer whose hosts are listed. */
    public dealerId = input.required<string>();

    /** The Filter by dropdown, handed to the toolbar so it can draw the active-filter chips. */
    public filterDropdown = viewChild(FilterDropdownComponent);

    /** Column definitions for the hosts table. */
    public hostColumns = SINGLE_DEALER_HOST_TABLE_COLUMNS;

    /** Toolbar buttons of the hosts table. Export is UI only for now. */
    public toolbarButtons = SINGLE_DEALER_HOST_TOOLBAR_BUTTONS;

    /** Placeholder of the toolbar search bar. */
    public searchPlaceholder = SINGLE_DEALER_HOST_SEARCH_PLACEHOLDER;

    /** Raw hosts loaded so far, across every page requested. */
    private hostsRaw = signal<ApiHostLocation[]>([]);

    /** Total hosts matching the current query, shown as Y in "Showing X of Y items". */
    public totalCount = signal<number>(0);

    /** True while the first page of a query loads, driving the table skeleton. */
    public isLoading = signal<boolean>(true);

    /** Whether a "Show More" or a search/sort/filter refetch is loading over existing rows. */
    public isShowMoreLoading = signal<boolean>(false);

    /** Options of the Host Status filter. The dropdown marks the picked radio in place. */
    public statusFilterOptions = signal<FilterOption[]>(
        structuredClone(SINGLE_DEALER_HOST_STATUS_FILTER),
    );

    /** Selected Host Status. All applies no filter. */
    public statusFilter = signal<SingleDealerHostStatusFilter>('all');

    /** Current page number requested from the hosts API. */
    protected page = signal<number>(1);

    /** Number of rows requested per page from the hosts API. */
    protected limit = signal<number>(SINGLE_DEALER_HOST_PAGE_SIZE);

    /** Current search query string. */
    public searchTerm = signal<string>('');

    /** Sort last emitted by the table header, or `null` while none has been picked. */
    private tableState = signal<TableFilter | null>(null);

    /** Whether the in-flight request is a "Show More" append rather than a fresh page load. */
    private isLoadMore: boolean = false;

    /** Incrementing this value refetches the hosts stream. */
    private refreshTrigger = signal<number>(0);

    /** Rows shown in the table, numbered by their position in the loaded list. */
    public hostsData = computed<SingleDealerHostRow[]>(() =>
        this.hostsRaw().map((host) => mapDealerHostToRow(host)),
    );

    /** Initializes the hosts component's reactive data stream. */
    constructor() {
        this.initHostsStream();
    }

    /**
     * Handles a search from the toolbar.
     *
     * Trims the term and ignores it until it reaches {@link SEARCH_MIN_LENGTH} characters, so
     * backspacing under the threshold restores the unfiltered list. A changed term resets to the
     * first page and refetches, matching the typed text against host name, address, city, state
     * and postal code on the server. The table shows its overlay instead of the skeleton, so the
     * rows on screen stay until the narrower set arrives.
     *
     * @param term - The search string from the search input.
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
     * Handles a Host Status pick from the Filter by dropdown, restarting from the first page.
     *
     * @remarks The dropdown emits its checked groups with the checked option nested under them, and
     * an empty list once the filters are cleared, which reads as All.
     *
     * @param checked - The checked groups, with their checked options nested under them.
     */
    public onStatusFilterChange(checked: FilterOption[]): void {
        const flatten = (options: FilterOption[]): FilterOption[] =>
            options.flatMap((option) => [option, ...flatten(option.children ?? [])]);
        const value = flatten(checked).find(
            (option) => option.id === SINGLE_DEALER_HOST_STATUS_FILTER_ID && option.checked,
        )?.value;
        const next: SingleDealerHostStatusFilter =
            value === 'active' || value === 'inactive' ? value : 'all';

        if (next === this.statusFilter()) return;

        this.isShowMoreLoading.set(true);
        this.isLoadMore = false;
        this.page.set(1);
        this.statusFilter.set(next);
    }

    /**
     * Handles a sort picked from the table header.
     *
     * @remarks Sorting is server-side, so this resets to page 1 and refetches. Emissions
     * repeating the current column and direction are ignored.
     *
     * @param event - The table state emitted by `app-table`.
     */
    public onTableStateChange(event: TableFilter): void {
        const current = this.tableState();
        const unchanged = current
            ? current.sortField === event.sortField && current.sortOrder === event.sortOrder
            : !event.sortField;

        if (unchanged) return;

        this.isShowMoreLoading.set(true);
        this.isLoadMore = false;
        this.page.set(1);
        this.tableState.set(event);
    }

    /** Requests the next page of hosts and appends it to the currently loaded rows. */
    public onShowMore(): void {
        if (this.hostsRaw().length >= this.totalCount()) return;

        this.isLoadMore = true;
        this.isShowMoreLoading.set(true);
        this.page.update((p) => p + 1);
    }

    /**
     * Initializes the central reactive stream for fetching the dealer's hosts.
     *
     * Reacts to the dealer id, search term, status filter, sort, page and refresh trigger, and
     * updates the row, total and loading signals as each response lands.
     */
    private initHostsStream(): void {
        const dealerId$ = toObservable(computed(() => this.dealerId()));
        const searchTerm$ = toObservable(this.searchTerm);
        const refreshTrigger$ = toObservable(this.refreshTrigger);
        const page$ = toObservable(this.page);
        const limit$ = toObservable(this.limit);

        const sort$ = toObservable(
            computed((): Pick<BaseQueryParams, 'sortBy' | 'sortOrder'> => {
                const state = this.tableState();
                const sortBy = state?.sortField
                    ? SINGLE_DEALER_HOST_SORT_FIELDS[state.sortField]
                    : undefined;

                if (!sortBy) {
                    return {
                        sortBy: SINGLE_DEALER_HOST_DEFAULT_SORT.field,
                        sortOrder: SINGLE_DEALER_HOST_DEFAULT_SORT.order,
                    };
                }

                return {
                    sortBy,
                    sortOrder: state?.sortOrder === SortOrder.DESC ? 'desc' : 'asc',
                };
            }),
        );

        const filters$ = toObservable(
            computed((): QueryFilter => {
                const filters: Record<string, FilterOperator> = {};
                const status = this.statusFilter();

                if (status === 'active') {
                    filters['statusId'] = { _eq: SINGLE_DEALER_HOST_ACTIVE_STATUS_ID };
                } else if (status === 'inactive') {
                    filters['statusId'] = { _ne: SINGLE_DEALER_HOST_ACTIVE_STATUS_ID };
                }
                return filters;
            }),
        );

        this.hostsService
            .getDealerHostsStream({
                dealerId$,
                searchTerm$,
                refreshTrigger$,
                filters$,
                page$,
                limit$,
                sort$,
                searchFields: SINGLE_DEALER_HOST_SEARCH_FIELDS,
                fields: SINGLE_DEALER_HOST_FIELDS,
            })
            .pipe(takeUntilDestroyed(this.destroyRef))
            .subscribe({
                next: (response) => {
                    if (this.isLoadMore) {
                        this.hostsRaw.update((existing) => [...existing, ...response.data]);
                    } else {
                        this.hostsRaw.set(response.data);
                    }
                    this.isLoadMore = false;
                    this.isShowMoreLoading.set(false);
                    this.totalCount.set(response.total);
                    this.isLoading.set(false);
                },
                error: (err: unknown) => {
                    Logger.error('DealerHostsTabComponent', 'Fatal error in hosts stream:', err);
                    this.isLoadMore = false;
                    this.isShowMoreLoading.set(false);
                    this.isLoading.set(false);
                },
            });
    }
}
