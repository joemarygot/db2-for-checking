/** Angular Imports */
import { Component, computed, DestroyRef, inject, input, output, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import {
    AbstractControl,
    FormControl,
    FormGroup,
    ReactiveFormsModule,
    ValidationErrors,
    Validators,
} from '@angular/forms';

/** Third Party Imports */
import { Button, Input, Modal } from '@ntv360/component-pantry';

/** Core Imports */

/** Local Imports */
import {
    CREATE_PLAYLIST_MODAL_ACTIONS,
    CREATE_PLAYLIST_MODAL_INPUTS,
    CreatePlaylistModalActionId,
} from '@features/playlists/constants';
import { CreatePlaylistFormValue } from '@features/playlists/interfaces';
import { DealerDropdownComponent } from '@shared';
import { ModalCloseComponent } from '@shared/components/modal-close/modal-close.component';
import { SVG_ICONS } from '@shared/constants';
import { MODAL_BUTTONS } from '@shared/constants/modal-buttons.constants';

/**
 * Validator that requires a control's value to contain more than just whitespace.
 *
 * @param control - The control being validated.
 * @returns A `required` error when the value is blank, otherwise `null`.
 */
function noWhitespaceValidator(control: AbstractControl): ValidationErrors | null {
    return (control.value || '').trim().length === 0 ? { required: true } : null;
}

/**
 * Create Playlist modal.
 *
 * @description
 * Collects the playlist name, an optional description and the dealer assignment.
 * Carries over the fill-information step of the create-playlist stepper without the
 * stepper itself. The parent owns visibility and whatever happens after confirm.
 *
 * @remarks
 * The dealer dropdown emits the owner id as a plain string for single-select, so
 * `assignToDealer` holds the picked dealer's owner id.
 *
 * @example
 * <app-create-playlist-modal
 *     [isVisible]="showCreatePlaylistModal()"
 *     (modalClose)="onCreatePlaylistModalClose()"
 *     (create)="onCreatePlaylistConfirm($event)" />
 */
@Component({
    selector: 'app-create-playlist-modal',
    standalone: true,
    imports: [
        ModalCloseComponent,
        Button,
        DealerDropdownComponent,
        Input,
        Modal,
        ReactiveFormsModule,
    ],
    templateUrl: './create-playlist-modal.component.html',
    styleUrl: './create-playlist-modal.component.scss',
})
export class CreatePlaylistModalComponent {
    /** Button looks shared by the modal footers. */
    public modalButtons = MODAL_BUTTONS;

    /** Manages automatic cleanup of subscriptions */
    private destroyRef = inject(DestroyRef);

    /** Controls modal visibility. Required by the parent. */
    public isVisible = input.required<boolean>();

    /** Whether a create request is in flight; shows the Create button's loading state. */
    public isCreating = input<boolean>(false);

    /** Emitted when the modal is dismissed by the user. */
    public modalClose = output<void>();

    /** Emitted when the user confirms creation with the required fields filled. */
    public create = output<CreatePlaylistFormValue>();

    /** Shared sprite path for the inline close icon */
    public spritePath = 'assets/icons/icons-sprite.svg';

    /** Sprite icon lookup */
    public icons = SVG_ICONS;

    /** Create playlist modal inputs constant */
    protected createPlaylistInputs = CREATE_PLAYLIST_MODAL_INPUTS;

    /** Create playlist modal footer buttons constant */
    protected createPlaylistActions = CREATE_PLAYLIST_MODAL_ACTIONS;

    /** Display name of the currently selected dealer, carried in the emitted `create` value */
    private selectedDealerName = signal<string>('');

    /** Form group for the playlist creation */
    protected createPlaylistForm = new FormGroup({
        playlistName: new FormControl('', [Validators.required, noWhitespaceValidator]),
        playlistDescription: new FormControl(''),
        assignToDealer: new FormControl<string | null>(null, [Validators.required]),
    });

    /** Mirrors the raw form value so the submit state recomputes on every edit */
    private formValue = signal(this.createPlaylistForm.getRawValue());

    /**
     * Whether the Create action is blocked.
     * The description is optional, so only the name and the dealer assignment gate it.
     */
    protected isCreateDisabled = computed<boolean>(() => {
        const value = this.formValue();
        const hasName = !!value.playlistName?.trim();
        const hasDealer = !!value.assignToDealer?.trim();

        return !hasName || !hasDealer;
    });

    constructor() {
        this.createPlaylistForm.valueChanges
            .pipe(takeUntilDestroyed(this.destroyRef))
            .subscribe(() => {
                this.formValue.set(this.createPlaylistForm.getRawValue());
            });
    }

    /**
     * Records the dealer dropdown's current selection label, so it can ride along in the
     * `create` output without a lookup later.
     *
     * @param selection - The dealer dropdown's current selection.
     */
    protected onDealerSelectionChange(selection: { label: string; value: string }[] | null): void {
        this.selectedDealerName.set(selection?.[0]?.label ?? '');
    }

    /**
     * Gets the error message for a form control.
     *
     * @param controlName - The name of the control.
     * @returns The error message, or an empty string when the control is valid or untouched.
     */
    protected getErrorMessage(controlName: string): string {
        const control = this.createPlaylistForm.get(controlName);

        if (control?.touched && control?.invalid && control.errors?.['required'])
            return 'This field is required';

        return '';
    }

    /**
     * Runs the footer button behaviour for the given action.
     *
     * @param actionId - The identifier of the clicked footer button.
     * @returns {void}
     */
    protected onAction(actionId: CreatePlaylistModalActionId): void {
        if (actionId === 'create') {
            this.onCreate();
            return;
        }

        this.onClose();
    }

    /**
     * Whether the given footer button is blocked.
     * Only the create action is gated; cancel stays available at all times.
     *
     * @param actionId - The identifier of the footer button being rendered.
     * @returns True when the button should render disabled.
     */
    protected isActionDisabled(actionId: CreatePlaylistModalActionId): boolean {
        return actionId === 'create' && (this.isCreateDisabled() || this.isCreating());
    }

    /**
     * Emits the trimmed form value to the parent when the required fields are filled.
     *
     * @returns {void}
     */
    protected onCreate(): void {
        if (this.isCreateDisabled()) return;

        const value = this.createPlaylistForm.getRawValue();

        this.create.emit({
            playlistName: (value.playlistName ?? '').trim(),
            playlistDescription: (value.playlistDescription ?? '').trim(),
            ownerId: value.assignToDealer ?? '',
            ownerName: this.selectedDealerName(),
        });
    }

    /**
     * Emits `modalClose` so the parent can hide the modal.
     *
     * @returns {void}
     */
    protected onClose(): void {
        this.modalClose.emit();
    }
}
