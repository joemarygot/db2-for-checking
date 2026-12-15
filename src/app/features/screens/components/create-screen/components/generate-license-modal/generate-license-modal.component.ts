/** Angular Imports */
import { Component, computed, input, linkedSignal, output } from '@angular/core';
import { FormsModule } from '@angular/forms';

/** Third Party Imports */
import { Button, Input, Modal } from '@ntv360/component-pantry';

/** Local Imports */
import {
    CREATE_SCREEN_MAX_GENERATED_LICENSES,
    CREATE_SCREEN_MIN_GENERATED_LICENSES,
} from '@features/screens/constants/create-screen.constants';
import { MODAL_BUTTONS } from '@shared/constants/modal-buttons.constants';
import { ModalCloseComponent } from '@shared/components/modal-close/modal-close.component';

/**
 * Generate Licenses modal of the Publish step: how many licenses to create for the screen's
 * dealer, 1 to 50. Laid out like the one in the host installation flow.
 *
 * @remarks
 * Only collects the count; the caller makes the request and keeps the modal open, with
 * `isGenerating` set, until it finishes.
 */
@Component({
    selector: 'app-create-screen-generate-license-modal',
    standalone: true,
    imports: [ModalCloseComponent, Button, FormsModule, Input, Modal],
    templateUrl: './generate-license-modal.component.html',
    styleUrl: './generate-license-modal.component.scss',
})
export class GenerateLicenseModalComponent {
    /** Button looks shared by the modal footers. */
    public modalButtons = MODAL_BUTTONS;

    /** Whether the modal is open. */
    public isVisible = input.required<boolean>();

    /** Whether the licenses are being generated, which locks the modal. */
    public isGenerating = input<boolean>(false);

    /** Emits when the user closes the modal. */
    public modalClose = output<void>();

    /** Emits the number of licenses to generate. */
    public generate = output<number>();

    /**
     * Count entered in the field (1 to 50), or `null` while it is empty. Starts empty again each
     * time the modal opens or closes.
     */
    protected count = linkedSignal<boolean, number | null>({
        source: this.isVisible,
        computation: () => null,
    });

    /** Lower bound of the count field. */
    protected readonly minLicenses: number = CREATE_SCREEN_MIN_GENERATED_LICENSES;

    /** Upper bound of the count field. */
    protected readonly maxLicenses: number = CREATE_SCREEN_MAX_GENERATED_LICENSES;

    /** Whether the count is a whole number within the allowed range. */
    protected isCountValid = computed<boolean>(() => {
        const count = this.count();
        if (count === null || !Number.isInteger(count)) return false;
        return count >= this.minLicenses && count <= this.maxLicenses;
    });

    /** Whether Generate can't be pressed: the count isn't valid, or licenses are being generated. */
    protected isGenerateDisabled = computed<boolean>(
        () => !this.isCountValid() || this.isGenerating(),
    );

    /**
     * Takes the count typed in the number field.
     *
     * @param value - Raw input value; parsed to a number, or `null` when empty.
     */
    protected onCountChange(value: string | number | null): void {
        this.count.set(value === null || value === '' ? null : Number(value));
    }

    /** Closes the modal, unless licenses are being generated. */
    protected onClose(): void {
        if (this.isGenerating()) return;
        this.modalClose.emit();
    }

    /** Asks for the entered number of licenses. */
    protected onGenerate(): void {
        const count = this.count();
        if (!this.isCountValid() || count === null || this.isGenerating()) return;
        this.generate.emit(count);
    }
}
