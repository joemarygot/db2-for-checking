/** Angular Imports */
import { Component, computed, effect, inject, OnInit, signal } from '@angular/core';

/** Third Party Imports */
import { Button, Checkbox, Toast } from '@ntv360/component-pantry';

/** Core Imports */
import { CreateHostStateService, CreateHostStepsService, InstallationDateEntry } from '@core';

/** Shared Imports */
import { SVG_ICONS } from '@shared/constants';
import { formatDateOnly } from '@shared/utils';

/** Local Imports */
import { LICENSE_COLOR_PALETTE } from '@features/hosts/constants/set-installation.constant';
import { DateCalendarComponent } from './date-calendar/date-calendar.component';
import {
    INSTALL_LEGEND,
    INSTALL_WEEKDAYS,
    MAX_DAY_TAGS,
    OTHER_HOST_INSTALLS,
    OtherInstallStatus,
} from './set-installation.constants';

/** A license row in the scheduling list: the Step 1 slot + its current assignment. */
interface LicenseScheduleRow {
    /** Client-generated license uuid from Step 1. */
    licenseId: string;
    /** License display name. */
    licenseName: string;
    /** Colour stored on the assignment. */
    color: string;
    /** Current assignment, or `null` while unscheduled. */
    entry: InstallationDateEntry | null;
    /** The assigned date as a local Date (feeds the row's calendar), or `null`. */
    selectedDate: Date | null;
    /** The assigned date formatted for the field (e.g. `Nov 20, 2026`), or an empty string. */
    dateLabel: string;
    /** Whether the row's checkbox is ticked. */
    checked: boolean;
}

/** A host tag inside a calendar day cell. */
interface CalendarTag {
    /** Stable track key. */
    key: string;
    /** Tag status (drives its colour). */
    status: OtherInstallStatus | 'mine';
    /** Host name. */
    name: string;
    /** Number of licenses. */
    count: number;
}

/** One day cell of the month calendar. */
interface CalendarCell {
    /** Stable track key (local `YYYY-MM-DD`). */
    key: string;
    /** The cell's date. */
    date: Date;
    /** Day of month. */
    day: number;
    /** Whether the day belongs to the adjacent month. */
    other: boolean;
    /** Whether the day is today. */
    today: boolean;
    /** Whether the day is before today. */
    past: boolean;
    /** Whether any of this host's licenses is scheduled on the day. */
    on: boolean;
    /** Accessible label. */
    label: string;
    /** Tags shown in the cell. */
    tags: CalendarTag[];
    /** "+N more Hosts" text, or an empty string. */
    more: string;
}

/** Id of the stand-in license scheduled when no license was picked in Step 1. */
const NEW_LICENSE_ID = 'new-license';

/** Name of the stand-in license scheduled when no license was picked in Step 1. */
const NEW_LICENSE_NAME = 'New license (to be assigned)';

/** Popover key of the bulk "Set Date" picker. */
const BULK_POPOVER = 'bulk';

/** Month names for the calendar header. */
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
 * Step 3 — Set Installation Date.
 *
 * @description
 * A licenses checklist (Select all, per-license date field, "Set Date (n)" bulk picker) beside a
 * month calendar that shows this host's scheduled licenses and other hosts' installations.
 * Assignments write straight into the shared draft (`installationDates`); the step is complete
 * once every license has a non-past date.
 *
 * @example
 * <app-set-installation />
 */
@Component({
    selector: 'app-set-installation',
    imports: [Button, Checkbox, DateCalendarComponent, Toast],
    templateUrl: './set-installation.component.html',
    styleUrl: './set-installation.component.scss',
    host: { '(document:click)': 'onDocumentClick($event)' },
})
export class SetInstallationComponent implements OnInit {
    /** Sprite sheet holding the app's SVG icons. */
    protected readonly spritePath = 'assets/icons/icons-sprite.svg';

    /** Icon id lookup for the sprite. */
    protected readonly icons = SVG_ICONS;

    /** Weekday headers of the calendar. */
    protected readonly weekdays = INSTALL_WEEKDAYS;

    /** Popover key of the bulk picker. */
    protected readonly bulkPopover = BULK_POPOVER;

    /** Shared wizard draft store. */
    private state = inject(CreateHostStateService);

    /** Sidebar step engine — receives this step's completed/error status. */
    private stepsService = inject(CreateHostStepsService);

    /** Licenses selected (checked) in Step 1 — only these are scheduled here. */
    protected licenses = computed(() => {
        const selected = this.state.selectedLicenseIds();
        const chosen = this.state
            .hostDetails()
            .numberOfLicense.filter((license) => selected.has(license.licenseId));
        return chosen.length ? chosen : [{ licenseId: NEW_LICENSE_ID, name: NEW_LICENSE_NAME }];
    });

    /** Current installation-date assignments from the draft. */
    protected entries = computed(() => this.state.installationDates());

    /** Ids of the ticked licenses; `null` means every license is ticked. */
    private checkedIds = signal<string[] | null>(null);

    /** Key of the open date popover (`'bulk'` or a license id), or an empty string. */
    protected openPopover = signal<string>('');

    /** First day of the month the calendar is showing. */
    protected viewMonth = signal<Date>(this.startOfMonth(new Date()));

    /** One scheduling row per license, joined with its current assignment. */
    protected rows = computed<LicenseScheduleRow[]>(() => {
        const entries = this.entries();
        const checked = this.checkedLicenseIds();
        return this.licenses().map((license, index) => {
            const entry =
                entries.find((candidate) => candidate.licenseId === license.licenseId) ?? null;
            const selectedDate = entry ? this.toLocalDate(entry.installDate) : null;
            return {
                licenseId: license.licenseId,
                licenseName: license.name,
                color: LICENSE_COLOR_PALETTE[index % LICENSE_COLOR_PALETTE.length],
                entry,
                selectedDate,
                dateLabel: selectedDate ? this.formatLabel(selectedDate) : '',
                checked: checked.includes(license.licenseId),
            };
        });
    });

    /** Count of licenses already scheduled (drives the header summary). */
    protected scheduledCount = computed(() => this.rows().filter((row) => !!row.entry).length);

    /** Count of ticked licenses (drives the "Set Date (n)" label). */
    protected checkedCount = computed(() => this.rows().filter((row) => row.checked).length);

    /** Whether every license is ticked. */
    protected allChecked = computed(
        () => this.rows().length > 0 && this.checkedCount() === this.rows().length,
    );

    /** Whether some, but not all, licenses are ticked. */
    protected someChecked = computed(() => this.checkedCount() > 0 && !this.allChecked());

    /** Host name shown on this host's calendar tags and legend. */
    protected hostLabel = computed(() => this.state.hostDetails().businessName?.trim() || 'This host');

    /** Calendar legend entries, with this host's name on the first. */
    protected legend = computed(() =>
        INSTALL_LEGEND.map((item) =>
            item.key === 'mine' ? { ...item, label: this.hostLabel() } : item,
        ),
    );

    /** Calendar header text, e.g. `November 2026`. */
    protected monthName = computed(() => {
        const month = this.viewMonth();
        return `${MONTH_NAMES[month.getMonth()]} ${month.getFullYear()}`;
    });

    /** Day cells of the shown month, padded to whole weeks. */
    protected cells = computed<CalendarCell[]>(() => {
        const month = this.viewMonth();
        const rows = this.rows();
        const hostLabel = this.hostLabel();
        const today = new Date();
        const todayKey = formatDateOnly(today);
        const firstWeekday = month.getDay();
        const total =
            Math.ceil(
                (firstWeekday + new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate()) /
                    7,
            ) * 7;
        const others = this.otherInstallsByDay(today);
        const cells: CalendarCell[] = [];

        for (let index = 0; index < total; index++) {
            const date = new Date(month.getFullYear(), month.getMonth(), 1 - firstWeekday + index);
            const key = formatDateOnly(date);
            const mine = rows.filter((row) => row.entry?.installDate === key).length;
            const groups = others.get(key) ?? [];
            const tags: CalendarTag[] = [
                ...(mine
                    ? [
                          {
                              key: 'mine',
                              status: 'mine' as const,
                              name: hostLabel,
                              count: mine,
                          },
                      ]
                    : []),
                ...groups,
            ];
            const hidden = tags.length - MAX_DAY_TAGS;
            cells.push({
                key,
                date,
                day: date.getDate(),
                other: date.getMonth() !== month.getMonth(),
                today: key === todayKey,
                past: key < todayKey,
                on: mine > 0,
                label:
                    this.formatLabel(date) +
                    (mine ? `, ${mine} of this host's licenses` : '') +
                    (groups.length ? `, ${groups.length} other installations` : ''),
                tags: tags.slice(0, MAX_DAY_TAGS),
                more: hidden > 0 ? `+${hidden} more ${hidden === 1 ? 'Host' : 'Hosts'}` : '',
            });
        }
        return cells;
    });

    /** Whether unscheduled-license errors are revealed (after a blocked Next). */
    protected revealErrors = signal<boolean>(false);

    /** Count of past-dated entries stripped on entry (drives the cleanup toast). */
    protected removedPastDatesCount = signal<number>(0);

    /** Validation-tick value at mount — earlier blocks must not pre-redden this view. */
    private readonly baselineTick = this.stepsService.validationTick();

    constructor() {
        /** Mirror scheduling completeness into the sidebar stepper's `set-installation` status. */
        effect(() => {
            const complete = this.isComplete();
            this.stepsService.setStepCompleted('set-installation', complete);
            this.stepsService.setStepError('set-installation', !complete && this.revealErrors());
        });

        /** Reveal the unscheduled-license alert when Next blocks here. */
        effect(() => {
            const tick = this.stepsService.validationTick();
            if (tick <= this.baselineTick) return;
            this.revealErrors.set(true);
        });
    }

    public ngOnInit(): void {
        this.cleanPastDates();
        this.cleanOrphanedEntries();
    }

    /** Whether the "Set a date for every license." alert is showing. */
    protected showAlert = computed(() => this.revealErrors() && !this.isComplete());

    /**
     * Toggles one license's checkbox.
     *
     * @param row - The license row.
     */
    protected toggleRow(row: LicenseScheduleRow): void {
        const current = this.checkedLicenseIds();
        this.checkedIds.set(
            row.checked
                ? current.filter((id) => id !== row.licenseId)
                : [...current, row.licenseId],
        );
    }

    /** Ticks every license, or clears them all when every license is already ticked. */
    protected toggleAll(): void {
        this.checkedIds.set(this.allChecked() ? [] : this.licenses().map((l) => l.licenseId));
    }

    /**
     * Opens or closes a date popover.
     *
     * @param key - `'bulk'` or a license id.
     */
    protected togglePopover(key: string): void {
        this.openPopover.set(this.openPopover() === key ? '' : key);
    }

    /**
     * Assigns a date to one license from its own picker.
     *
     * @param row - The license row.
     * @param date - The picked day.
     */
    protected onRowDatePicked(row: LicenseScheduleRow, date: Date): void {
        this.assign([row], date);
    }

    /**
     * Assigns a date to every ticked license from the "Set Date" picker.
     *
     * @param date - The picked day.
     */
    protected onBulkDatePicked(date: Date): void {
        this.assign(
            this.rows().filter((row) => row.checked),
            date,
        );
    }

    /**
     * Assigns a day clicked on the calendar to the ticked licenses (all when none are ticked).
     *
     * @param cell - The clicked day cell.
     */
    protected onCellClick(cell: CalendarCell): void {
        if (cell.past) return;
        const checked = this.rows().filter((row) => row.checked);
        this.assign(checked.length ? checked : this.rows(), cell.date);
    }

    /** Shows the previous month. */
    protected prevMonth(): void {
        this.shiftMonth(-1);
    }

    /** Shows the next month. */
    protected nextMonth(): void {
        this.shiftMonth(1);
    }

    /** Jumps the calendar back to the current month. */
    protected goToday(): void {
        this.viewMonth.set(this.startOfMonth(new Date()));
    }

    /**
     * Closes any open date popover when the click lands outside of one.
     *
     * @param event - The document click.
     */
    protected onDocumentClick(event: Event): void {
        if (!this.openPopover()) return;
        const target = event.target as Element | null;
        if (!target?.closest('.set-installation__poprel')) this.openPopover.set('');
    }

    /**
     * Moves the calendar by whole months.
     *
     * @param delta - Months to move by.
     */
    private shiftMonth(delta: number): void {
        const month = this.viewMonth();
        this.viewMonth.set(new Date(month.getFullYear(), month.getMonth() + delta, 1));
    }

    /**
     * Writes a date into the draft for each given license and closes the popover.
     *
     * @param rows - The licenses to schedule.
     * @param date - The day to schedule them on.
     */
    private assign(rows: LicenseScheduleRow[], date: Date): void {
        const installDate = formatDateOnly(date);
        for (const row of rows) {
            this.state.assignInstallationDate({
                licenseId: row.licenseId,
                licenseName: row.licenseName,
                installDate,
                bgColor: row.color,
            });
        }
        this.openPopover.set('');
    }

    /**
     * Ids of the ticked licenses, resolving the "all ticked" default.
     *
     * @returns The ticked license ids that still exist.
     */
    private checkedLicenseIds(): string[] {
        const ids = this.licenses().map((license) => license.licenseId);
        const checked = this.checkedIds();
        return checked ? checked.filter((id) => ids.includes(id)) : ids;
    }

    /**
     * Groups the dummy other-host installations by day, ordered overdue, scheduled, installed.
     *
     * @param today - The reference "today".
     * @returns Tags keyed by local `YYYY-MM-DD`.
     */
    private otherInstallsByDay(today: Date): Map<string, CalendarTag[]> {
        const order = ['overdue', 'scheduled', 'installed'];
        const byDay = new Map<string, CalendarTag[]>();
        for (const install of OTHER_HOST_INSTALLS) {
            const date = new Date(
                today.getFullYear(),
                today.getMonth(),
                today.getDate() + install.dayOffset,
            );
            const status: OtherInstallStatus =
                install.dayOffset >= 0
                    ? 'scheduled'
                    : install.installed
                      ? 'installed'
                      : 'overdue';
            const key = formatDateOnly(date);
            const tags = byDay.get(key) ?? [];
            tags.push({
                key: `${status}|${install.host}`,
                status,
                name: install.host,
                count: install.licenses,
            });
            byDay.set(key, tags);
        }
        for (const tags of byDay.values()) {
            tags.sort((a, b) => order.indexOf(a.status) - order.indexOf(b.status));
        }
        return byDay;
    }

    /**
     * Whether every license has a scheduled, non-past installation date.
     *
     * @returns `true` when Step 3's completion rule passes.
     */
    private isComplete(): boolean {
        const rows = this.rows();
        if (!rows.length) return false;
        const today = formatDateOnly(new Date());
        return rows.every((row) => !!row.entry && row.entry.installDate >= today);
    }

    /** Strips assignments whose date fell into the past and records how many were removed. */
    private cleanPastDates(): void {
        const today = formatDateOnly(new Date());
        const entries = this.entries();
        const kept = entries.filter((entry) => entry.installDate >= today);
        if (kept.length === entries.length) return;
        this.removedPastDatesCount.set(entries.length - kept.length);
        this.state.setInstallationDates(kept);
    }

    /** Drops assignments whose license no longer exists in the Step 1 draft. */
    private cleanOrphanedEntries(): void {
        const licenseIds = new Set(this.licenses().map((license) => license.licenseId));
        const entries = this.entries();
        const kept = entries.filter((entry) => licenseIds.has(entry.licenseId));
        if (kept.length !== entries.length) this.state.setInstallationDates(kept);
    }

    /**
     * Formats a day as `Nov 20, 2026`.
     *
     * @param date - The day to format.
     * @returns The short label.
     */
    private formatLabel(date: Date): string {
        return `${MONTH_NAMES[date.getMonth()].slice(0, 3)} ${date.getDate()}, ${date.getFullYear()}`;
    }

    /**
     * First day of a date's month.
     *
     * @param date - Any day in the month.
     * @returns Local midnight on the 1st.
     */
    private startOfMonth(date: Date): Date {
        return new Date(date.getFullYear(), date.getMonth(), 1);
    }

    /**
     * Converts a local `YYYY-MM-DD` string into a local-midnight Date.
     *
     * @param dateStr - The stored date string.
     * @returns A Date at local midnight for that calendar day.
     */
    private toLocalDate(dateStr: string): Date {
        const [year, month, day] = dateStr.split('-').map(Number);
        return new Date(year, month - 1, day);
    }
}
