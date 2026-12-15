/** Angular Imports */
import { Component, input, output } from '@angular/core';

/** Shared Imports */
import { ConfirmationModalComponent } from '@shared/components/modals/confirmation-modal/confirmation-modal.component';

/**
 * Confirmation modal shown before navigating away from unsaved work.
 *
 * @remarks
 * Emits `confirm` with `true` when the user chooses to leave and `false` when they
 * stay, so a `canDeactivate` guard can resolve a single promise from either path.
 *
 * A thin wrapper over `ConfirmationModalComponent` that keeps the `confirm`-only API.
 */
@Component({
    selector: 'app-unsaved-modal',
    standalone: true,
    imports: [ConfirmationModalComponent],
    templateUrl: './unsaved-modal.component.html',
})
export class UnsavedModalComponent {
    /** Whether the modal is rendered */
    public isVisible = input<boolean>(false);

    /** Heading text */
    public title = input<string>('Unsaved Changes');

    /** Body copy explaining what will be lost */
    public message = input<string>(
        'Unsaved changes will not be saved once you leave this page. Are you sure you want to proceed?',
    );

    /** Label for the dismiss action */
    public cancelLabel = input<string>('Cancel');

    /** Label for the proceed action */
    public confirmLabel = input<string>('Leave');

    /** Emits `true` to proceed, `false` to stay */
    public confirm = output<boolean>();

    /**
     * Relays the user's choice to the host.
     *
     * @param confirmed - `true` when leaving, `false` when staying.
     */
    public onConfirm(confirmed: boolean): void {
        this.confirm.emit(confirmed);
    }
}
