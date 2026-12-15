/** Angular Imports */
import { Component, computed, DestroyRef, inject, input, signal } from '@angular/core';
import { takeUntilDestroyed, toObservable } from '@angular/core/rxjs-interop';
import { catchError, combineLatest, delay, of, switchMap } from 'rxjs';

/** Core Imports */
import { ExportService } from '@core';
import { ApiAdvertiser } from '@core/services/advertisers/advertisers.interface';
import { AdvertisersService } from '@core/services/advertisers/advertisers.service';

/** Shared Imports */
import {
    NtvTableCellDirective,
    TableComponent,
    TableToolbarComponent,
    ToastService,
} from '@shared';
import { ConfirmationModalComponent } from '@shared/components/modals/confirmation-modal/confirmation-modal.component';
import { SEARCH_MIN_LENGTH } from '@shared/constants';

/** Local Imports */
import {
    DEALER_ADVERTISER_COLUMNS,
    DEALER_ADVERTISER_PAGE_SIZE,
    DEALER_ADVERTISER_SEARCH_FIELDS,
    DEALER_ADVERTISER_SEARCH_PLACEHOLDER,
    DEALER_ADVERTISER_TOOLBAR_BUTTONS,
} from '../../constants/single-dealer-advertiser-table.constants';
import { SingleDealerAdvertiserRow } from './dealer-advertisers-tab.interfaces';
import { mapDealerAdvertiserToRow } from './dealer-advertisers-tab.utils';

/** Advertisers tab of the single dealer page: the dealer's advertisers, searchable and removable. */
@Component({
    selector: 'app-dealer-advertisers-tab',
    standalone: true,
    imports: [
        ConfirmationModalComponent,
        NtvTableCellDirective,
        TableComponent,
        TableToolbarComponent,
    ],
    templateUrl: './dealer-advertisers-tab.component.html',
    styleUrl: './dealer-advertisers-tab.component.scss',
})
export class DealerAdvertisersTabComponent {
    /** Source of the dealer's advertisers. */
    private advertisersService = inject(AdvertisersService);

    /** Writes the Excel export. */
    private exportService = inject(ExportService);

    /** Success and error messages. */
    private toastService = inject(ToastService);

    /** Ends subscriptions with the component. */
    private destroyRef = inject(DestroyRef);

    /** Id of the dealer whose advertisers are listed. */
    public dealerId = input.required<string>();

    /** Table columns. */
    public columns = DEALER_ADVERTISER_COLUMNS;

    /** Toolbar buttons. */
    public toolbarButtons = DEALER_ADVERTISER_TOOLBAR_BUTTONS;

    /** Search box placeholder. */
    public searchPlaceholder = DEALER_ADVERTISER_SEARCH_PLACEHOLDER;

    /** Advertisers loaded so far. */
    private advertisers = signal<ApiAdvertiser[]>([]);

    /** Total matching the current search. */
    public totalCount = signal<number>(0);

    /** Whether the table is loading. */
    public isLoading = signal<boolean>(true);

    /** Advertiser awaiting delete confirmation. */
    public pendingDelete = signal<SingleDealerAdvertiserRow | null>(null);

    /** Current search term. */
    private searchTerm = signal<string>('');

    /** Number of rows requested; "Show More" raises it by one page. */
    private limit = signal<number>(DEALER_ADVERTISER_PAGE_SIZE);

    /** Bumped to reload. */
    private refreshTrigger = signal<number>(0);

    /** Table rows. */
    public rows = computed<SingleDealerAdvertiserRow[]>(() =>
        this.advertisers().map(mapDealerAdvertiserToRow),
    );

    /** Starts the advertisers stream. */
    constructor() {
        this.initStream();
    }

    /**
     * Applies a search once it is long enough.
     *
     * @param term - Text from the search box.
     */
    public onSearch(term: string): void {
        const trimmed = term.trim();
        this.limit.set(DEALER_ADVERTISER_PAGE_SIZE);
        this.searchTerm.set(trimmed.length >= SEARCH_MIN_LENGTH ? trimmed : '');
    }

    /** Loads the next page of rows. */
    public onShowMore(): void {
        if (this.advertisers().length >= this.totalCount()) return;
        this.limit.update((limit) => limit + DEALER_ADVERTISER_PAGE_SIZE);
    }

    /**
     * Runs a toolbar button.
     *
     * @param action - Button name.
     */
    public onToolbarAction(action: string): void {
        if (action === 'Export') {
            this.exportService.exportToExcel(this.rows(), 'Dealer Advertisers', this.columns);
        }
    }

    /**
     * Asks to confirm a row's delete button.
     *
     * @param event - Action name and row.
     */
    public onActionClick(event: { action: string; row: SingleDealerAdvertiserRow }): void {
        if (event.action === 'delete') this.pendingDelete.set(event.row);
    }

    /** Deletes the confirmed advertiser. */
    public confirmDelete(): void {
        const row = this.pendingDelete();
        if (!row) return;
        this.pendingDelete.set(null);
        this.advertisersService
            .delete(row.id)
            .pipe(takeUntilDestroyed(this.destroyRef))
            .subscribe({
                next: () => {
                    this.toastService.success(`${row.advertiserName} deleted`);
                    this.refreshTrigger.update((count) => count + 1);
                },
                error: () => this.toastService.error('The advertiser could not be deleted'),
            });
    }

    /** Reloads the list whenever the dealer, search, page size or refresh count changes. */
    private initStream(): void {
        combineLatest([
            toObservable(computed(() => this.dealerId())),
            toObservable(this.searchTerm),
            toObservable(this.limit),
            toObservable(this.refreshTrigger),
        ])
            .pipe(
                delay(0),
                switchMap(([dealerId, search, limit]) => {
                    this.isLoading.set(true);
                    return this.advertisersService
                        .getDealerAdvertisers(dealerId, {
                            page: 1,
                            limit,
                            ...(search
                                ? { search, searchFields: [...DEALER_ADVERTISER_SEARCH_FIELDS] }
                                : {}),
                        })
                        .pipe(catchError(() => of(null)));
                }),
                takeUntilDestroyed(this.destroyRef),
            )
            .subscribe({
                next: (response) => {
                    this.advertisers.set(response?.data ?? []);
                    this.totalCount.set(response?.meta.pagination.totalCount ?? 0);
                    this.isLoading.set(false);
                },
            });
    }
}
