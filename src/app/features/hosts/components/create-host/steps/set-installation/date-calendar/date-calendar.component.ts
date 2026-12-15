/** Angular Imports */
import { Component, computed, input, linkedSignal, output } from '@angular/core';

/** Shared Imports */
import { SVG_ICONS } from '@shared/constants';

/** One cell of the popover month grid. */
interface DateCalendarCell {
    /** Stable track key. */
    key: string;
    /** Day of month, or `null` for a leading blank. */
    day: number | null;
    /** The cell's date, or `null` for a blank. */
    date: Date | null;
    /** Accessible label, e.g. `November 20, 2026 (today)`. */
    label: string;
    /** Whether this is the selected date. */
    selected: boolean;
    /** Whether this is today. */
    today: boolean;
    /** Whether this is a weekend day. */
    weekend: boolean;
    /** Whether the day is before today. */
    past: boolean;
}

/** Month names for the header and labels. */
const MONTH_NAMES = [
    'January',
    'February',
    'March',
    'April',
    'May',
    'June',
    'July',
    'August',
    'September',
    'October',
    'November',
    'December',
];

/**
 * Compact month calendar used inside the Step 3 date popovers.
 */
@Component({
    selector: 'app-date-calendar',
    templateUrl: './date-calendar.component.html',
    styleUrl: './date-calendar.component.scss',
})
export class DateCalendarComponent {
    /** Currently selected date, or `null`. */
    public value = input<Date | null>(null);

    /** Emits the day the user picks. */
    public picked = output<Date>();

    /** Sprite sheet holding the app's SVG icons. */
    protected readonly spritePath = 'assets/icons/icons-sprite.svg';

    /** Icon id lookup for the sprite. */
    protected readonly icons = SVG_ICONS;

    /** Weekday header labels. */
    protected readonly weekdays = ['Su', 'Mo', 'Tu', 'We', 'Th', 'Fr', 'Sa'];

    /** First day of the month being shown; follows the selected value until the user navigates. */
    protected viewMonth = linkedSignal<Date>(() => {
        const base = this.value() ?? new Date();
        return new Date(base.getFullYear(), base.getMonth(), 1);
    });

    /** Header text, e.g. `November 2026`. */
    protected monthLabel = computed(() => {
        const month = this.viewMonth();
        return `${MONTH_NAMES[month.getMonth()]} ${month.getFullYear()}`;
    });

    /** Leading blanks plus one cell per day of the shown month. */
    protected cells = computed<DateCalendarCell[]>(() => {
        const month = this.viewMonth();
        const year = month.getFullYear();
        const monthIndex = month.getMonth();
        const selected = this.value();
        const now = new Date();
        const todayStart = new Date(now.getFullYear(), now.getMonth(), now.getDate());
        const firstWeekday = month.getDay();
        const count = new Date(year, monthIndex + 1, 0).getDate();
        const cells: DateCalendarCell[] = [];

        for (let blank = 0; blank < firstWeekday; blank++) {
            cells.push({
                key: `blank-${blank}`,
                day: null,
                date: null,
                label: '',
                selected: false,
                today: false,
                weekend: false,
                past: false,
            });
        }
        for (let day = 1; day <= count; day++) {
            const date = new Date(year, monthIndex, day);
            const isToday = date.getTime() === todayStart.getTime();
            const weekday = (firstWeekday + day - 1) % 7;
            cells.push({
                key: `day-${day}`,
                day,
                date,
                label: `${MONTH_NAMES[monthIndex]} ${day}, ${year}${isToday ? ' (today)' : ''}`,
                selected:
                    !!selected &&
                    selected.getFullYear() === year &&
                    selected.getMonth() === monthIndex &&
                    selected.getDate() === day,
                today: isToday,
                weekend: weekday === 0 || weekday === 6,
                past: date.getTime() < todayStart.getTime(),
            });
        }
        return cells;
    });

    /**
     * Moves the shown month.
     *
     * @param delta - Months to move by (negative goes back).
     */
    protected shift(delta: number): void {
        const month = this.viewMonth();
        this.viewMonth.set(new Date(month.getFullYear(), month.getMonth() + delta, 1));
    }

    /**
     * Emits the picked day.
     *
     * @param cell - The clicked day cell.
     */
    protected pick(cell: DateCalendarCell): void {
        if (cell.date && !cell.past) this.picked.emit(cell.date);
    }
}
