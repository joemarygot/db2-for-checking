/** Angular Imports */
import { DatePipe } from '@angular/common';
import { Component, computed, DestroyRef, effect, inject, input, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';

/** Third Party Imports */
import { Modal } from '@ntv360/component-pantry';
import { catchError, EMPTY, of } from 'rxjs';

/** Core Imports */
import { ApiUserAssignedDealer, UsersService } from '@core';
import { ApiDealerInformation } from '@core/services/dealer/dealer.interface';
import { DealerService } from '@core/services/dealer/dealer.service';

/** Shared Imports */
import { BaseQueryParams, ButtonComponent, NtvTableCellDirective, TableComponent } from '@shared';
import { ConfirmationModalComponent } from '@shared/components/modals/confirmation-modal/confirmation-modal.component';
import { PaginationInfoComponent } from '@shared/components/table/components/pagination-info/pagination-info.component';
import { ToastService } from '@shared/components/toast/toast.service';
import { fetchAllBatch, withLoading } from '@shared/utils';

/** Local Imports */
import { SINGLE_USER_DEALERS_TABLE_COLUMNS } from '@features/users/constants';
import { SelectedDealer } from '@features/users/interfaces';
import { SINGLE_USER_DEALERS_PAGE_SIZE } from '../../single-user.constants';

@Component({
    selector: 'app-user-dealers',
    imports: [
        ButtonComponent,
        ConfirmationModalComponent,
        DatePipe,
        Modal,
        NtvTableCellDirective,
        PaginationInfoComponent,
        TableComponent,
    ],
    templateUrl: './dealers.component.html',
    styleUrl: './dealers.component.scss',
})
export class DealersComponent {
    /** Users API. */
    private readonly userService = inject(UsersService);

    /** Dealers API, used to list the dealers that can be added. */
    private readonly dealerService = inject(DealerService);

    /** Shows the add and remove messages. */
    private readonly toastService = inject(ToastService);

    /** Tears down subscriptions when the component is destroyed. */
    private readonly destroyRef = inject(DestroyRef);

    /** Dealer Admin whose dealers are shown. */
    public readonly userId = input.required<string>();

    /** Columns of the dealers table. */
    protected readonly tableColumns = SINGLE_USER_DEALERS_TABLE_COLUMNS;

    /** True while the assigned dealers load. */
    protected readonly isLoading = signal<boolean>(false);

    /** True while an add or remove request is running. */
    protected readonly isSaving = signal<boolean>(false);

    /** Dealers assigned to the admin. */
    protected readonly assignedDealers = signal<ApiUserAssignedDealer[]>([]);

    /** Text typed in the assigned dealers search. */
    protected readonly search = signal<string>('');

    /** How many rows the table shows before Show More. */
    protected readonly visibleCount = signal<number>(SINGLE_USER_DEALERS_PAGE_SIZE);

    /** Assigned dealers matching the search. */
    protected readonly filteredDealers = computed<ApiUserAssignedDealer[]>(() => {
        const term = this.search().trim().toLowerCase();
        if (!term) return this.assignedDealers();
        return this.assignedDealers().filter(
            (dealer) =>
                dealer.businessName.toLowerCase().includes(term) ||
                (dealer.alias ?? '').toLowerCase().includes(term),
        );
    });

    /** Rows shown in the table. */
    protected readonly visibleDealers = computed<ApiUserAssignedDealer[]>(() =>
        this.filteredDealers().slice(0, this.visibleCount()),
    );

    /** Dealer waiting for the remove confirmation, or null. */
    protected readonly dealerToRemove = signal<ApiUserAssignedDealer | null>(null);

    /** Message of the remove confirmation. */
    protected readonly removeMessage = computed<string>(
        () =>
            `Remove ${this.dealerToRemove()?.businessName ?? 'this dealer'} from this Dealer Admin?`,
    );

    /** Whether the Add Dealers dialog is open. */
    protected readonly isAddDialogOpen = signal<boolean>(false);

    /** True while the dealers offered by the dialog load. */
    protected readonly isLoadingAllDealers = signal<boolean>(false);

    /** Every dealer, loaded the first time the dialog opens. */
    protected readonly allDealers = signal<SelectedDealer[]>([]);

    /** Text typed in the Add Dealers dialog search. */
    protected readonly dialogSearch = signal<string>('');

    /** Dealer ids ticked in the Add Dealers dialog. */
    protected readonly pendingIds = signal<string[]>([]);

    /** Dealers the dialog offers: not assigned yet and matching the dialog search. */
    protected readonly availableDealers = computed<SelectedDealer[]>(() => {
        const assignedIds = new Set(this.assignedDealers().map((dealer) => dealer.dealerId));
        const term = this.dialogSearch().trim().toLowerCase();
        return this.allDealers().filter(
            (dealer) =>
                !assignedIds.has(dealer.value) &&
                (!term ||
                    dealer.label.toLowerCase().includes(term) ||
                    (dealer.alias ?? '').toLowerCase().includes(term)),
        );
    });

    constructor() {
        effect(() => {
            const id = this.userId();
            this.userService
                .getAssignedDealers(id)
                .pipe(
                    withLoading(this.isLoading),
                    catchError(() => EMPTY),
                    takeUntilDestroyed(this.destroyRef),
                )
                .subscribe((response) => this.assignedDealers.set(response.data));
        });
    }

    /**
     * Updates the assigned dealers search and shows the first page again.
     *
     * @param value - The typed text.
     */
    protected onSearch(value: string): void {
        this.search.set(value);
        this.visibleCount.set(SINGLE_USER_DEALERS_PAGE_SIZE);
    }

    /** Shows the next page of rows. */
    protected onShowMore(): void {
        this.visibleCount.update((count) => count + SINGLE_USER_DEALERS_PAGE_SIZE);
    }

    /** Opens the Add Dealers dialog with nothing ticked, loading the dealers the first time. */
    protected openAddDialog(): void {
        this.pendingIds.set([]);
        this.dialogSearch.set('');
        this.isAddDialogOpen.set(true);
        if (!this.allDealers().length) this.loadAllDealers();
    }

    /** Closes the Add Dealers dialog without adding anything. */
    protected closeAddDialog(): void {
        this.isAddDialogOpen.set(false);
    }

    /**
     * Ticks or unticks a dealer in the Add Dealers dialog.
     *
     * @param dealerId - The dealer to toggle.
     */
    protected togglePending(dealerId: string): void {
        this.pendingIds.update((ids) =>
            ids.includes(dealerId) ? ids.filter((id) => id !== dealerId) : [...ids, dealerId],
        );
    }

    /**
     * Whether a dealer is ticked in the Add Dealers dialog.
     *
     * @param dealerId - The dealer to check.
     * @returns True when the dealer is ticked.
     */
    protected isPending(dealerId: string): boolean {
        return this.pendingIds().includes(dealerId);
    }

    /** Assigns the ticked dealers and closes the dialog. */
    protected addSelected(): void {
        const dealerIds = this.pendingIds();
        if (!dealerIds.length) return;

        this.userService
            .assignDealers(this.userId(), { dealerIds })
            .pipe(
                withLoading(this.isSaving),
                catchError(() => {
                    this.toastService.error('Dealers could not be assigned');
                    return EMPTY;
                }),
                takeUntilDestroyed(this.destroyRef),
            )
            .subscribe((response) => {
                this.assignedDealers.set(response.data);
                this.isAddDialogOpen.set(false);
                this.toastService.success(
                    `${dealerIds.length} ${dealerIds.length === 1 ? 'dealer' : 'dealers'} assigned`,
                );
            });
    }

    /**
     * Handles a table row action; Delete asks to confirm removing the dealer.
     *
     * @param event - The action name and the row it was clicked on.
     */
    protected onActionClick(event: { action: string; row: ApiUserAssignedDealer }): void {
        if (event.action === 'Delete') this.askRemove(event.row);
    }

    /**
     * Asks to confirm removing a dealer.
     *
     * @param dealer - The dealer to remove.
     */
    protected askRemove(dealer: ApiUserAssignedDealer): void {
        this.dealerToRemove.set(dealer);
    }

    /** Closes the remove confirmation without removing. */
    protected cancelRemove(): void {
        this.dealerToRemove.set(null);
    }

    /** Removes the dealer waiting for confirmation. */
    protected confirmRemove(): void {
        const dealer = this.dealerToRemove();
        if (!dealer) return;

        this.userService
            .unassignDealer(this.userId(), dealer.dealerId)
            .pipe(
                withLoading(this.isSaving),
                catchError(() => {
                    this.toastService.error('Dealer could not be removed');
                    return EMPTY;
                }),
                takeUntilDestroyed(this.destroyRef),
            )
            .subscribe((response) => {
                this.assignedDealers.set(response.data);
                this.dealerToRemove.set(null);
                this.toastService.success(`${dealer.businessName} removed`);
            });
    }

    /** Loads every dealer the admin can be assigned to. */
    private loadAllDealers(): void {
        fetchAllBatch(
            (params: BaseQueryParams) => this.dealerService.getAll(params),
            {} as BaseQueryParams,
        )
            .pipe(
                withLoading(this.isLoadingAllDealers),
                catchError(() => of([] as ApiDealerInformation[])),
                takeUntilDestroyed(this.destroyRef),
            )
            .subscribe((dealers) =>
                this.allDealers.set(
                    dealers.map((dealer) => ({
                        label: dealer.clientInformation.businessName,
                        value: dealer.clientInformation.ownerId,
                        alias: dealer.clientInformation.alias,
                        hostCount: dealer.hosts?.total ?? 0,
                        licenseCount: dealer.licenses?.total ?? 0,
                    })),
                ),
            );
    }
}
