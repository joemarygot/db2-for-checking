/** Angular Imports */
import { Component, computed, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';

/** Third Party Imports */
import {
    Button,
    Modal,
    Popover,
    PopoverConfig,
    TimePickerConfig,
    Timepicker,
    TimeValue,
    ToggleButton,
} from '@ntv360/component-pantry';

/** Core Imports */
import { BusinessDayHours, CreateHostStateService } from '@core';

/** Local Imports */
import { validateDayHours } from '../../utils/business-hours.util';
import { MODAL_BUTTONS } from '@shared/constants/modal-buttons.constants';
import { ModalCloseComponent } from '@shared/components/modal-close/modal-close.component';

/**
 * Per-day business-hours editor for the create-host form.
 *
 * @description
 * Renders the seven days with an open/closed toggle, a 24-hour toggle, and one or
 * more open→close periods per day, each edited with `ntv-timepicker` (12-hour). Edits
 * are written straight back into the shared {@link CreateHostStateService} draft as
 * `HH:mm` strings, so the Step 1 Signal Form re-validates the `businessHours` rules
 * (`close > open`, no overlaps) as the user picks times.
 */
@Component({
    selector: 'app-business-hours',
    imports: [ModalCloseComponent, Button, FormsModule, Modal, Popover, Timepicker, ToggleButton],
    templateUrl: './business-hours.component.html',
    styleUrl: './business-hours.component.scss',
})
export class BusinessHoursComponent {
    /** Button looks shared by the modal footers. */
    public modalButtons = MODAL_BUTTONS;

    /** Shared host-details draft store. */
    private state = inject(CreateHostStateService);

    /**
     * Cache of `HH:mm` → {@link TimeValue} so each template binding keeps a stable
     * object reference. Without this, {@link toTimeValue} returns a fresh object on
     * every change-detection pass, which makes the `ngModel` input on `ntv-timepicker`
     * look perpetually "changed" and spins an infinite write-value loop (UI freeze).
     */
    private readonly timeValueCache = new Map<string, TimeValue>();

    /** Stable timepicker config (single reference to avoid re-triggering change detection). */
    protected readonly pickerConfig: Partial<TimePickerConfig> = { border: true };

    /** Stable error-state config — red border + text when the day's periods are invalid. */
    protected readonly pickerConfigError: Partial<TimePickerConfig> = {
        border: true,
        isError: true,
    };

    /** Stable popover config for the inline error tooltip (teleports to body — no overflow). */
    protected readonly popoverConfig: PopoverConfig = {
        placement: 'left',
        arrow: false,
        offset: 12,
        trigger: 'manual',
        closeOnClickOutside: false,
        closeOnEscape: false,
        maxWidth: '320px',
    };

    /** Current seven-day hours configuration from the draft. */
    protected days = computed<BusinessDayHours[]>(() => this.state.hostDetails().businessHours);

    /** Number of days currently marked open (drives the "X of 7 days open" subtitle). */
    protected readonly openCount = computed<number>(
        () => this.days().filter((day) => day.enabled).length,
    );

    /**
     * Per-day validation message, or `null` when the day is valid.
     *
     * @param day - The day to validate.
     * @returns The error message for the day, or `null`.
     */
    protected dayError(day: BusinessDayHours): string | null {
        return validateDayHours(day);
    }

    /**
     * Short, control-level tooltip for a day's validation error, or `null` when valid.
     *
     * @remarks
     * Drives the inline red info icon shown beside each period row — concise and free of
     * the day-name prefix used by {@link dayError}.
     *
     * @param day - The day to validate.
     * @returns A short error label, or `null` when the day is valid.
     */
    protected errorTooltip(day: BusinessDayHours): string | null {
        const error = validateDayHours(day);
        if (!error) return null;
        if (error.includes('overlap')) return 'Overlapping time ranges';
        if (error.includes('close time')) return 'Closing time must be after opening time';
        if (error.includes('valid')) return 'Enter valid open and close times';
        return 'Add at least one time period';
    }

    /** Day pill labels for the bulk-edit modal (Sun → Sat). */
    protected readonly bulkDayLabels = ['S', 'M', 'T', 'W', 'TH', 'F', 'S'];

    /** Two-letter day labels used in the bulk preview (Sun → Sat). */
    private readonly bulkPreviewLabels = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'];

    /** Most periods a single day can hold. */
    protected readonly maxPeriods = 2;

    /** Whether the bulk-edit modal is open. */
    protected readonly bulkOpen = signal(false);

    /** Indices of the days selected for bulk application. */
    protected readonly bulkSelectedDays = signal<Set<number>>(new Set());

    /** Most recently toggled day index (drives the focus ring), or null. */
    protected readonly bulkLastToggled = signal<number | null>(null);

    /** Bulk open time as an `HH:mm` string. */
    protected readonly bulkOpenTime = signal('09:00');

    /** Bulk close time as an `HH:mm` string. */
    protected readonly bulkCloseTime = signal('17:00');

    /** Hours mode applied to the selected days. */
    protected readonly bulkMode = signal<'custom' | 'open24' | 'closed'>('custom');

    /** Open time shown in the picker — pinned to midnight (12:00 AM) while in 24-hour mode. */
    protected readonly bulkDisplayOpen = computed<string>(() =>
        this.bulkMode() === 'open24' ? '00:00' : this.bulkOpenTime(),
    );

    /** Close time shown in the picker — pinned to 11:59 PM while in 24-hour mode. */
    protected readonly bulkDisplayClose = computed<string>(() =>
        this.bulkMode() === 'open24' ? '23:59' : this.bulkCloseTime(),
    );

    /** Whether every day is currently selected in the bulk modal. */
    protected readonly bulkAllSelected = computed(
        () => this.bulkSelectedDays().size === this.days().length && this.days().length > 0,
    );

    /**
     * Validation message for the bulk custom window (close must be after open),
     * or `null` when valid or not in custom mode.
     */
    protected readonly bulkTimeError = computed<string | null>(() => {
        if (this.bulkMode() !== 'custom') return null;
        const open = this.toMinutes(this.bulkOpenTime());
        const close = this.toMinutes(this.bulkCloseTime());
        if (Number.isNaN(open) || Number.isNaN(close)) return 'Enter valid open and close times';
        if (close <= open) return 'Closing time must be after opening time';
        return null;
    });

    /** Preview of the days the bulk change applies to, e.g. `Mo, Tu`. */
    protected readonly bulkPreviewDays = computed<string>(() => {
        const selected = [...this.bulkSelectedDays()].sort((a, b) => a - b);
        if (!selected.length) return 'No days selected';
        return selected.map((i) => this.bulkPreviewLabels[i]).join(', ');
    });

    /** Preview of the hours the bulk change applies, e.g. `09:00 AM - 05:00 PM`. */
    protected readonly bulkPreviewHours = computed<string>(() => {
        const mode = this.bulkMode();
        if (mode === 'closed') return 'Closed';
        if (mode === 'open24') return 'Open 24 hours';
        return `${this.formatDisplay(this.bulkOpenTime())} - ${this.formatDisplay(this.bulkCloseTime())}`;
    });

    /**
     * Opens the bulk-edit modal with a fresh selection and default window.
     *
     * @returns {void}
     */
    protected bulkAdd(): void {
        this.bulkSelectedDays.set(new Set());
        this.bulkLastToggled.set(null);
        this.bulkOpenTime.set('09:00');
        this.bulkCloseTime.set('17:00');
        this.bulkMode.set('custom');
        this.bulkOpen.set(true);
    }

    /**
     * Closes the bulk-edit modal without applying changes.
     *
     * @returns {void}
     */
    protected closeBulk(): void {
        this.bulkOpen.set(false);
    }

    /**
     * Toggles a single day's membership in the bulk selection.
     *
     * @param index - Day index (0 = Sunday).
     * @returns {void}
     */
    protected toggleBulkDay(index: number): void {
        const next = new Set(this.bulkSelectedDays());
        next.has(index) ? next.delete(index) : next.add(index);
        this.bulkSelectedDays.set(next);
        this.bulkLastToggled.set(index);
    }

    /**
     * Selects or clears every day in the bulk selection.
     *
     * @param checked - When `true`, selects all days; otherwise clears.
     * @returns {void}
     */
    protected toggleBulkAll(checked: boolean): void {
        this.bulkSelectedDays.set(checked ? new Set(this.days().map((_, i) => i)) : new Set());
        this.bulkLastToggled.set(null);
    }

    /**
     * Sets the bulk hours mode. Selecting the active mode returns to `custom`.
     *
     * @param mode - The mode to apply (`open24` or `closed`).
     * @returns {void}
     */
    protected setBulkMode(mode: 'open24' | 'closed'): void {
        this.bulkMode.set(this.bulkMode() === mode ? 'custom' : mode);
    }

    /**
     * Writes a bulk timepicker selection back as an `HH:mm` string.
     *
     * @param edge - Which edge of the window changed.
     * @param time - The selected time, or `null` when cleared.
     * @returns {void}
     */
    protected onBulkTimeChanged(edge: 'open' | 'close', time: TimeValue | null): void {
        if (!time) return;
        const value = `${String(time.hours).padStart(2, '0')}:${String(time.minutes).padStart(2, '0')}`;
        (edge === 'open' ? this.bulkOpenTime : this.bulkCloseTime).set(value);
    }

    /**
     * Applies the bulk change to every selected day, then closes the modal.
     *
     * @remarks
     * `closed` disables the day; `open24` sets a `00:00`→`23:59` period; `custom`
     * applies the chosen open/close window. Unselected days are left untouched.
     *
     * @returns {void}
     */
    protected applyBulk(): void {
        const selected = this.bulkSelectedDays();
        if (!selected.size || this.bulkTimeError()) return;

        const mode = this.bulkMode();
        const next = this.days().map((day, i) => {
            if (!selected.has(i)) return day;
            if (mode === 'closed') return { ...day, enabled: false };
            const is24Hours = mode === 'open24';
            const periods = is24Hours
                ? [{ open: '00:00', close: '23:59' }]
                : [{ open: this.bulkOpenTime(), close: this.bulkCloseTime() }];
            return { ...day, enabled: true, is24Hours, periods };
        });
        this.state.setBusinessHours(next);
        this.closeBulk();
    }

    /**
     * Converts an `HH:mm` string to minutes-since-midnight for comparison.
     *
     * @param value - A 24-hour `HH:mm` string.
     * @returns Minutes since midnight, or `NaN` when malformed.
     */
    private toMinutes(value: string): number {
        const [rawHour, rawMinute] = String(value ?? '').split(':');
        const hours = Number(rawHour);
        const minutes = Number(rawMinute);
        if (Number.isNaN(hours) || Number.isNaN(minutes)) return Number.NaN;
        return hours * 60 + minutes;
    }

    /**
     * Formats an `HH:mm` string into a 12-hour display label (e.g. `09:00 AM`).
     *
     * @param value - A 24-hour `HH:mm` string.
     * @returns The 12-hour display label.
     */
    private formatDisplay(value: string): string {
        const [rawHour, rawMinute] = String(value ?? '').split(':');
        const hour = Number(rawHour) || 0;
        const minute = Number(rawMinute) || 0;
        const period = hour < 12 ? 'AM' : 'PM';
        const hour12 = hour % 12 === 0 ? 12 : hour % 12;
        return `${String(hour12).padStart(2, '0')}:${String(minute).padStart(2, '0')} ${period}`;
    }

    /**
     * Toggles whether the host is open on a given day.
     *
     * @param index - Day index (0 = Sunday).
     * @returns {void}
     */
    protected toggleDay(index: number): void {
        this.mutate(index, (day) => ({ ...day, enabled: !day.enabled }));
    }

    /**
     * Toggles the 24-hour flag for a day, normalising periods to `00:00`→`23:59`.
     *
     * @param index - Day index.
     * @returns {void}
     */
    protected toggle24(index: number): void {
        this.mutate(index, (day) => {
            const is24Hours = !day.is24Hours;
            return {
                ...day,
                is24Hours,
                periods: is24Hours ? [{ open: '00:00', close: '23:59' }] : day.periods,
            };
        });
    }

    /**
     * Appends an empty period to a day.
     *
     * @param index - Day index.
     * @returns {void}
     */
    protected addPeriod(index: number): void {
        this.mutate(index, (day) => {
            if (day.periods.length >= this.maxPeriods) return day;
            const last = day.periods[day.periods.length - 1];
            const open = last && last.close < '17:00' ? '17:00' : '19:00';
            return { ...day, periods: [...day.periods, { open, close: '21:00' }] };
        });
    }

    /**
     * Removes a period from a day (keeps at least one).
     *
     * @param index - Day index.
     * @param periodIndex - Period index to remove.
     * @returns {void}
     */
    protected removePeriod(index: number, periodIndex: number): void {
        this.mutate(index, (day) => ({
            ...day,
            periods: day.periods.filter((_, i) => i !== periodIndex),
        }));
    }

    /**
     * Updates one edge (open/close) of a period.
     *
     * @param index - Day index.
     * @param periodIndex - Period index.
     * @param edge - Which time to update.
     * @param value - New `HH:mm` value from the time input.
     * @returns {void}
     */
    protected updatePeriod(
        index: number,
        periodIndex: number,
        edge: 'open' | 'close',
        value: string,
    ): void {
        this.mutate(index, (day) => ({
            ...day,
            periods: day.periods.map((period, i) =>
                i === periodIndex ? { ...period, [edge]: value } : period,
            ),
        }));
    }

    /**
     * Converts a stored `HH:mm` string into a {@link TimeValue} for the timepicker.
     *
     * @param value - A 24-hour `HH:mm` string.
     * @returns The equivalent `{ hours, minutes }`.
     */
    protected toTimeValue(value: string): TimeValue {
        const key = String(value ?? '');
        const cached = this.timeValueCache.get(key);
        if (cached) return cached;

        const [rawHour, rawMinute] = key.split(':');
        const time: TimeValue = { hours: Number(rawHour) || 0, minutes: Number(rawMinute) || 0 };
        this.timeValueCache.set(key, time);
        return time;
    }

    /**
     * Writes a timepicker selection back to the draft as an `HH:mm` string.
     *
     * @param index - Day index.
     * @param periodIndex - Period index.
     * @param edge - Which time changed.
     * @param time - The selected time, or `null` when cleared.
     * @returns {void}
     */
    protected onTimeChanged(
        index: number,
        periodIndex: number,
        edge: 'open' | 'close',
        time: TimeValue | null,
    ): void {
        if (!time) return;
        const value = `${String(time.hours).padStart(2, '0')}:${String(time.minutes).padStart(2, '0')}`;
        this.updatePeriod(index, periodIndex, edge, value);
    }

    /**
     * Applies a transform to a single day and writes the result back to the draft.
     *
     * @param index - Day index to transform.
     * @param transform - Pure mapper producing the updated day.
     * @returns {void}
     */
    private mutate(index: number, transform: (day: BusinessDayHours) => BusinessDayHours): void {
        const next = this.days().map((day, i) => (i === index ? transform(day) : day));
        this.state.setBusinessHours(next);
    }
}
