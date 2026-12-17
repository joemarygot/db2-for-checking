/** Angular Imports */
import { Component, computed, signal } from '@angular/core';

/** Local Imports */
import { IconComponent } from '../../shared/icon/icon.component';
import { ANNOUNCEMENTS, ANNOUNCER, LEGEND, TIME_ZONE, WEEKDAY_LABELS } from './dashboard.constants';
import {
    UIAnnouncement,
    UIAnnouncer,
    UICalendarDay,
    UILegendItem,
    UIRunStatus,
    UITodayRow,
} from './dashboard.interfaces';

/** Dashboard: month calendar of announcements, the speaker device and today's runs. */
@Component({
    selector: 'app-dashboard',
    standalone: true,
    imports: [IconComponent],
    templateUrl: './dashboard.component.html',
    styleUrl: './dashboard.component.scss',
})
export class DashboardComponent {
    /** Today at midnight. */
    private today = this.startOfDay(new Date());

    /** Entries of the calendar legend. */
    public legend: UILegendItem[] = LEGEND;

    /** Short names of the week days. */
    public weekdays = WEEKDAY_LABELS;

    /** Speaker device. */
    public announcer: UIAnnouncer = ANNOUNCER;

    /** Time zone the schedule is shown in. */
    public timeZone = TIME_ZONE;

    /** First day of the shown month. */
    public month = signal<Date>(new Date(this.today.getFullYear(), this.today.getMonth(), 1));

    /** Title of the calendar, e.g. "December 2026". */
    public monthLabel = computed<string>(() =>
        this.month().toLocaleDateString('en-US', { month: 'long', year: 'numeric' }),
    );

    /** Six weeks of cells, Sunday first. */
    public days = computed<UICalendarDay[]>(() => {
        const first = this.month();
        const start = new Date(first.getFullYear(), first.getMonth(), 1 - first.getDay());
        return Array.from({ length: 42 }, (_, i) => {
            const date = new Date(start.getFullYear(), start.getMonth(), start.getDate() + i);
            return {
                date,
                day: date.getDate(),
                isInMonth: date.getMonth() === first.getMonth(),
                isToday: date.getTime() === this.today.getTime(),
                runs: ANNOUNCEMENTS.filter((a) => this.runsOn(a, date)).map(() =>
                    this.statusFor(date),
                ),
            };
        });
    });

    /** Heading of the today card, e.g. "Wednesday, December 16". */
    public todayLabel = this.today.toLocaleDateString('en-US', {
        weekday: 'long',
        month: 'long',
        day: 'numeric',
    });

    /** Announcements that run today. */
    public todayRows: UITodayRow[] = ANNOUNCEMENTS.filter((a) => this.runsOn(a, this.today)).map(
        (a) => ({
            timeRange: `${this.formatTime(a.start, 0)} – ${this.formatTime(a.start, a.minutes)}`,
            title: `${a.title} · Weekdays`,
            detail: `${a.detail} · ${a.repeats}×`,
            status: this.statusFor(this.today, a.start),
        }),
    );

    /**
     * Moves the calendar by whole months.
     *
     * @param step - Months to move, negative for back.
     */
    public moveMonth(step: number): void {
        const m = this.month();
        this.month.set(new Date(m.getFullYear(), m.getMonth() + step, 1));
    }

    /** Shows the month that holds today. */
    public goToday(): void {
        this.month.set(new Date(this.today.getFullYear(), this.today.getMonth(), 1));
    }

    /**
     * Gives the text shown for a run state.
     *
     * @param status - State of the run.
     * @returns Label of the state.
     */
    public statusLabel(status: UIRunStatus): string {
        return this.legend.find((item) => item.status === status)?.label ?? '';
    }

    /**
     * Whether an announcement runs on a date.
     *
     * @param a - The announcement.
     * @param date - Day to check.
     * @returns True when it runs that day.
     */
    private runsOn(a: UIAnnouncement, date: Date): boolean {
        const [y, m, d] = a.startsOn.split('-').map(Number);
        return date >= new Date(y, m - 1, d) && a.weekdays.includes(date.getDay());
    }

    /**
     * State of a run on a day: played before today, upcoming from today on.
     *
     * @param date - Day of the run.
     * @param start - Start time "HH:mm", to compare with now on today.
     * @returns State of the run.
     */
    private statusFor(date: Date, start?: string): UIRunStatus {
        if (date < this.today) {
            return 'played';
        }
        if (start && date.getTime() === this.today.getTime()) {
            const [h, min] = start.split(':').map(Number);
            const now = new Date();
            return now.getHours() * 60 + now.getMinutes() > h * 60 + min ? 'played' : 'upcoming';
        }
        return 'upcoming';
    }

    /**
     * Formats a 24-hour time, plus some minutes, as "5:00 PM".
     *
     * @param time - Time "HH:mm".
     * @param add - Minutes to add.
     * @returns The formatted time.
     */
    private formatTime(time: string, add: number): string {
        const [h, m] = time.split(':').map(Number);
        const date = new Date(2000, 0, 1, h, m + add);
        return date.toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' });
    }

    /**
     * Gives the same day at midnight.
     *
     * @param date - Any time on the day.
     * @returns The day at 00:00.
     */
    private startOfDay(date: Date): Date {
        return new Date(date.getFullYear(), date.getMonth(), date.getDate());
    }
}
