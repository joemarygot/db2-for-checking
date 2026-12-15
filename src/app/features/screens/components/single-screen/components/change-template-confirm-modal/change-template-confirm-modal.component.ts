/** Angular Imports */
import { Component, input, output } from '@angular/core';

/** Shared Imports */
import { ConfirmationModalComponent } from '@shared/components/modals/confirmation-modal/confirmation-modal.component';

/** Change Template Confirmation, opened over the Change Template modal on Save Changes. */
@Component({
    selector: 'app-change-template-confirm-modal',
    standalone: true,
    imports: [ConfirmationModalComponent],
    templateUrl: './change-template-confirm-modal.component.html',
})
export class ChangeTemplateConfirmModalComponent {
    /** Whether the modal is open */
    public isVisible = input.required<boolean>();

    /** Whether the change is being saved, which locks the modal */
    public isSaving = input<boolean>(false);

    /** Emits when the template change is confirmed */
    public confirm = output<void>();

    /** Emits when the modal is cancelled or closed */
    public cancel = output<void>();

    /** Confirms the change, unless it is being saved */
    protected onContinue(): void {
        if (this.isSaving()) return;
        this.confirm.emit();
    }

    /** Cancels, unless the change is being saved */
    protected onCancel(): void {
        if (this.isSaving()) return;
        this.cancel.emit();
    }
}
