import { ChangeDetectionStrategy, Component, effect, input, output, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { Button, Input, Modal } from '@ntv360/component-pantry';
import { MODAL_BUTTONS } from '@shared/constants/modal-buttons.constants';
import { ModalCloseComponent } from '@shared/components/modal-close/modal-close.component';

@Component({
    selector: 'app-edit-checklist-modal',
    standalone: true,
    imports: [ModalCloseComponent, Modal, Button, Input, FormsModule],
    templateUrl: './edit-checklist-modal.component.html',
    changeDetection: ChangeDetectionStrategy.Eager,
    styleUrl: './edit-checklist-modal.component.scss',
})
export class EditChecklistModalComponent {
    /** Button looks shared by the modal footers. */
    public modalButtons = MODAL_BUTTONS;

    /** Whether the modal is visible */
    public isVisible = input.required<boolean>();

    /** The initial title to edit */
    public initialTitle = input<string>('');

    /** Emits when the modal should close without saving */
    public cancel = output<void>();

    /** Emits the new title when saving */
    public save = output<string>();

    /** The current value of the title in the input field */
    protected editTitle = signal<string>('');

    /** Sprite path for icons */
    protected spritePath = 'assets/icons/icons-sprite.svg';

    constructor() {
        /**
         * Update the internal signal when the initialTitle input changes
         */
        effect(() => {
            this.editTitle.set(this.initialTitle());
        });
    }

    /**
     * Handles the cancel action
     */
    protected onCancel(): void {
        this.cancel.emit();
    }

    /**
     * Handles the save action
     */
    protected onSave(): void {
        this.save.emit(this.editTitle());
    }
}
