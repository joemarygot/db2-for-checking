/** Angular Imports */
import { Component, computed, input, output, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { CheckboxCardComponent } from '@shared/components/checkbox-card/checkbox-card.component';

/** Third Party Imports */
import { Button, Checkbox, DateRangePicker, Input, Modal } from '@ntv360/component-pantry';

/** Core Imports */
import { AdvertiserProofReportDto } from '@core/services/advertisers/advertisers.interface';

/** Shared Imports */
import { ModalCloseComponent } from '@shared/components/modal-close/modal-close.component';
import { MODAL_BUTTONS } from '@shared/constants/modal-buttons.constants';
import { SVG_ICONS } from '@shared/constants/svg-icons.constants';
import { DateRangeToggleDirective } from '@shared/directives';
import { formatDateOnly } from '@shared/utils';

/** Pop-up that asks for the days and the optional play goal of a Proof of Play Report. */
@Component({
    selector: 'app-proof-report-request-modal',
    standalone: true,
    imports: [
        ModalCloseComponent,
        Button,
        Checkbox,
        DateRangePicker,
        DateRangeToggleDirective,
        FormsModule,
        Input,
        Modal,
        CheckboxCardComponent,
    ],
    templateUrl: './proof-report-request-modal.component.html',
    styleUrl: '../_advertiser-dialog.scss',
})
export class ProofReportRequestModalComponent {
    /** Button looks shared by the modal footers. */
    public modalButtons = MODAL_BUTTONS;

    /** Advertiser name. */
    public advertiserName = input.required<string>();

    /** Emitted with the days and goal when the user generates the report. */
    public requested = output<AdvertiserProofReportDto>();

    /** Emitted when the pop-up should close. */
    public closed = output<void>();

    /** Path to the shared icon sprite. */
    protected spritePath = 'assets/icons/icons-sprite.svg';

    /** Shared icon names. */
    protected icons = SVG_ICONS;

    /** First day picked; null until the user picks days. */
    protected start = signal<Date | null>(null);

    /** Last day picked; null until the user picks days. */
    protected end = signal<Date | null>(null);

    /** Whether the user wants a play goal on the report. */
    protected hasGoal = signal<boolean>(false);

    /** Play goal as typed. */
    protected goal = signal<string>('');

    /** Play goal as a whole number above zero; null while it is empty or not valid. */
    protected goalPlays = computed<number | null>(() => {
        const plays = Number(this.goal().replace(/,/g, '').trim());
        return Number.isInteger(plays) && plays > 0 ? plays : null;
    });

    /** Whether the report can be generated: days are picked and a wanted goal is valid. */
    protected canGenerate = computed<boolean>(
        () => !!this.start() && !!this.end() && (!this.hasGoal() || this.goalPlays() !== null),
    );

    /**
     * Stores the days picked, never past today.
     *
     * @param range - Picked start and end.
     */
    protected onDates(range: { start: Date; end: Date }): void {
        if (!range?.start || !range.end) return;
        const today = new Date();
        this.start.set(range.start);
        this.end.set(range.end > today ? today : range.end);
    }

    /** Forgets the days when the user clears the picker. */
    protected onCleared(): void {
        this.start.set(null);
        this.end.set(null);
    }

    /** Switches the play goal on or off. */
    protected toggleGoal(): void {
        this.hasGoal.update((hasGoal) => !hasGoal);
    }

    /** Asks for the report with the days and goal picked. */
    protected generate(): void {
        const start = this.start();
        const end = this.end();
        if (!start || !end || !this.canGenerate()) return;
        this.requested.emit({
            from: formatDateOnly(start),
            to: formatDateOnly(end),
            goalPlays: this.hasGoal() ? this.goalPlays() : null,
        });
    }
}
