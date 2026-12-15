/** Angular Imports */
import { Component, computed, effect, input, output, signal } from '@angular/core';

/** Third Party Imports */
import { Button, DatePicker, Modal } from '@ntv360/component-pantry';

/** Shared Imports */
import { SVG_ICONS } from '@shared/constants';
import { formatDateMedium } from '@shared/utils';
import { MODAL_BUTTONS } from '@shared/constants/modal-buttons.constants';
import { ModalCloseComponent } from '@shared/components/modal-close/modal-close.component';

/**
 * Strips the time component so two dates compare by calendar day.
 *
 * @param date - Date to normalize.
 * @returns A copy set to local midnight.
 */
function startOfDay(date: Date): Date {
    const clone = new Date(date);
    clone.setHours(0, 0, 0, 0);
    return clone;
}

@Component({
    selector: 'app-edit-install-date-modal',
    standalone: true,
    imports: [ModalCloseComponent, Modal, Button, DatePicker],
    templateUrl: './edit-install-date-modal.component.html',
    styleUrl: './edit-install-date-modal.component.scss',
})
export class EditInstallDateModalComponent {
    /** Button looks shared by the modal footers. */
    public modalButtons = MODAL_BUTTONS;

    /** Whether the modal is shown. */
    public isVisible = input.required<boolean>();

    /** Heading text, mirroring the column being edited (e.g. "Installation Date"). */
    public label = input<string>('Date');

    /** `default` is the single-dealer look; `compact` is the single-host design's 360px card. */
    public variant = input<'default' | 'compact'>('default');

    /** Value currently stored on the license, seeding the picker. */
    public currentDate = input<Date | null>(null);

    /** True while the update request is in flight, disabling the actions. */
    public isSaving = input<boolean>(false);

    /** Message shown when the update failed, so the user can retry without losing the picked date. */
    public errorMessage = input<string | null>(null);

    /** Earliest date the picked value may take, or null when unbounded. */
    public minDate = input<Date | null>(null);

    /** Latest date the picked value may take, or null when unbounded. */
    public maxDate = input<Date | null>(null);

    /** Message shown when the picked date falls outside {@link minDate} / {@link maxDate}. */
    public boundsMessage = input<string>('This date is outside the allowed range.');

    /** Emits the picked date when Save is pressed. */
    public save = output<Date>();

    /** Emits when the modal is dismissed via Cancel. */
    public cancel = output<void>();

    /** Emits when the modal is dismissed via its close control or backdrop. */
    public modalClose = output<void>();

    /** Path to the global SVG sprite. */
    public spritePath = 'assets/icons/icons-sprite.svg';

    /** Icon key map for `<use href>` references. */
    public icons = SVG_ICONS;

    /** Date chosen in the picker, or null until the user picks one. */
    public pickedDate = signal<Date | null>(null);

    /** The date the modal will submit — the fresh pick, falling back to the stored value. */
    public effectiveDate = computed<Date | null>(() => this.pickedDate() ?? this.currentDate());

    /** Compact-variant label overlaid on the picker, which only prints `MM / DD / YYYY`. */
    public displayDate = computed<string | null>(() => {
        const date = this.effectiveDate();
        return date ? formatDateMedium(date) : null;
    });

    /**
     * Bounds message when the resolved date breaks the min/max rule, otherwise null.
     *
     * @remarks Compared at day precision — the picker yields midnight local time, while a stored
     * bound carries the API's time component, so an exact same-day match must still pass.
     */
    public validationError = computed<string | null>(() => {
        const date = this.effectiveDate();
        if (!date) {
            return null;
        }
        const day = startOfDay(date);
        const min = this.minDate();
        const max = this.maxDate();
        if (min && day < startOfDay(min)) {
            return this.boundsMessage();
        }
        if (max && day > startOfDay(max)) {
            return this.boundsMessage();
        }
        return null;
    });

    /**
     * Whether the resolved date differs from the one stored on the license.
     *
     * @remarks Compared at day precision, matching {@link validationError} — the picker yields
     * midnight local time while the stored value carries the API's time component, so picking the
     * date already on the row must still read as no change. Reopening without touching the picker
     * leaves {@link effectiveDate} on the stored value, which lands here as false.
     */
    public hasChanges = computed<boolean>(() => {
        const date = this.effectiveDate();
        if (!date) {
            return false;
        }
        const current = this.currentDate();
        return !current || startOfDay(date).getTime() !== startOfDay(current).getTime();
    });

    /** Save is available once a valid, changed date is resolved and no request is running. */
    public canSave = computed<boolean>(
        () =>
            !this.isSaving() &&
            this.hasChanges() &&
            this.effectiveDate() !== null &&
            this.validationError() === null,
    );

    constructor() {
        // Reopening for a different cell must not carry the previous row's pick over.
        effect(() => {
            if (this.isVisible()) {
                this.pickedDate.set(null);
            }
        });
    }

    /**
     * Records the date chosen in the picker.
     *
     * @param date - The newly selected date.
     * @returns void
     */
    public onDateSelected(date: Date): void {
        this.pickedDate.set(date);
    }

    /**
     * Submits the resolved date to the parent.
     *
     * @returns void
     */
    public onSave(): void {
        const date = this.effectiveDate();
        if (!this.canSave() || !date) {
            return;
        }
        this.save.emit(date);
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
