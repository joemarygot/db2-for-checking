/** Angular Imports */
import {
    Component,
    computed,
    DestroyRef,
    inject,
    OnInit,
    output,
    signal,
    viewChild,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';

/** Third Party Imports */
import { catchError, map, Observable, of, startWith, Subject, switchMap, tap, timer } from 'rxjs';

/** Core Imports */
import { AuthService } from '@core/services/auth/auth.service';
import { ApiDealerInformation } from '@core/services/dealer/dealer.interface';
import { DealerService } from '@core/services/dealer/dealer.service';
import {
    HostAgePreset,
    HostFilterDealer,
    HostFilterParams,
    HostLicensePreset,
} from '@core/services/hosts/hosts.interfaces';

/** Local Imports */
import {
    HOST_FILTER_AGE_GROUP_ID,
    HOST_FILTER_DEALER_GROUP_ID,
    HOST_FILTER_DEALER_ID_PREFIX,
    HOST_FILTER_DEALER_PAGE_SIZE,
    HOST_FILTER_DEALER_SEARCH_FIELDS,
    HOST_FILTER_LICENSE_GROUP_ID,
    HOST_FILTER_TREE,
} from '@features/hosts/constants/host-filter.constants';
import { Debounce } from '@shared/interfaces/global.enum';
import { withLoading } from '@shared/utils';
import { Logger } from '../../utils/logger.util';
import {
    FilterDropdownComponent,
    FilterOption,
} from '../filter-dropdown/filter-dropdown.component';

/** "Filter by" control for the Hosts page: license-count and entity-age buckets plus a dealer multi-select. */
@Component({
    selector: 'app-host-filter',
    standalone: true,
    imports: [FilterDropdownComponent],
    templateUrl: './host-filter.component.html',
})
export class HostFilterComponent implements OnInit {
    /** Tears down the dealer lookup with `takeUntilDestroyed`. */
    private destroyRef = inject(DestroyRef);

    /** Auth service, whose dealer-scope flag hides the Dealers group. */
    private authService = inject(AuthService);

    /** Dealer service, used to search the dealers that can be picked. */
    private dealerService = inject(DealerService);

    /** Emits the current selection every time the user changes it in the dropdown. */
    public selectionChange = output<HostFilterParams>();

    /** The wrapped dropdown, exposed so the toolbar can render the active-filter chips row from it. */
    public filterDropdownRef = viewChild(FilterDropdownComponent);

    /** Dealers listed for the current search, capped at the page size. */
    private dealers = signal<HostFilterDealer[]>([]);

    /** Whether the dealers for the current search are still being fetched. */
    protected dealersLoading = signal<boolean>(true);

    /** Whether the dealers have not loaded yet; only the first load shows the header spinner. */
    protected dealersInitializing = signal<boolean>(true);

    /** Search terms of the dealer group; each one fetches its dealers and cancels the one before. */
    private dealerSearch$ = new Subject<string>();

    /** Selections of the filter, each one restarting the delay so only the latest is emitted. */
    private selection$ = new Subject<HostFilterParams>();

    /** Every dealer seen so far, so a selected dealer stays listed after a search drops it. */
    private seenDealers = new Map<string, HostFilterDealer>();

    /** Checked state of every leaf, keyed by filter-tree id. */
    private filterCheckedMap = signal<Record<string, boolean>>({});

    /** Expanded state of every group, keyed by filter-tree id. */
    private filterExpandedMap = signal<Record<string, boolean>>({});

    /** Full filter tree: the static presets, plus the dealer group with its listed and still-selected dealers. */
    private fullTree = computed<FilterOption[]>(() => {
        const checkedMap = this.filterCheckedMap();
        const listed = this.dealers();
        const listedIds = new Set(listed.map((dealer) => dealer.dealerId));
        const keptSelections = [...this.seenDealers.values()].filter(
            (dealer) =>
                !listedIds.has(dealer.dealerId) &&
                checkedMap[`${HOST_FILTER_DEALER_ID_PREFIX}${dealer.dealerId}`],
        );

        if (this.authService.isDealerScoped()) return [...HOST_FILTER_TREE];

        return [
            ...HOST_FILTER_TREE,
            {
                id: HOST_FILTER_DEALER_GROUP_ID,
                label: 'Dealers',
                searchable: true,
                loading: this.dealersLoading(),
                initializing: this.dealersInitializing(),
                loadingLabel: 'Loading dealers...',
                children: [...listed, ...keptSelections].map((dealer) => ({
                    id: `${HOST_FILTER_DEALER_ID_PREFIX}${dealer.dealerId}`,
                    label: dealer.dealerName,
                    value: dealer.dealerId,
                })),
            },
        ];
    });

    /** Filter tree merged with the current checked and expanded state, as the dropdown reads it. */
    protected filterTreeOptions = computed<FilterOption[]>(() => {
        const checkedMap = this.filterCheckedMap();
        const expandedMap = this.filterExpandedMap();

        const mapNodes = (nodes: FilterOption[]): FilterOption[] =>
            nodes.map((node) => ({
                ...node,
                checked: !!checkedMap[node.id!],
                expanded: expandedMap[node.id!] ?? false,
                children: node.children?.length ? mapNodes(node.children) : undefined,
            }));

        return mapNodes(this.fullTree());
    });

    /* Wires the debounced selection emit and the dealer search, which also runs the first dealer lookup. */
    ngOnInit(): void {
        this.selection$
            .pipe(
                switchMap((params) => timer(Debounce.MS_300).pipe(map(() => params))),
                takeUntilDestroyed(this.destroyRef),
            )
            .subscribe((params) => this.selectionChange.emit(params));

        this.dealerSearch$
            .pipe(
                startWith(''),
                switchMap((term) => this.getDealers(term).pipe(withLoading(this.dealersLoading))),
                takeUntilDestroyed(this.destroyRef),
            )
            .subscribe((dealers) => {
                dealers.forEach((dealer) => this.seenDealers.set(dealer.dealerId, dealer));
                this.dealers.set(dealers);
                this.dealersInitializing.set(false);
            });
    }

    /** Unticks every option, as on a fresh load, without emitting a selection change.*/
    public reset(): void {
        this.filterCheckedMap.set({});
    }

    /** Sends a dealer group's search term to the server, leaving other groups alone.
     * @param event - The searchable group and the term that settled.
     */
    protected onGroupSearch(event: { group: FilterOption; term: string }): void {
        if (event.group.id === HOST_FILTER_DEALER_GROUP_ID) this.dealerSearch$.next(event.term);
    }

    /** Rebuilds the checked map from the dropdown's post-change tree and emits the selection.
     * @param options - The full option tree after the change, as emitted by `app-filter-dropdown`.
     */
    protected onFilterOptionClick(options: FilterOption[]): void {
        const checked: Record<string, boolean> = {};

        const collect = (nodes: FilterOption[]): void => {
            for (const node of nodes) {
                if (node.id && node.checked) checked[node.id] = true;
                if (node.children?.length) collect(node.children);
            }
        };
        collect(options);

        this.filterCheckedMap.set(checked);
        this.selection$.next(this.toFilterParams(checked));
    }

    /** Stores a group's expanded state after the dropdown toggles it.
     * @param node - The group whose expanded state changed.
     */
    protected onTreeExpandToggle(node: FilterOption): void {
        if (!node.id) return;
        this.filterExpandedMap.update((map) => ({ ...map, [node.id!]: !!node.expanded }));
    }

    /** Reads the checked map back into the selection the Hosts page filters on.
     *
     * @param checked - Checked state keyed by filter-tree id.
     * @returns The selected license preset, age preset and dealer ids.
     */
    private toFilterParams(checked: Record<string, boolean>): HostFilterParams {
        const checkedPreset = <T>(groupId: string): T | null => {
            const group = HOST_FILTER_TREE.find((node) => node.id === groupId);
            const leaf = group?.children?.find((child) => checked[child.id]);
            return (leaf?.filterValue as T | undefined) ?? null;
        };

        return {
            totalLicenses: checkedPreset<HostLicensePreset>(HOST_FILTER_LICENSE_GROUP_ID),
            monthAsHost: checkedPreset<HostAgePreset>(HOST_FILTER_AGE_GROUP_ID),
            dealerIds: Object.keys(checked)
                .filter((id) => checked[id] && id.startsWith(HOST_FILTER_DEALER_ID_PREFIX))
                .map((id) => id.slice(HOST_FILTER_DEALER_ID_PREFIX.length)),
        };
    }

    /** Fetches the first page of dealers, narrowed to the term when one is given.
     *
     * @param term - Search term matched against the dealer alias and business name.
     * @returns Observable of the dealers to list, empty when the lookup fails.
     */
    private getDealers(term: string): Observable<HostFilterDealer[]> {
        return this.dealerService
            .getAllReplacement({
                page: 1,
                limit: HOST_FILTER_DEALER_PAGE_SIZE,
                ...(term
                    ? { search: term, searchFields: [...HOST_FILTER_DEALER_SEARCH_FIELDS] }
                    : {}),
            })
            .pipe(
                map((response) => response.data.map((dealer) => this.toFilterDealer(dealer))),
                catchError((error: unknown) => {
                    Logger.error('HostFilterComponent', 'Error fetching filter dealers:', error);
                    return of<HostFilterDealer[]>([]);
                }),
            );
    }

    /** Maps a dealer record to the entry the filter lists, labelled by alias and business name.
     *
     * @param dealer - The dealer as the dealers endpoint returns it.
     * @returns The filter entry, keyed by the dealer's user id.
     */
    private toFilterDealer(dealer: ApiDealerInformation): HostFilterDealer {
        const { alias, businessName } = dealer.clientInformation;

        return {
            dealerId: dealer.user.userId,
            dealerName: [alias, businessName].filter(Boolean).join(' '),
        };
    }
}
