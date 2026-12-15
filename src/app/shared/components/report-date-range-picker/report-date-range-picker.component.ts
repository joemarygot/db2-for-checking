/** Angular Imports */
import { DatePipe } from '@angular/common';
import {
    Component,
    computed,
    ElementRef,
    HostListener,
    inject,
    input,
    output,
    Signal,
    signal,
} from '@angular/core';

/** Shared Imports */
import { SVG_ICONS } from '@shared/constants';

/** Local Imports */
import { ButtonComponent } from '../button/button.component';
import {
    CALENDAR_CELLS,
    DAY_MS,
    PANEL_WIDTH,
    WEEKDAY_LABELS,
} from './report-date-range-picker.constants';
import { CalendarDay, PickedDateRange } from './report-date-range-picker.interface';

@Component({
    selector: 'app-report-date-range-picker',
    standalone: true,
    imports: [ButtonComponent, DatePipe],
    templateUrl: './report-date-range-picker.component.html',
    styleUrl: './report-date-range-picker.component.scss',
})
export class ReportDateRangePickerComponent {
    /** Host element, used to tell clicks inside the picker from clicks outside it */
    private host = inject<ElementRef<HTMLElement>>(ElementRef);

    /** Icon sprite lookup */
    public icons = SVG_ICONS;

    /** Path to the shared SVG sprite */
    public spritePath = 'assets/icons/icons-sprite.svg';

    /** Column headings of the month grid */
    public readonly weekdays = WEEKDAY_LABELS;

    /** First day of the applied window, or null when none is applied */
    public start = input<Date | null>(null);

    /** Last day of the applied window, or null when none is applied */
    public end = input<Date | null>(null);

    /** Text shown in the trigger while no window is applied */
    public placeholder = input<string>('Select date range');

    /** Emits the picked window when Apply is clicked */
    public dates = output<PickedDateRange>();

    /** Whether the calendar is open */
    public isOpen = signal<boolean>(false);

    /** Whether the panel hangs from the trigger's right edge, to stay inside the window */
    public alignEnd = signal<boolean>(false);

    /** First day of the month on show */
    public viewMonth = signal<Date>(this.startOfMonth(new Date()));

    /** First day picked since the calendar opened, or null */
    public draftStart = signal<Date | null>(null);

    /** Last day picked since the calendar opened, or null while only the first is picked */
    public draftEnd = signal<Date | null>(null);

    /** Whether a window is applied, so the trigger shows it instead of the placeholder */
    public hasRange: Signal<boolean> = computed(() => !!this.start() && !!this.end());

    /** Whether both ends are picked, so Apply can run */
    public canApply: Signal<boolean> = computed(() => !!this.draftStart() && !!this.draftEnd());

    /** Days in the picked window, both ends included; 0 until both are picked */
    public daysSelected: Signal<number> = computed(() => {
        const start = this.draftStart();
        const end = this.draftEnd();
        if (!start || !end) return 0;

        return Math.round((this.toUtcDay(end) - this.toUtcDay(start)) / DAY_MS) + 1;
    });

    /** The six weeks of cells drawn for {@link viewMonth}, Sunday first */
    public monthDays: Signal<CalendarDay[]> = computed(() => {
        const month = this.viewMonth();
        const start = this.draftStart();
        const end = this.draftEnd();
        const today = this.toUtcDay(new Date());
        const first = new Date(month.getFullYear(), month.getMonth(), 1 - month.getDay());

        return Array.from({ length: CALENDAR_CELLS }, (_, index) => {
            const date = new Date(first.getFullYear(), first.getMonth(), first.getDate() + index);
            const day = this.toUtcDay(date);
            const startDay = start ? this.toUtcDay(start) : null;
            const endDay = end ? this.toUtcDay(end) : null;

            return {
                date,
                label: date.getDate(),
                isCurrentMonth: date.getMonth() === month.getMonth(),
                isToday: day === today,
                isStart: day === startDay,
                isEnd: day === endDay,
                isInRange: startDay !== null && endDay !== null && day >= startDay && day <= endDay,
            };
        });
    });

    /** Opens the calendar on the applied window, or closes it */
    public toggle(): void {
        if (this.isOpen()) {
            this.close();
            return;
        }

        this.draftStart.set(this.start());
        this.draftEnd.set(this.end());
        this.viewMonth.set(this.startOfMonth(this.start() ?? new Date()));
        const { left } = this.host.nativeElement.getBoundingClientRect();
        this.alignEnd.set(left + PANEL_WIDTH > window.innerWidth);
        this.isOpen.set(true);
    }

    /** Closes the calendar, dropping a pick that was not applied */
    public close(): void {
        this.isOpen.set(false);
    }

    /** Shows the month before the one on show */
    public previousMonth(): void {
        this.viewMonth.update((month) => new Date(month.getFullYear(), month.getMonth() - 1, 1));
    }

    /** Shows the month after the one on show */
    public nextMonth(): void {
        this.viewMonth.update((month) => new Date(month.getFullYear(), month.getMonth() + 1, 1));
    }

    /**
     * Picks a day: the first click starts a window, the second ends it, and a third starts over.
     *
     * @param day - The cell that was clicked.
     */
    public selectDay(day: CalendarDay): void {
        const start = this.draftStart();

        if (!start || this.draftEnd() || day.date < start) {
            this.draftStart.set(day.date);
            this.draftEnd.set(null);
            return;
        }

        this.draftEnd.set(day.date);
    }

    /** Emits the picked window and closes the calendar */
    public apply(): void {
        const start = this.draftStart();
        const end = this.draftEnd();
        if (!start || !end) return;

        this.dates.emit({ start, end });
        this.close();
    }

    /**
     * Closes the calendar when a click lands outside the picker.
     *
     * @param event - The document click.
     */
    @HostListener('document:click', ['$event'])
    public onDocumentClick(event: MouseEvent): void {
        if (!this.isOpen()) return;
        if (this.host.nativeElement.contains(event.target as Node)) return;

        this.close();
    }

    /** Closes the calendar on Escape */
    @HostListener('document:keydown.escape')
    public onEscape(): void {
        if (this.isOpen()) this.close();
    }

    /**
     * Reads a date as the first of its month.
     *
     * @param date - Any day in the month.
     * @returns The first of that month, at local midnight.
     */
    private startOfMonth(date: Date): Date {
        return new Date(date.getFullYear(), date.getMonth(), 1);
    }

    /**
     * Reads a date's calendar day as a UTC timestamp, so day counts ignore daylight saving.
     *
     * @param date - The date to read.
     * @returns Midnight UTC of the same year, month and day.
     */
    private toUtcDay(date: Date): number {
        return Date.UTC(date.getFullYear(), date.getMonth(), date.getDate());
    }
}
