/** Angular Imports */
import { Component, input, output, signal } from '@angular/core';

/** Third Party Imports */
import { Checkbox } from '@ntv360/component-pantry';

/** Shared Imports */
import { ConfirmationModalComponent } from '@shared/components/modals/confirmation-modal/confirmation-modal.component';

/**
 * Warns that content being moved/dropped into a folder already exists there, offering to
 * either replace (re-add) the duplicates or skip them.
 *
 * @example
 * <app-duplicate-files-modal
 *     [isVisible]="showDuplicateFilesModal()"
 *     (confirmMove)="onConfirmDuplicateFiles($event)"
 *     (modalClose)="onCancelDuplicateFiles()" />
 */
@Component({
    selector: 'app-duplicate-files-modal',
    standalone: true,
    imports: [ConfirmationModalComponent, Checkbox],
    templateUrl: './duplicate-files-modal.component.html',
    styleUrl: './duplicate-files-modal.component.scss',
})
export class DuplicateFilesModalComponent {
    /** Whether the modal is visible */
    public isVisible = input.required<boolean>();

    /** Names of the contents that already exist in the destination folder */
    public duplicateFileNames = input<string[]>([]);

    /** Emits the "Replace Files" checkbox state when Move is confirmed */
    public confirmMove = output<boolean>();

    /** Emits when the modal is dismissed without moving anything */
    public modalClose = output<void>();

    /** Whether the duplicate content should be replaced instead of skipped */
    protected replaceFiles = signal<boolean>(false);

    /**
     * Toggles the "Replace Files" checkbox.
     *
     * @param checked - The checkbox's new state.
     */
    protected onReplaceFilesChange(checked: boolean): void {
        this.replaceFiles.set(checked);
    }

    /**
     * Dismisses the modal without moving anything.
     */
    protected onCancel(): void {
        this.modalClose.emit();
    }

    /**
     * Confirms the move, carrying whether duplicates should be replaced.
     */
    protected onConfirmMove(): void {
        this.confirmMove.emit(this.replaceFiles());
        this.replaceFiles.set(false);
    }
}
