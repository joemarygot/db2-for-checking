/** Angular Imports */
import { Component, effect, input, output, signal } from '@angular/core';

/** Third Party Imports */
import { Checkbox } from '@ntv360/component-pantry';

/** Shared Imports */
import { ConfirmationModalComponent } from '@shared/components/modals/confirmation-modal/confirmation-modal.component';

/** Dealer shown in the impersonate confirmation. */
export interface ImpersonateDealerInfo {
    /** Backend dealer id used to scope impersonation. Optional in legacy callers. */
    dealerId?: string;

    /** Business name, named in the confirmation message. */
    businessName: string;

    /** Status label of the dealer. */
    status: string;

    /** Dealer alias. */
    dealerAlias: string;

    /** Location line of the dealer. */
    address: string;

    /** Number of active hosts. */
    activeHosts: number;

    /** Number of licenses. */
    licenses: number;

    /** Address of the dealer's picture. */
    imageUrl?: string;
}

/** Warning that asks the admin to confirm impersonating a dealer account. */
@Component({
    selector: 'app-impersonate-modal',
    standalone: true,
    imports: [ConfirmationModalComponent, Checkbox],
    templateUrl: './impersonate-modal.component.html',
    styleUrl: './impersonate-modal.component.scss',
})
export class ImpersonateModalComponent {
    /** Whether the modal is open. */
    public isVisible = input.required<boolean>();

    /** Dealer to impersonate. */
    public dealer = input<ImpersonateDealerInfo>({
        businessName: 'Business Name',
        status: 'Active',
        dealerAlias: '',
        address: '',
        activeHosts: 0,
        licenses: 0,
        imageUrl: '',
    });

    /** Emitted when the modal is dismissed. */
    public modalClose = output<void>();

    /** Emitted with the dealer when Impersonate is clicked. */
    public confirm = output<ImpersonateDealerInfo>();

    /** Emitted when Cancel is clicked. */
    public cancel = output<void>();

    /** Whether the audit acknowledgement is ticked, which enables Impersonate. */
    public acknowledged = signal(false);

    constructor() {
        effect(() => {
            if (this.isVisible()) this.acknowledged.set(false);
        });
    }

    /**
     * Stores the acknowledgement checkbox.
     *
     * @param checked - Whether the box is ticked.
     */
    protected onAckChange(checked: boolean): void {
        this.acknowledged.set(checked);
    }

    /** Dismisses the modal. */
    protected onClose(): void {
        this.modalClose.emit();
    }

    /** Starts the impersonation once acknowledged. */
    protected onConfirm(): void {
        if (!this.acknowledged()) return;
        this.confirm.emit(this.dealer());
    }

    /** Cancels the impersonation. */
    protected onCancel(): void {
        this.cancel.emit();
    }
}
