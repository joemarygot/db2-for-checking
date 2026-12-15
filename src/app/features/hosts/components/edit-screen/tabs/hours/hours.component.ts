/** Angular Imports */
import { Component, computed, input, linkedSignal, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';

/** Third Party Imports */
import { Timepicker, TimePickerConfig, TimeValue } from '@ntv360/component-pantry';

/** Core Imports */
import { ApiHostLocation } from '@core';

/** Shared Imports */
import { SVG_ICONS } from '@shared/constants';
import { parseBusinessHours } from '@shared/utils';

/** Local Imports */
import {
    BULK_PREVIEW_OPEN_24H,
    EDIT_HOST_PICKER_CONFIG,
    HOURS_OVERLAP_ERROR,
    HOURS_SAME_TIME_ERROR,
} from '../../../../constants';
import { BulkHoursChange, BusinessHourRow, HourRange } from '../../../../interface';
import {
    findOverlappingRanges,
    isAllDayRange,
    isValidHourRange,
    makeBusinessHourRows,
    makeDefaultHourRange,
    toBusinessHoursJson,
} from '../../../../utils';
import { BulkEditHoursModalComponent } from '../../components';

/** Hours tab of the Edit Host modal — per-day business hours with split ranges and bulk edit. */
@Component({
    selector: 'app-hours',
    imports: [Timepicker, FormsModule, BulkEditHoursModalComponent],
    templateUrl: './hours.component.html',
    styleUrl: './hours.component.scss',
})
export class HoursComponent {
    /** The host whose saved hours seed the rows. */
    public hostData = input<ApiHostLocation | null>(null);

    /** Path to the SVG sprite file. */
    protected readonly spritePath: string = 'assets/icons/icons-sprite.svg';

    /** SVG icon lookup. */
    protected readonly icons: typeof SVG_ICONS = SVG_ICONS;

    /** Label shown in place of the time fields on an open-24h day. */
    protected readonly openAllDayLabel: string = BULK_PREVIEW_OPEN_24H;

    /** Time picker config for every range. */
    protected readonly pickerConfig: Partial<TimePickerConfig> = EDIT_HOST_PICKER_CONFIG;

    /** Whether the Bulk Edit Business Hours popup is open. */
    protected readonly isBulkEditOpen = signal<boolean>(false);

    /** One row per weekday, reseeded from the host's saved hours whenever the host changes. */
    protected readonly businessHours = linkedSignal<BusinessHourRow[]>(() =>
        makeBusinessHourRows(parseBusinessHours(this.hostData()?.businessHours)),
    );

    /** Whether the hours were edited since the host loaded; untouched hours are not re-saved. */
    private readonly hasEditedHours = linkedSignal<ApiHostLocation | null, boolean>({
        source: () => this.hostData(),
        computation: () => false,
    });

    /** Codes of the open days, preselected in the Bulk Edit popup. */
    protected readonly openDays = computed<string[]>(() =>
        this.businessHours()
            .filter((row) => row.isOpen)
            .map((row) => row.day),
    );

    /** Indexes of the overlapping ranges, per day row. */
    protected readonly overlappingRanges = computed<Set<number>[]>(() =>
        this.businessHours().map((row) => findOverlappingRanges(row.ranges)),
    );

    /** Error message per day row, or `null` when the day's ranges can be saved. */
    protected readonly dayErrors = computed<(string | null)[]>(() =>
        this.businessHours().map((row, dayIndex) => {
            if (!row.isOpen || row.is24h) return null;
            if (!row.ranges.every(isValidHourRange)) return HOURS_SAME_TIME_ERROR;
            return this.overlappingRanges()[dayIndex].size ? HOURS_OVERLAP_ERROR : null;
        }),
    );

    /** Whether edited hours have an invalid day; blocks Update. Untouched saved hours never block it. */
    public readonly hasErrors = computed<boolean>(
        () => this.hasEditedHours() && this.dayErrors().some((error) => error !== null),
    );

    /**
     * @public
     * @description Serializes the hours for the update, only when they were edited.
     * @returns The `businessHours` JSON, or `undefined` when nothing changed
     */
    public buildBusinessHoursPayload(): string | undefined {
        return this.hasEditedHours() ? toBusinessHoursJson(this.businessHours()) : undefined;
    }

    /**
     * @protected
     * @description Whether a range has a real span and overlaps no other range, which earns it the green checkmark.
     * @param range - The range to check
     * @param dayIndex - Row index of the range's day
     * @param rangeIndex - Index of the range within its day
     * @returns True when the range can be saved
     */
    protected isValidRange(range: HourRange, dayIndex: number, rangeIndex: number): boolean {
        return isValidHourRange(range) && !this.overlappingRanges()[dayIndex].has(rangeIndex);
    }

    /**
     * @protected
     * @description Opens or closes a day from its chip.
     * @param dayIndex - Row index of the day
     */
    protected toggleDay(dayIndex: number): void {
        this.updateRow(dayIndex, (row) => ({ ...row, isOpen: !row.isOpen, is24h: false }));
    }

    /**
     * @protected
     * @description Switches a day between open 24 hours and its time ranges.
     * @param dayIndex - Row index of the day
     */
    protected toggle24h(dayIndex: number): void {
        this.updateRow(dayIndex, (row) => ({ ...row, is24h: !row.is24h }));
    }

    /**
     * @protected
     * @description Adds a split-hours range right after the one whose "+" was pressed.
     * @param dayIndex - Row index of the day
     * @param rangeIndex - Index of the range the new one follows
     */
    protected addRange(dayIndex: number, rangeIndex: number): void {
        this.updateRow(dayIndex, (row) => ({
            ...row,
            ranges: [
                ...row.ranges.slice(0, rangeIndex + 1),
                makeDefaultHourRange(),
                ...row.ranges.slice(rangeIndex + 1),
            ],
        }));
    }

    /**
     * @protected
     * @description Removes an added range from a day with split hours.
     * @param dayIndex - Row index of the day
     * @param rangeIndex - Index of the range to remove
     */
    protected removeRange(dayIndex: number, rangeIndex: number): void {
        this.updateRow(dayIndex, (row) => ({
            ...row,
            ranges: row.ranges.filter((_, index) => index !== rangeIndex),
        }));
    }

    /**
     * @protected
     * @description Stores a time picker change; a range now spanning the whole day switches to 24h.
     * @param dayIndex - Row index of the day
     * @param rangeIndex - Index of the range
     * @param rangeEnd - Which end of the range changed
     * @param time - The picked time
     */
    protected onTimeChanged(
        dayIndex: number,
        rangeIndex: number,
        rangeEnd: keyof HourRange,
        time: TimeValue | null,
    ): void {
        if (!time) return;
        this.updateRow(dayIndex, (row) => {
            const ranges = row.ranges.map((range, index) =>
                index === rangeIndex ? { ...range, [rangeEnd]: time } : range,
            );
            return { ...row, ranges, is24h: isAllDayRange(ranges) };
        });
    }

    /**
     * @protected
     * @description Applies a Bulk Edit save to the chosen days, then closes the popup.
     * @param change - Days and hours picked in the popup
     */
    protected applyBulkEdit(change: BulkHoursChange): void {
        const days = new Set<string>(change.days);

        this.businessHours.update((rows) =>
            rows.map((row) => {
                if (!days.has(row.day)) return row;
                if (change.mode === 'closed') return { ...row, isOpen: false, is24h: false };
                if (change.mode === 'open24') return { ...row, isOpen: true, is24h: true };
                const ranges = [{ open: change.open, close: change.close }];
                return { ...row, isOpen: true, is24h: isAllDayRange(ranges), ranges };
            }),
        );
        this.hasEditedHours.set(true);
        this.isBulkEditOpen.set(false);
    }

    /**
     * @private
     * @description Replaces one day row and marks the hours as edited.
     * @param dayIndex - Row index of the day
     * @param buildRow - Builds the new row from the current one
     */
    private updateRow(dayIndex: number, buildRow: (row: BusinessHourRow) => BusinessHourRow): void {
        this.businessHours.update((rows) =>
            rows.map((row, index) => (index === dayIndex ? buildRow(row) : row)),
        );
        this.hasEditedHours.set(true);
    }
}
