/** Angular Imports */
import { Component, effect, input, output, signal, untracked } from '@angular/core';
import { FormsModule } from '@angular/forms';

/** Third Party Imports */
import { Button, Input, Modal, Textarea } from '@ntv360/component-pantry';
import { MODAL_BUTTONS } from '@shared/constants/modal-buttons.constants';
import { ModalCloseComponent } from '@shared/components/modal-close/modal-close.component';

/** Shape emitted when the user confirms playlist creation. */
export interface CreatePlaylistForm {
    /** The playlist name (required). */
    name: string;

    /** The playlist description (required). */
    description: string;
}

/** Maximum characters allowed in the description field. */
const DESCRIPTION_MAX_LENGTH = 250;

/**
 * Create-New-Playlist modal.
 *
 * @description
 * A lightweight modal collecting a name and (optional) description for a new
 * playlist. Emits {@link CreatePlaylistForm} on confirm and resets itself when
 * hidden. The parent owns visibility and the actual create call.
 *
 * @example
 * <app-create-playlist-modal
 *     [isVisible]="showCreatePlaylistModal()"
 *     (modalClose)="onCreatePlaylistModalClose()"
 *     (create)="onCreatePlaylist($event)" />
 */
@Component({
    selector: 'app-create-playlist-modal',
    standalone: true,
    imports: [ModalCloseComponent, Button, FormsModule, Input, Modal, Textarea],
    templateUrl: './create-playlist-modal.component.html',
    styleUrl: './create-playlist-modal.component.scss',
})
export class CreatePlaylistModalComponent {
    /** Button looks shared by the modal footers. */
    public modalButtons = MODAL_BUTTONS;

    /** Controls modal visibility. Required by the parent. */
    public isVisible = input.required<boolean>();

    /** True while the create call is in flight (parent-driven). */
    public isCreating = input<boolean>(false);

    /** Emitted when the modal is closed by the user. */
    public modalClose = output<void>();

    /** Emitted when the user confirms creation with a valid form. */
    public create = output<CreatePlaylistForm>();

    /** Character limit forwarded to the description textarea. */
    protected readonly descriptionMaxLength = DESCRIPTION_MAX_LENGTH;

    /** Current form state. */
    public form = signal<CreatePlaylistForm>({ name: '', description: '' });

    constructor() {
        // Reset the form whenever the modal is hidden.
        effect(() => {
            const visible = this.isVisible();
            untracked(() => {
                if (!visible) this.form.set({ name: '', description: '' });
            });
        });
    }

    /** True when a non-empty name is entered (the description is optional). */
    get isFormValid(): boolean {
        return !!this.form().name.trim();
    }

    /** True while the submit button cannot be actioned. */
    get isSubmitDisabled(): boolean {
        return !this.isFormValid || this.isCreating();
    }

    /**
     * Updates the playlist name in the form.
     *
     * @param value - The new name value.
     * @returns {void}
     */
    protected onNameChange(value: string): void {
        this.form.update((f) => ({ ...f, name: value }));
    }

    /**
     * Updates the playlist description in the form.
     *
     * @param value - The new description value.
     * @returns {void}
     */
    protected onDescriptionChange(value: string): void {
        this.form.update((f) => ({ ...f, description: value }));
    }

    /**
     * Emits the trimmed form to the parent when valid.
     *
     * @returns {void}
     */
    protected onCreate(): void {
        if (!this.isFormValid || this.isCreating()) return;
        const { name, description } = this.form();
        this.create.emit({ name: name.trim(), description: description.trim() });
    }

    /**
     * Emits `modalClose` unless a create call is in flight.
     *
     * @returns {void}
     */
    protected onClose(): void {
        if (this.isCreating()) return;
        this.modalClose.emit();
    }
}
