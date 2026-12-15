/** Angular Imports */
import { Component, computed, DestroyRef, effect, inject, signal, untracked } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';

/** Third Party Imports */
import { Modal } from '@ntv360/component-pantry';
import { catchError, of } from 'rxjs';

/** Core Imports */
import { CreateUserStepsService } from '@core';
import { ApiDealerInformation } from '@core/services/dealer/dealer.interface';
import { DealerService } from '@core/services/dealer/dealer.service';

/** Shared Imports */
import { BaseQueryParams, ButtonComponent } from '@shared';
import { ToastService } from '@shared/components/toast/toast.service';
import { fetchAllBatch, withLoading } from '@shared/utils';

/** Local Imports */
import { SelectDealerStepRoles, SelectedDealer } from '@features/users/interfaces';

@Component({
    selector: 'app-select-dealer',
    imports: [ButtonComponent, Modal],
    templateUrl: './select-dealer.component.html',
    styleUrl: './select-dealer.component.scss',
})
export class SelectDealerComponent {
    /** Wizard state, including the draft the assigned dealers are saved to. */
    private createUserStepsService = inject(CreateUserStepsService);

    /** Loads the dealers that can be assigned. */
    private dealerService = inject(DealerService);

    /** Shows the "dealers assigned" message. */
    private toastService = inject(ToastService);

    /** Tears down the dealer request with the component. */
    private destroyRef = inject(DestroyRef);

    /** Role being created. */
    protected selectedUserRole = this.createUserStepsService.selectedUserType;

    /** Whether the dealer list is loading. */
    protected isLoadingDealers = signal<boolean>(false);

    /** Every dealer that can be assigned. */
    protected allDealers = signal<SelectedDealer[]>([]);

    /** Dealers assigned to the new user. */
    protected selectedDealers = signal<SelectedDealer[]>([]);

    /** Whether Next was pressed and at least one dealer is assigned, or null before that. */
    protected hasSelectedDealers = signal<boolean | null>(null);

    /** Text typed in the assigned dealers search. */
    protected assignedSearch = signal<string>('');

    /** Assigned dealers matching the search. */
    protected filteredAssignedDealers = computed<SelectedDealer[]>(() =>
        this.filterDealers(this.selectedDealers(), this.assignedSearch()),
    );

    /** Whether the Add Dealers dialog is open. */
    protected isAddDialogOpen = signal<boolean>(false);

    /** Text typed in the Add Dealers dialog search. */
    protected dialogSearch = signal<string>('');

    /** Dealer ids ticked in the Add Dealers dialog. */
    protected pendingIds = signal<string[]>([]);

    /** Dealers the dialog offers: not assigned yet and matching the dialog search. */
    protected availableDealers = computed<SelectedDealer[]>(() => {
        const assignedIds = new Set(this.selectedDealers().map((dealer) => dealer.value));
        const unassigned = this.allDealers().filter((dealer) => !assignedIds.has(dealer.value));
        return this.filterDealers(unassigned, this.dialogSearch());
    });

    /** "Showing X of Y dealers" text under the table. */
    protected showingText = computed<string>(() => {
        const total = this.selectedDealers().length;
        return `Showing ${this.filteredAssignedDealers().length} of ${total} ${total === 1 ? 'dealer' : 'dealers'}`;
    });

    constructor() {
        effect(() => {
            const role = this.selectedUserRole()?.id as SelectDealerStepRoles;
            if (!role || (role as string) === 'none') return;

            untracked(() => {
                const savedDealers =
                    this.createUserStepsService.getDraft(role)['select-dealer']?.selectedDealers ??
                    [];
                this.selectedDealers.set(savedDealers);
            });
        });

        this.loadDealers();
    }

    /** Opens the Add Dealers dialog with nothing ticked. */
    protected openAddDialog(): void {
        this.pendingIds.set([]);
        this.dialogSearch.set('');
        this.isAddDialogOpen.set(true);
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
        const ids = new Set(this.pendingIds());
        const added = this.allDealers().filter((dealer) => ids.has(dealer.value));
        if (!added.length) return;

        this.commitDealers([...this.selectedDealers(), ...added]);
        this.toastService.success(
            `${added.length} ${added.length === 1 ? 'dealer' : 'dealers'} assigned`,
        );
        this.isAddDialogOpen.set(false);
    }

    /**
     * Removes a dealer from the assigned list.
     *
     * @param dealer - The dealer to remove.
     */
    protected removeDealer(dealer: SelectedDealer): void {
        this.commitDealers(this.selectedDealers().filter((item) => item.value !== dealer.value));
    }

    /**
     * Checks that at least one dealer is assigned.
     *
     * @returns True when at least one dealer is assigned.
     */
    public validateSelectDealer(): boolean | null {
        this.hasSelectedDealers.set(this.selectedDealers().length > 0);
        return this.hasSelectedDealers();
    }

    /** Saves the assigned dealers to the draft. */
    public saveInformation(): void {
        const userRole = this.createUserStepsService.selectedUserType()
            ?.id as SelectDealerStepRoles;
        this.createUserStepsService.updateStep(userRole, 'select-dealer', {
            selectedDealers: this.selectedDealers(),
        });
    }

    /**
     * Sets the assigned dealers, saves them to the draft and unlocks or locks the later steps.
     *
     * @param dealers - The new assigned dealer list.
     */
    private commitDealers(dealers: SelectedDealer[]): void {
        this.selectedDealers.set(dealers);

        const role = this.selectedUserRole()?.id as SelectDealerStepRoles;
        if (!role || (role as string) === 'none') return;

        this.createUserStepsService.patchDraftStep(role, 'select-dealer', {
            selectedDealers: dealers,
        });

        if (dealers.length) {
            this.createUserStepsService.setValidStep();
        } else {
            this.createUserStepsService.setInvalidStep(
                this.createUserStepsService.currentStepIndex(),
            );
        }
    }

    /**
     * Keeps dealers whose name or alias contains the search text.
     *
     * @param dealers - The dealers to filter.
     * @param search - The search text.
     * @returns The matching dealers.
     */
    private filterDealers(dealers: SelectedDealer[], search: string): SelectedDealer[] {
        const term = search.trim().toLowerCase();
        if (!term) return dealers;
        return dealers.filter(
            (dealer) =>
                dealer.label.toLowerCase().includes(term) ||
                (dealer.alias ?? '').toLowerCase().includes(term),
        );
    }

    /** Loads every dealer the new user can be assigned to. */
    private loadDealers(): void {
        fetchAllBatch(
            (params: BaseQueryParams) => this.dealerService.getAll(params),
            {} as BaseQueryParams,
        )
            .pipe(
                withLoading(this.isLoadingDealers),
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
