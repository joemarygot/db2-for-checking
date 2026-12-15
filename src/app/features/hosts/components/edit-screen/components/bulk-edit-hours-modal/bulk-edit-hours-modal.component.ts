/** Angular Imports */
import { CdkPortal, DomPortalOutlet } from '@angular/cdk/portal';
import {
    AfterViewInit,
    Component,
    computed,
    DOCUMENT,
    inject,
    input,
    linkedSignal,
    OnDestroy,
    output,
    signal,
    viewChild,
} from '@angular/core';
import { FormsModule } from '@angular/forms';

/** Third Party Imports */
import {
    Button,
    Modal,
    Timepicker,
    TimePickerConfig,
    TimeValue,
    ToggleButton,
} from '@ntv360/component-pantry';

/** Shared Imports */
import { SVG_ICONS } from '@shared/constants';

/** Local Imports */
import {
    BULK_DAYS,
    BULK_PREVIEW_CLOSED,
    BULK_PREVIEW_NEXT_DAY,
    BULK_PREVIEW_NO_DAYS,
    BULK_PREVIEW_OPEN_24H,
    BULK_TIME_ERROR,
    CLOSE_ALL_DAY,
    DEFAULT_CLOSE_TIME,
    DEFAULT_OPEN_TIME,
    EDIT_HOST_PICKER_CONFIG,
    OPEN_ALL_DAY,
} from '../../../../constants';
import { BulkDayOption, BulkHoursChange, BulkHoursMode, HourRange } from '../../../../interface';
import { formatTime12h, isOvernightRange, isValidHourRange } from '../../../../utils';
import { ModalCloseComponent } from '@shared/components/modal-close/modal-close.component';

/** Bulk Edit Business Hours popup — applies one set of hours to several days at once. */
@Component({
    selector: 'app-bulk-edit-hours-modal',
    imports: [ModalCloseComponent, CdkPortal, Modal, Button, Timepicker, ToggleButton, FormsModule],
    templateUrl: './bulk-edit-hours-modal.component.html',
    styleUrl: './bulk-edit-hours-modal.component.scss',
})
export class BulkEditHoursModalComponent implements AfterViewInit, OnDestroy {
    /** Body the popup is portalled into. */
    private document = inject(DOCUMENT);

    /** Whether the modal is shown. */
    public isVisible = input<boolean>(false);

    /** Codes of the days currently open in the Hours tab; they start selected. */
    public openDays = input<readonly string[]>([]);

    /** Emitted on close or Cancel. */
    public modalClose = output<void>();

    /** Emitted on Save with the change to apply. */
    public save = output<BulkHoursChange>();

    /** Path to the SVG sprite file. */
    protected readonly spritePath: string = 'assets/icons/icons-sprite.svg';

    /** SVG icon lookup. */
    protected readonly icons: typeof SVG_ICONS = SVG_ICONS;

    /** Day chips, Sunday first. */
    protected readonly dayChips: readonly BulkDayOption[] = BULK_DAYS;

    /** Time picker config for Opening and Closing Hours. */
    protected readonly pickerConfig: Partial<TimePickerConfig> = EDIT_HOST_PICKER_CONFIG;

    /** Codes of the selected days, seeded from the open days. */
    protected readonly selectedDays = linkedSignal<ReadonlySet<string>>(
        () => new Set<string>(this.openDays()),
    );

    /** How the selected days' hours are set. */
    protected readonly hoursMode = signal<BulkHoursMode>('custom');

    /** Opening Hours value. */
    protected readonly openTime = signal<TimeValue>(DEFAULT_OPEN_TIME);

    /** Closing Hours value. */
    protected readonly closeTime = signal<TimeValue>(DEFAULT_CLOSE_TIME);

    /** Whether every day is selected; drives the Select all toggle. */
    protected readonly isAllDaysSelected = computed<boolean>(
        () => this.selectedDays().size === BULK_DAYS.length,
    );

    /** Whether Open 24h or Closed has taken over, disabling the hour fields. */
    protected readonly areHourFieldsDisabled = computed<boolean>(
        () => this.hoursMode() !== 'custom',
    );

    /** The custom hours as a range. */
    private readonly customHourRange = computed<HourRange>(() => ({
        open: this.openTime(),
        close: this.closeTime(),
    }));

    /** Preview text shown until a day is selected. */
    protected readonly noDaysPreview: string = BULK_PREVIEW_NO_DAYS;

    /** Validation message for custom hours that open and close at the same time. */
    protected readonly timeError = computed<string | null>(() =>
        this.hoursMode() === 'custom' && !isValidHourRange(this.customHourRange())
            ? BULK_TIME_ERROR
            : null,
    );

    /** Whether Save can apply — at least one day and no time error. */
    protected readonly canSave = computed<boolean>(
        () => this.selectedDays().size > 0 && !this.timeError(),
    );

    /** Selected days for the preview, in chip order, e.g. `Su, Mo, Tu`. */
    protected readonly previewDays = computed<string>(() =>
        BULK_DAYS.filter((day) => this.selectedDays().has(day.code))
            .map((day) => day.short)
            .join(', '),
    );

    /** Hours for the preview, e.g. `9:00 PM - 2:00 AM (next day)`. */
    protected readonly previewHours = computed<string>(() => {
        const hoursMode = this.hoursMode();
        if (hoursMode === 'closed') return BULK_PREVIEW_CLOSED;
        if (hoursMode === 'open24') return BULK_PREVIEW_OPEN_24H;

        const range = this.customHourRange();
        const hours = `${formatTime12h(range.open)} - ${formatTime12h(range.close)}`;
        return isOvernightRange(range) ? `${hours} ${BULK_PREVIEW_NEXT_DAY}` : hours;
    });

    /** Template rendered into `document.body`, outside the Edit Host modal. */
    private readonly popupPortal = viewChild.required(CdkPortal);

    /** Container appended to `document.body` for the popup; disposing the outlet removes it. */
    private readonly bodyOutletHost: HTMLElement = this.document.createElement('div');

    /** Body-level outlet; the Edit Host modal's transform would trap a nested fixed backdrop. */
    private bodyOutlet: DomPortalOutlet | null = null;

    /**
     * @public
     * @description Moves the popup into its own container at the end of `document.body`.
     */
    public ngAfterViewInit(): void {
        this.document.body.appendChild(this.bodyOutletHost);
        this.bodyOutlet = new DomPortalOutlet(this.bodyOutletHost);
        this.bodyOutlet.attach(this.popupPortal());
    }

    /**
     * @public
     * @description Removes the popup along with its container — never `document.body` itself.
     */
    public ngOnDestroy(): void {
        this.bodyOutlet?.dispose();
    }

    /**
     * @protected
     * @description Toggles one day in the selection.
     * @param code - The day code
     */
    protected toggleDay(code: string): void {
        const updatedDays = new Set<string>(this.selectedDays());
        if (updatedDays.has(code)) updatedDays.delete(code);
        else updatedDays.add(code);
        this.selectedDays.set(updatedDays);
    }

    /**
     * @protected
     * @description Selects or clears every day from the Select all toggle.
     * @param checked - True to select all
     */
    protected toggleAllDays(checked: boolean): void {
        this.selectedDays.set(new Set<string>(checked ? BULK_DAYS.map((day) => day.code) : []));
    }

    /**
     * @protected
     * @description Switches to Open 24h or Closed; pressing the active one returns to custom hours.
     * @param pressedMode - The mode button pressed
     */
    protected toggleHoursMode(pressedMode: Exclude<BulkHoursMode, 'custom'>): void {
        this.hoursMode.set(this.hoursMode() === pressedMode ? 'custom' : pressedMode);
    }

    /**
     * @protected
     * @description Stores a picker change.
     * @param rangeEnd - Which picker changed
     * @param time - The picked time
     */
    protected onTimeChanged(rangeEnd: keyof HourRange, time: TimeValue | null): void {
        if (!time) return;
        (rangeEnd === 'open' ? this.openTime : this.closeTime).set(time);
    }

    /**
     * @protected
     * @description Emits the change for the selected days.
     */
    protected onSave(): void {
        if (!this.canSave()) return;

        const isOpen24 = this.hoursMode() === 'open24';
        this.save.emit({
            days: [...this.selectedDays()],
            mode: this.hoursMode(),
            open: isOpen24 ? OPEN_ALL_DAY : this.openTime(),
            close: isOpen24 ? CLOSE_ALL_DAY : this.closeTime(),
        });
    }
}
