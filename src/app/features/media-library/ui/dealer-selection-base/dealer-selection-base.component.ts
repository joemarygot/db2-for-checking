/** Angular Imports */
import { CommonModule } from '@angular/common';
import {
    Component,
    computed,
    DestroyRef,
    effect,
    inject,
    input,
    model,
    OnInit,
    signal,
    untracked,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { catchError, EMPTY, forkJoin, map, Observable, of, tap } from 'rxjs';

/** Component imports */
import { AutocompleteComponent, BaseQueryParams, ClientTypeCode } from '@shared';

/** Local imports */
import { ApiAdvertiser } from '@core/services/advertisers/advertisers.interface';
import { AdvertisersService } from '@core/services/advertisers/advertisers.service';
import { ApiDealerInformation } from '@core/services/dealer/dealer.interface';
import { DealerService } from '@core/services/dealer/dealer.service';
import { ApiHostLocation } from '@core/services/hosts/hosts.interfaces';
import { HostsService } from '@core/services/hosts/hosts.service';
import { ApiGetAllResponse } from '@core/services/interfaces';
import {
    UiAdvertisersAutocomplete,
    UiDealersAutocomplete,
    UiHostsAutocomplete,
} from '@features/dealers/interfaces';
import { searchHandler, withLoading } from '@shared/utils';
import { UPLOAD_ASSIGN_TO_CHIPS } from '../../constants/upload-assign.constants';
import { UploadAssignTo } from '../../interfaces/ui-dealer-selection.interface';

/** Page size sent with every dealer, host, and advertiser lookup in this modal. */
const SELECTION_PAGE_LIMIT = 30;

@Component({
    selector: 'app-dealer-selection-base',
    standalone: true,
    imports: [CommonModule, AutocompleteComponent],
    templateUrl: './dealer-selection-base.component.html',
    styleUrl: './dealer-selection-base.component.scss',
})
export class DealerSelectionBaseComponent implements OnInit {
    /**
     * Service in managing dealer-related data and API operations
     */
    private dealerService = inject(DealerService);

    /**
     * Service backing the `/api/hosts?dealerId=` lookup
     */
    private hostsService = inject(HostsService);

    /**
     * Service backing the `/api/advertisers?dealerId=` lookup
     */
    private advertisersService = inject(AdvertisersService);

    /** Manages auto-unscription on component destroy */
    private destroyRef = inject(DestroyRef);

    /**
     * Holds dealer autocomplete options
     */
    protected dealerOptions = signal<UiDealersAutocomplete[]>([]);

    /**
     * Holds host autocomplete options, sourced from `GET /api/hosts?dealerId=`
     */
    protected hostOptions = signal<UiHostsAutocomplete[] | null>(null);

    /**
     * Holds advertiser autocomplete options, sourced from `GET /api/advertisers?dealerId=`
     */
    protected advertiserOptions = signal<UiAdvertisersAutocomplete[] | null>(null);

    /**
     * Hides the Dealer field, for a signed-in dealer whose own account is already the dealer
     */
    public hideDealer = input<boolean>(false);

    /**
     * Hides the Host field, for pages whose records are not tied to a host
     */
    public hideHost = input<boolean>(false);

    /**
     * Hides the Advertiser field, when the advertiser is already known
     */
    public hideAdvertiser = input<boolean>(false);

    /** Shows the Assign To chips (Host, Advertiser, Others); each chip reveals only its own field. */
    public assignMode = input<boolean>(false);

    /** What the content is assigned to, in assign mode; empty until a chip is picked. */
    public assignTo = model<UploadAssignTo | ''>('');

    /** Assign To chips. */
    protected readonly assignToChips = UPLOAD_ASSIGN_TO_CHIPS;

    /** Whether the Assign To chips are shown: once the dealer is known. */
    protected showAssignTo = computed<boolean>(
        () => this.assignMode() && (this.hideDealer() || this.selectedDealer().length > 0),
    );

    /**
     * Two-way binding for the selected dealer
     */
    public selectedDealer = model<{ label: string; value: string; userId?: string }[]>([]);

    /**
     * Two-way binding for the selected host
     */
    public selectedHost = model<{ label: string; value: string }[]>([]);

    /**
     * Two-way binding for the selected advertiser
     */
    public selectedAdvertiser = model<{ label: string; value: string }[]>([]);

    /** Holds the debounced search key for searching, dealers, hosts, and advertisers */
    private searchKey = signal<string>('');

    /** Holds the current focus field to determine which search user to trigger */
    private focusedField = signal<string>('');

    /** Search term currently applied to the dealer list, threaded through paging */
    private dealerSearchTerm = '';

    /** Last dealer page loaded into the options list (1-based) */
    private dealerPage = 1;

    /** Whether the dealers endpoint reports another page after the loaded one */
    private dealerHasNextPage = false;

    /**
     * Flag indicating that loading/searching dealers is pending
     */
    protected isLoadingDealers = signal<boolean>(false);

    /**
     * Flag indicating that the next page of dealers is being appended
     */
    protected isLoadingMoreDealers = signal<boolean>(false);

    /**
     * Flag indicating that loading/searching dealer hosts is pending
     */
    protected isLoadingDealerHosts = signal<boolean>(false);

    /**
     * Flag indicating that loading/searching advertisers is pending
     */
    protected isLoadingDealerAdvertisers = signal<boolean>(false);

    /**
     * Flag indicating that the freshly selected dealer is still being checked for
     * hosts and advertisers. Kept apart from the per-field flags so a search inside
     * the Host or Advertiser box never collapses the whole form into the loader.
     */
    protected isCheckingDealerRelations = signal<boolean>(false);

    /**
     * Reactive flag whether host options are available
     */
    protected hostOptionsAvailable = computed(
        () => this.hostOptions() && this.hostOptions()!.length > 0,
    );

    /**
     * Reactive flag whether advertiser options are available
     */
    protected advertiserOptionsAvailable = computed(
        () => this.advertiserOptions() && this.advertiserOptions()!.length > 0,
    );

    /**
     * Dealer autocomplete config
     */
    protected dealerConfig = {
        placeholder: 'Ex. Quantum Business',
        searchable: true,
        multiple: false,
    };

    /**
     * Host autocomplete config
     */
    protected hostConfig = {
        ...this.dealerConfig,
        placeholder: 'Select Host Name',
    };

    /**
     * Advertiser autocomplete config
     */
    protected advertiserConfig = {
        ...this.dealerConfig,
        placeholder: 'Select Advertiser Name',
    };

    constructor() {
        /**
         * Load the hosts and advertisers under the selected dealer, clearing both
         * lists whenever the dealer is cleared
         */
        effect(() => {
            const selectedDealerId = this.selectedDealer()[0]?.value;

            untracked(() => {
                if (!selectedDealerId) {
                    this.isCheckingDealerRelations.set(false);
                    this.hostOptions.set(null);
                    this.advertiserOptions.set(null);
                    return;
                }

                this.loadDealerRelations(selectedDealerId);
            });
        });

        /**
         * Search handler for searching, dealers, hosts, or advertisers.
         * Deligates the search operation to the appropriate service based on the focused field
         */
        searchHandler(
            this.searchKey,
            (searchKey) => this.searchFocusedField(searchKey),
            this.destroyRef,
            {
                onEmpty: () => this.reloadFocusedField(),
            },
        );
    }

    ngOnInit() {
        if (this.hideDealer()) return;
        this.loadInitialDealers();
    }

    /**
     * Updates the focused field allowing us to determine to which search the operation is for
     *
     * @param str - The focused field
     */
    protected onFocus(str: 'dealer' | 'host' | 'advertiser'): void {
        this.focusedField.set(str);
    }

    /**
     * Sets the selected dealer, which in turn reloads the host and advertiser lists.
     * Also drops any host or advertiser picked under the previous dealer so a stale id
     * is never carried into the upload payload.
     *
     * @param option - The selected dealer from the autocomplete.
     */
    protected onDealerSelect(option: UiDealersAutocomplete | null): void {
        this.selectedHost.set([]);
        this.selectedAdvertiser.set([]);
        this.assignTo.set('');

        if (!option) {
            this.selectedDealer.set([]);
            return;
        }

        this.selectedDealer.set([
            { label: option.label, value: option.value, userId: option.userId },
        ]);
    }

    /**
     * Picks an Assign To chip and clears the host and advertiser picked under another chip.
     *
     * @param value - The chip picked.
     */
    protected onAssignToPick(value: UploadAssignTo): void {
        this.assignTo.set(value);
        this.selectedHost.set([]);
        this.selectedAdvertiser.set([]);
    }

    /**
     * Sets the selected host.
     *
     * @param option - The selected host from the autocomplete.
     */
    protected onHostSelect(option: UiHostsAutocomplete | null): void {
        this.selectedHost.set(option ? [{ label: option.label, value: option.value }] : []);
    }

    /**
     * Sets the selected advertiser.
     *
     * @param option - The selected advertiser from the autocomplete.
     */
    protected onAdvertiserSelect(option: UiAdvertisersAutocomplete | null): void {
        this.selectedAdvertiser.set(option ? [{ label: option.label, value: option.value }] : []);
    }

    /**
     * Search handler for the search key signal
     *
     * @param searchKey - Debounced search key
     */
    protected onSearch(searchKey: string): void {
        this.searchKey.set(searchKey);
    }

    /**
     * Appends the next page of dealers once the dropdown is scrolled to its end.
     * No-op while a page is in flight or once the last page has been loaded.
     */
    protected onDealerScrollEnd(): void {
        if (this.isLoadingMoreDealers() || !this.dealerHasNextPage) return;

        const nextPage = this.dealerPage + 1;

        this.dealerService
            .getAll(this.buildDealerParams(nextPage))
            .pipe(
                withLoading(this.isLoadingMoreDealers),
                takeUntilDestroyed(this.destroyRef),
                catchError(() => EMPTY),
            )
            .subscribe((response) => {
                this.dealerPage = nextPage;
                this.dealerHasNextPage = response.meta?.pagination?.hasNextPage ?? false;
                this.dealerOptions.update((prev) => [
                    ...prev,
                    ...this.toDealerOptions(response.data),
                ]);
            });
    }

    /**
     * Runs the lookup for whichever autocomplete currently has focus and pushes the
     * result into that field's options signal.
     *
     * @param searchKey - The debounced search key
     * @returns The in-flight lookup, or EMPTY when no dealer-scoped field can be searched yet
     */
    private searchFocusedField(searchKey: string): Observable<unknown> {
        const selectedDealerId = this.selectedDealer()[0]?.value;

        switch (this.focusedField()) {
            /** Dealer search */
            case ClientTypeCode.DEALER:
                this.dealerSearchTerm = searchKey;
                return this.dealerService.getAll(this.buildDealerParams(1)).pipe(
                    withLoading(this.isLoadingDealers),
                    tap((response) => {
                        this.dealerPage = 1;
                        this.dealerHasNextPage = response.meta?.pagination?.hasNextPage ?? false;
                        this.dealerOptions.set(this.toDealerOptions(response.data));
                    }),
                );
            /** Host search */
            case ClientTypeCode.HOST:
                if (!selectedDealerId) return EMPTY;
                return this.hostsService
                    .getHostsByDealerId(selectedDealerId, {
                        limit: SELECTION_PAGE_LIMIT,
                        search: searchKey,
                    })
                    .pipe(
                        withLoading(this.isLoadingDealerHosts),
                        tap((response) => this.hostOptions.set(this.toHostOptions(response.data))),
                    );
            /** Advertiser search */
            case ClientTypeCode.ADVERTISER:
                if (!selectedDealerId) return EMPTY;
                return this.lookupAdvertisers(selectedDealerId, {
                    limit: SELECTION_PAGE_LIMIT,
                    search: searchKey,
                }).pipe(
                    withLoading(this.isLoadingDealerAdvertisers),
                    tap((response) =>
                        this.advertiserOptions.set(this.toAdvertiserOptions(response.data)),
                    ),
                );
            default:
                return EMPTY;
        }
    }

    /**
     * Restores the unfiltered option list of the focused autocomplete once its search box is cleared.
     */
    private reloadFocusedField(): void {
        const selectedDealerId = this.selectedDealer()[0]?.value;

        switch (this.focusedField()) {
            case ClientTypeCode.DEALER:
                this.loadInitialDealers();
                break;
            case ClientTypeCode.HOST:
                if (selectedDealerId) this.loadDealerHosts(selectedDealerId);
                break;
            case ClientTypeCode.ADVERTISER:
                if (selectedDealerId) this.loadDealerAdvertisers(selectedDealerId);
                break;
        }
    }

    /**
     * Builds the dealer query for a given page, carrying the active search term.
     *
     * @param page - The 1-based page to request
     * @returns Query parameters for `GET /api/dealers`
     */
    private buildDealerParams(page: number): BaseQueryParams {
        const params: BaseQueryParams = { page, limit: SELECTION_PAGE_LIMIT };

        if (this.dealerSearchTerm) {
            params.filters = {
                'clientInformation.businessName': { _ilike: `${this.dealerSearchTerm}` },
            };
        }

        return params;
    }

    /**
     * Looks up advertisers. A signed-in dealer is already scoped to its own advertisers, so the
     * Dealer field is hidden and the same `GET /api/advertisers` list as the Advertisers page is
     * used; admins look up the advertisers of the dealer they picked.
     *
     * @param dealerId - Owner id of the selected dealer
     * @param params - Page size and search
     * @returns The advertisers reply
     */
    private lookupAdvertisers(
        dealerId: string,
        params: BaseQueryParams,
    ): Observable<ApiGetAllResponse<ApiAdvertiser>> {
        return this.hideDealer()
            ? this.advertisersService.getAll(params)
            : this.advertisersService.getByDealerId(dealerId, params);
    }

    /**
     * Maps dealer records to their autocomplete options
     *
     * @param dealers - The list of dealers to map
     * @returns The mapped dealer options
     */
    private toDealerOptions(dealers: ApiDealerInformation[]): UiDealersAutocomplete[] {
        return dealers.map((d) => ({
            ...d.clientInformation,
            label: d.clientInformation.businessName,
            value: d.clientInformation.ownerId,
            userId: d.user?.userId,
        }));
    }

    /**
     * Maps host location records to their autocomplete options
     *
     * @param hosts - The list of host locations to map
     * @returns The mapped host options
     */
    private toHostOptions(hosts: ApiHostLocation[]): UiHostsAutocomplete[] {
        return hosts.map((h) => ({
            ...h,
            label: h.hostLocationName,
            value: h.hostLocationId,
        }));
    }

    /**
     * Maps advertiser records to their autocomplete options
     *
     * @param advertisers - The list of advertisers to map
     * @returns The mapped advertiser options
     */
    private toAdvertiserOptions(advertisers: ApiAdvertiser[]): UiAdvertisersAutocomplete[] {
        return advertisers.map((a) => ({
            ...a,
            label: a.businessName,
            value: a.advertiserId,
        }));
    }

    /** ================================= API Calls ===================================== */

    /**
     * Loads the initial page of dealers from `GET /api/dealers`
     */
    private loadInitialDealers(): void {
        this.dealerSearchTerm = '';

        this.dealerService
            .getAll(this.buildDealerParams(1))
            .pipe(
                withLoading(this.isLoadingDealers),
                catchError(() => EMPTY),
            )
            .subscribe((response) => {
                this.dealerPage = 1;
                this.dealerHasNextPage = response.meta?.pagination?.hasNextPage ?? false;
                this.dealerOptions.set(this.toDealerOptions(response.data));
            });
    }

    /**
     * Checks a freshly selected dealer for hosts and advertisers in one pass, holding
     * `isCheckingDealerRelations` until both answers are in so the modal shows a single
     * loader instead of two fields resolving one after the other.
     *
     * @param dealerId - Owner id of the selected dealer
     */
    private loadDealerRelations(dealerId: string): void {
        this.hostOptions.set(null);
        this.advertiserOptions.set(null);

        forkJoin([this.fetchDealerHosts(dealerId), this.fetchDealerAdvertisers(dealerId)])
            .pipe(withLoading(this.isCheckingDealerRelations), takeUntilDestroyed(this.destroyRef))
            .subscribe();
    }

    /**
     * Loads the hosts of the selected dealer from `GET /api/hosts?dealerId=`
     *
     * @param dealerId - Owner id of the selected dealer
     */
    private loadDealerHosts(dealerId: string): void {
        this.fetchDealerHosts(dealerId)
            .pipe(withLoading(this.isLoadingDealerHosts), takeUntilDestroyed(this.destroyRef))
            .subscribe();
    }

    /**
     * Loads the advertisers of the selected dealer from `GET /api/advertisers?dealerId=`
     *
     * @param dealerId - Owner id of the selected dealer
     */
    private loadDealerAdvertisers(dealerId: string): void {
        this.fetchDealerAdvertisers(dealerId)
            .pipe(withLoading(this.isLoadingDealerAdvertisers), takeUntilDestroyed(this.destroyRef))
            .subscribe();
    }

    /**
     * Fetches the hosts of a dealer from `GET /api/hosts?dealerId=` and pushes them into
     * `hostOptions`. Falls back to an empty list rather than EMPTY so a failed lookup still
     * lets `forkJoin` settle.
     *
     * @param dealerId - Owner id of the selected dealer
     * @returns The in-flight lookup, emitting the mapped host options
     */
    private fetchDealerHosts(dealerId: string): Observable<UiHostsAutocomplete[]> {
        return this.hostsService.getHostsByDealerId(dealerId, { limit: SELECTION_PAGE_LIMIT }).pipe(
            map((response) => this.toHostOptions(response.data)),
            catchError(() => of([] as UiHostsAutocomplete[])),
            tap((options) => this.hostOptions.set(options)),
        );
    }

    /**
     * Fetches the advertisers of a dealer from `GET /api/advertisers?dealerId=` and pushes
     * them into `advertiserOptions`. Falls back to an empty list rather than EMPTY so a
     * failed lookup still lets `forkJoin` settle.
     *
     * @param dealerId - Owner id of the selected dealer
     * @returns The in-flight lookup, emitting the mapped advertiser options
     */
    private fetchDealerAdvertisers(dealerId: string): Observable<UiAdvertisersAutocomplete[]> {
        return this.lookupAdvertisers(dealerId, { limit: SELECTION_PAGE_LIMIT }).pipe(
            map((response) => this.toAdvertiserOptions(response.data)),
            catchError(() => of([] as UiAdvertisersAutocomplete[])),
            tap((options) => this.advertiserOptions.set(options)),
        );
    }
}
