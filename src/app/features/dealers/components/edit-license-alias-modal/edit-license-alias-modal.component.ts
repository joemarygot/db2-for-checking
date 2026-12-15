/** Angular Imports */
import { Component, computed, effect, input, output, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormControl, ReactiveFormsModule } from '@angular/forms';

/** Third Party Imports */
import { Button, Input, Modal } from '@ntv360/component-pantry';

/** Shared Imports */
import { SVG_ICONS } from '@shared/constants';
import { MODAL_BUTTONS } from '@shared/constants/modal-buttons.constants';
import { ModalCloseComponent } from '@shared/components/modal-close/modal-close.component';

@Component({
    selector: 'app-edit-license-alias-modal',
    standalone: true,
    imports: [ModalCloseComponent, Modal, Button, Input, ReactiveFormsModule],
    templateUrl: './edit-license-alias-modal.component.html',
    styleUrl: './edit-license-alias-modal.component.scss',
})
export class EditLicenseAliasModalComponent {
    /** Button looks shared by the modal footers. */
    public modalButtons = MODAL_BUTTONS;

    /** Whether the modal is shown. */
    public isVisible = input.required<boolean>();

    /** Alias currently stored on the license, seeding the input. */
    public currentAlias = input<string>('');

    /** True while the update request is in flight, disabling the actions. */
    public isSaving = input<boolean>(false);

    /** Message shown when the update failed, so the user can retry without retyping. */
    public errorMessage = input<string | null>(null);

    /** Emits the trimmed alias when Save is pressed. */
    public save = output<string>();

    /** Emits when the modal is dismissed via Cancel. */
    public cancel = output<void>();

    /** Emits when the modal is dismissed via its close control or backdrop. */
    public modalClose = output<void>();

    /** Path to the global SVG sprite. */
    public spritePath = 'assets/icons/icons-sprite.svg';

    /** Icon key map for `<use href>` references. */
    public icons = SVG_ICONS;

    /** Bound to the alias field. */
    public aliasControl = new FormControl<string>('', { nonNullable: true });

    /** Mirrors the control's value so the Save button can react to typing. */
    public typedAlias = signal('');

    /** Whether the typed alias differs from the one stored on the license. */
    public hasChanges = computed<boolean>(
        () => this.typedAlias().trim() !== this.currentAlias().trim(),
    );

    /**
     * Save is available once a non-empty alias has actually been changed and no request is running.
     *
     * @remarks Gating on the change as well as the value keeps a reopened modal from resubmitting
     * the alias it was seeded with, which would spend a request to write what is already stored.
     */
    public canSave = computed<boolean>(
        () => !this.isSaving() && this.hasChanges() && this.typedAlias().trim().length > 0,
    );

    constructor() {
        // Reopening for a different row must not carry the previous license's alias over.
        effect(() => {
            if (this.isVisible()) {
                const alias = this.currentAlias();
                this.aliasControl.setValue(alias);
                this.typedAlias.set(alias);
            }
        });

        this.aliasControl.valueChanges
            .pipe(takeUntilDestroyed())
            .subscribe((value) => this.typedAlias.set(value ?? ''));
    }

    /**
     * Submits the trimmed alias to the parent.
     *
     * @returns void
     */
    public onSave(): void {
        if (!this.canSave()) {
            return;
        }
        this.save.emit(this.aliasControl.value.trim());
    }

    /**
     * Dismisses the modal via the Cancel action.
     *
     * @returns void
     */
    public onCancel(): void {
        this.cancel.emit();
    }

    /**
     * Dismisses the modal via its close control.
     *
     * @returns void
     */
    public onClose(): void {
        this.modalClose.emit();
    }
}
