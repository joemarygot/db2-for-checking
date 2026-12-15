/** Angular Imports */
import { Component, computed, input, model, output } from '@angular/core';

/** Third Party Imports */
import { Button, DatePicker, Modal } from '@ntv360/component-pantry';

/** Shared Imports */
import { SVG_ICONS } from '@shared/constants';

/** Local Imports */
import { InstallationModalStep, UIInstallation } from '../../interfaces/installations.interface';
import { formatLongDate, toDayKey } from '../../utils/installations.util';
import { InstallationsProgressBarComponent } from '../installations-progress-bar/installations-progress-bar.component';
import { ModalCloseComponent } from '@shared/components/modal-close/modal-close.component';

/**
 * License modal of the Installations page. The preview step shows the license's checklist
 * progress with a link to its Installation tab; the reschedule step picks a new date.
 */
@Component({
    selector: 'app-installations-license-modal',
    standalone: true,
    imports: [ModalCloseComponent, Button, DatePicker, InstallationsProgressBarComponent, Modal],
    templateUrl: './installations-license-modal.component.html',
    styleUrl: './installations-license-modal.component.scss',
})
export class InstallationsLicenseModalComponent {
    /** The installation shown in the modal. */
    public installation = input.required<UIInstallation>();

    /** Step on show, bound two-way so the page can open straight on the date picker. */
    public step = model<InstallationModalStep>('preview');

    /** Date picked on the reschedule step, kept by the page while the confirmation is open. */
    public pickedDate = model<Date | null>(null);

    /** Emits when the modal is closed. */
    public closed = output<void>();

    /** Emits when Go to License is clicked. */
    public goToLicense = output<void>();

    /** Emits the picked date when Reschedule is clicked on the date step. */
    public rescheduleRequested = output<Date>();

    /** Sprite sheet holding the app's SVG icons. */
    protected readonly spritePath = 'assets/icons/icons-sprite.svg';

    /** Icon id lookup for the sprite. */
    protected readonly icons = SVG_ICONS;

    /** Booked date in full, e.g. `Wednesday, December 10, 2026`. */
    protected readonly scheduledLabel = computed<string>(() =>
        formatLongDate(this.installation().installationDate),
    );

    /** Badge text of the checklist, matching the single license Installation tab. */
    protected readonly progressStatus = computed<'Not Started' | 'In Progress' | 'Completed'>(
        () => {
            const percent = this.installation().progressPercent;
            return percent === 0 ? 'Not Started' : percent === 100 ? 'Completed' : 'In Progress';
        },
    );

    /** Whether the installation can still be moved; installed licenses cannot. */
    protected readonly canReschedule = computed<boolean>(
        () => this.installation().status !== 'installed',
    );

    /** Reschedule is enabled once a date other than the booked one is picked. */
    protected readonly canConfirm = computed<boolean>(() => {
        const picked = this.pickedDate();
        return !!picked && toDayKey(picked) !== this.installation().dayKey;
    });

    /**
     * Records the date picked on the reschedule step.
     *
     * @param date - The picked date.
     */
    protected onDateSelected(date: Date): void {
        this.pickedDate.set(date);
    }

    /** Opens the reschedule step. */
    protected openReschedule(): void {
        this.step.set('reschedule');
    }

    /** Goes back to the preview step, dropping the picked date. */
    protected backToPreview(): void {
        this.pickedDate.set(null);
        this.step.set('preview');
    }

    /** Asks the page to confirm the picked date. */
    protected requestReschedule(): void {
        const picked = this.pickedDate();
        if (picked && this.canConfirm()) this.rescheduleRequested.emit(picked);
    }
}
