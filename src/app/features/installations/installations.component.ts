/** Angular Imports */
import { Component, DestroyRef, OnInit, computed, inject, signal, viewChild } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Router } from '@angular/router';

/** Core Imports */
import { AuthService } from '@core';
import { InstallationsService } from '@core/services/installations/installations.service';

/** Shared Imports */
import {
    ConfirmationModalComponent,
    FilterDropdownComponent,
    FilterOption,
    NtvTableCellDirective,
    PickedDateRange,
    ReportDateRangePickerComponent,
    StatsCardComponent,
    TableComponent,
    TableToolbarButton,
    TableToolbarComponent,
    ToastService,
} from '@shared';
import { SVG_ICONS } from '@shared/constants';
import { ExternalFilterChip, TableColumn } from '@shared/interfaces';
import { formatDateOnly, withLoading } from '@shared/utils';

/** Local Imports */
import { InstallationsCalendarComponent } from './components/installations-calendar/installations-calendar.component';
import { InstallationsDayPanelComponent } from './components/installations-day-panel/installations-day-panel.component';
import { InstallationsLicenseModalComponent } from './components/installations-license-modal/installations-license-modal.component';
import { InstallationsProgressBarComponent } from './components/installations-progress-bar/installations-progress-bar.component';
import {
    INSTALLATION_ACCENT_COLORS,
    INSTALLATION_COLUMNS,
    INSTALLATION_DEALER_SEARCH_PLACEHOLDER,
    INSTALLATION_FILTER_STATUS_LABELS,
    INSTALLATION_MONTHS,
    INSTALLATION_PLAYER_STATUSES,
    INSTALLATION_SEARCH_PLACEHOLDER,
    INSTALLATION_STATUS_LABELS,
    INSTALLATION_STATUS_ORDER,
    INSTALLATION_TABLE_TAGS,
    INSTALLATION_UPCOMING_CHIPS,
    buildInstallationStats,
} from './constants/installations.constants';
import {
    InstallationCalendarCell,
    InstallationFilters,
    InstallationHostGroup,
    InstallationModalStep,
    InstallationUpcomingFilter,
    InstallationView,
    UIInstallation,
} from './interfaces/installations.interface';
import {
    buildCalendarCells,
    classifyInstallation,
    compareInstallations,
    formatLongDate,
    formatShortDate,
    groupByHost,
    mapInstallation,
    matchesInstallation,
    matchesUpcoming,
    pluralize,
    startOfDay,
    toDayKey,
} from './utils/installations.util';

/** Id prefix of the Status filter options. */
const STATUS_PREFIX = 'status:';

/** Id prefix of the Player Status filter options. */
const PLAYER_PREFIX = 'player:';

/** Id prefix of the Dealer Alias filter options. */
const ALIAS_PREFIX = 'alias:';

/** Label of the Expired status option, which only exists in the list view. */
const EXPIRED_LABEL = INSTALLATION_FILTER_STATUS_LABELS.expired;

@Component({
    selector: 'app-installations',
    standalone: true,
    imports: [
        ConfirmationModalComponent,
        FilterDropdownComponent,
        InstallationsCalendarComponent,
        InstallationsDayPanelComponent,
        InstallationsLicenseModalComponent,
        InstallationsProgressBarComponent,
        NtvTableCellDirective,
        ReportDateRangePickerComponent,
        StatsCardComponent,
        TableComponent,
        TableToolbarComponent,
    ],
    templateUrl: './installations.component.html',
    styleUrl: './installations.component.scss',
})
export class InstallationsComponent implements OnInit {
    /** Destroy ref used to tear down the fetch with `takeUntilDestroyed`. */
    private destroyRef = inject(DestroyRef);

    /** Installations API service. */
    private installationsService = inject(InstallationsService);

    /** Current user, used to tell admins from dealers. */
    private authService = inject(AuthService);

    /** Router, used to open licenses and hosts. */
    private router = inject(Router);

    /** Toast service, used for the export message. */
    private toastService = inject(ToastService);

    /** The toolbar, used to empty its search box when the page resets the search. */
    private toolbar = viewChild(TableToolbarComponent);

    /** The Filter by dropdown, handed to the toolbar for its chips row. */
    protected filterDropdown = viewChild(FilterDropdownComponent);

    /** Today at local midnight, fixed for the life of the page. */
    private readonly today = startOfDay(new Date());

    /** Sprite sheet holding the app's SVG icons. */
    protected readonly spritePath = 'assets/icons/icons-sprite.svg';

    /** Icon id lookup for the sprite. */
    protected readonly icons = SVG_ICONS;

    /** Legend beside the table title. */
    protected readonly tableTags = INSTALLATION_TABLE_TAGS;

    /** Row rail colours keyed by status label. */
    protected readonly accentColors = INSTALLATION_ACCENT_COLORS;

    /** Every installation the user can see, mapped for the page. */
    private installations = signal<UIInstallation[]>([]);

    /** Whether the installations are loading. */
    public isLoading = signal<boolean>(true);

    /** Whether the calendar or the list is on show. */
    public view = signal<InstallationView>('calendar');

    /** First day of the month on show in the calendar. */
    private month = signal<Date>(new Date(this.today.getFullYear(), this.today.getMonth(), 1));

    /** Day open in the side panel, or null when it is closed. */
    public selectedDay = signal<Date | null>(this.today);

    /** Text typed in the search box. */
    public searchTerm = signal<string>('');

    /** Installation date window picked in the toolbar, or null for any date. */
    public selectedDateRange = signal<PickedDateRange | null>(null);

    /** Ids of the ticked filter options. */
    private filterCheckedMap = signal<Record<string, boolean>>({});

    /** Ids of the filter groups that are open. */
    private filterExpandedMap = signal<Record<string, boolean>>({});

    /** Quick chips above the list. */
    protected readonly upcomingChips = INSTALLATION_UPCOMING_CHIPS;

    /** Upcoming chip in use in the list view. */
    public upcomingFilter = signal<InstallationUpcomingFilter>('all');

    /** Installation open in the license modal, or null when it is closed. */
    public modalRow = signal<UIInstallation | null>(null);

    /** Step on show in the license modal. */
    public modalStep = signal<InstallationModalStep>('preview');

    /** Date picked in the license modal, waiting for confirmation. */
    public pickedDate = signal<Date | null>(null);

    /** Whether the Reschedule License confirmation is open. */
    public isConfirmingReschedule = signal<boolean>(false);

    /** Whether the reschedule request is in flight. */
    public isRescheduling = signal<boolean>(false);

    /** Message of the Reschedule License confirmation. */
    public rescheduleMessage = computed<string>(() => {
        const row = this.modalRow();
        const picked = this.pickedDate();
        if (!row || !picked) return '';
        return (
            `<strong>${row.licenseAlias}</strong> at <strong>${row.hostName}</strong> will move from ` +
            `<strong>${formatLongDate(row.installationDate)}</strong> to ` +
            `<strong>${formatLongDate(picked)}</strong>.`
        );
    });

    /** Whether the user is an admin, who sees Dealer Alias; dealers do not. */
    public isAdmin = computed<boolean>(() => !this.authService.isDealerScoped());

    /** Placeholder of the search box. */
    public searchPlaceholder = computed<string>(() =>
        this.isAdmin() ? INSTALLATION_SEARCH_PLACEHOLDER : INSTALLATION_DEALER_SEARCH_PLACEHOLDER,
    );

    /** Toolbar buttons. */
    public toolbarButtons: TableToolbarButton[] = [
        { buttonName: 'Export', icon: 'export', variant: 'accent' },
    ];

    /** Columns of the list view; Dealer Alias is left out for dealers. */
    public columns = computed<TableColumn[]>(() =>
        INSTALLATION_COLUMNS.filter(
            (column) => this.isAdmin() || column.field !== 'dealerAlias',
        ).map((column) =>
            column.field === 'licenseKey' || column.field === 'hostName'
                ? { ...column, hasRedirect: true }
                : column,
        ),
    );

    /** Filter dropdown tree, with its ticked and open state merged in. */
    public filterTree = computed<FilterOption[]>(() => {
        const statuses = INSTALLATION_STATUS_ORDER.map(
            (status) => INSTALLATION_FILTER_STATUS_LABELS[status],
        ).filter((label) => this.view() === 'list' || label !== EXPIRED_LABEL);
        const aliases = [...new Set(this.installations().map((row) => row.dealerAlias))]
            .filter(Boolean)
            .sort();

        const groups: {
            id: string;
            label: string;
            prefix: string;
            options: string[];
            searchable?: boolean;
        }[] = [
            { id: 'status', label: 'Status', prefix: STATUS_PREFIX, options: statuses },
            {
                id: 'player',
                label: 'Player Status',
                prefix: PLAYER_PREFIX,
                options: INSTALLATION_PLAYER_STATUSES,
            },
        ];
        if (this.isAdmin()) {
            groups.push({
                id: 'alias',
                label: 'Dealer Alias',
                prefix: ALIAS_PREFIX,
                options: aliases,
                searchable: true,
            });
        }

        const checked = this.filterCheckedMap();
        const expanded = this.filterExpandedMap();
        return groups.map((group) => ({
            id: group.id,
            label: group.label,
            expanded: expanded[group.id] ?? false,
            searchable: group.searchable,
            children: group.options.map((option) => ({
                id: group.prefix + option,
                label: option,
                value: option,
                checked: !!checked[group.prefix + option],
            })),
        }));
    });

    /** Ticked filter values by group. */
    private filters = computed<InstallationFilters>(() => {
        const ticked = Object.keys(this.filterCheckedMap());
        const pick = (prefix: string): string[] =>
            ticked.filter((id) => id.startsWith(prefix)).map((id) => id.slice(prefix.length));
        return {
            status: pick(STATUS_PREFIX),
            player: pick(PLAYER_PREFIX),
            alias: pick(ALIAS_PREFIX),
        };
    });

    /** Chip for the picked date window, shown beside the filter chips. */
    public dateChips = computed<ExternalFilterChip[]>(() => {
        const range = this.selectedDateRange();
        if (!range) return [];
        return [
            {
                label: `${formatShortDate(range.start)} - ${formatShortDate(range.end)}`,
                groupLabel: 'Installation Date',
                onRemove: () => this.selectedDateRange.set(null),
            },
        ];
    });

    /** Installations that pass the search, the filters and the date window. */
    private filteredRows = computed<UIInstallation[]>(() => {
        const filters = this.filters();
        const query = this.searchTerm();
        const range = this.selectedDateRange();
        const isAdmin = this.isAdmin();
        return this.installations().filter((row) =>
            matchesInstallation(row, filters, query, range, isAdmin),
        );
    });

    /** Rows of the list view, narrowed by the upcoming chip, in the default order. */
    public listRows = computed<UIInstallation[]>(() => {
        const upcoming = this.upcomingFilter();
        return this.filteredRows()
            .filter((row) => matchesUpcoming(row, upcoming, this.today))
            .sort(compareInstallations);
    });

    /** Filtered installations that belong on the calendar, keyed by day; expired ones are left out. */
    private rowsByDay = computed<Map<number, UIInstallation[]>>(() => {
        const byDay = new Map<number, UIInstallation[]>();
        for (const row of this.filteredRows()) {
            if (row.status === 'expired') continue;
            const rows = byDay.get(row.dayKey);
            if (rows) rows.push(row);
            else byDay.set(row.dayKey, [row]);
        }
        return byDay;
    });

    /** Stat cards above the page. */
    public statsData = computed(() => {
        const rows = this.installations();
        const thisMonth = new Date(this.today.getFullYear(), this.today.getMonth(), 1);
        const nextMonth = new Date(this.today.getFullYear(), this.today.getMonth() + 1, 1);
        const inMonth = (month: Date): number =>
            rows.filter(
                (row) =>
                    row.installationDate.getFullYear() === month.getFullYear() &&
                    row.installationDate.getMonth() === month.getMonth(),
            ).length;
        return buildInstallationStats({
            scheduled: rows.filter((row) => row.status === 'scheduled').length,
            overdue: rows.filter((row) => row.status === 'overdue').length,
            thisMonth: inMonth(thisMonth),
            nextMonth: inMonth(nextMonth),
            thisMonthName: INSTALLATION_MONTHS[thisMonth.getMonth()],
            nextMonthName: INSTALLATION_MONTHS[nextMonth.getMonth()],
        });
    });

    /** Number of expired installations, for the calendar shortcut. */
    public expiredCount = computed<number>(
        () => this.installations().filter((row) => row.status === 'expired').length,
    );

    /** Name and year of the month on show. */
    public monthLabel = computed<string>(() => {
        const month = this.month();
        return `${INSTALLATION_MONTHS[month.getMonth()]} ${month.getFullYear()}`;
    });

    /** Day cells of the month on show. */
    public calendarCells = computed<InstallationCalendarCell[]>(() =>
        buildCalendarCells(this.month(), this.rowsByDay(), this.selectedDay(), this.today),
    );

    /** Licenses of the selected day. */
    private panelRows = computed<UIInstallation[]>(() => {
        const day = this.selectedDay();
        return day ? (this.rowsByDay().get(toDayKey(day)) ?? []) : [];
    });

    /** Host cards of the selected day. */
    public panelGroups = computed<InstallationHostGroup[]>(() => groupByHost(this.panelRows()));

    /** Number of licenses on the selected day. */
    public panelLicenseCount = computed<number>(() => this.panelRows().length);

    /** Number of hosts on the selected day. */
    public panelHostCount = computed<number>(
        () => new Set(this.panelRows().map((row) => row.hostId)).size,
    );

    /** Days that have installations on the calendar, earliest first. */
    private busyDayKeys = computed<number[]>(() =>
        [...this.rowsByDay().keys()].sort((a, b) => a - b),
    );

    /** Closest earlier day with installations, or null. */
    private previousBusyDay = computed<Date | null>(() => {
        const day = this.selectedDay();
        const current = day ? toDayKey(day) : toDayKey(this.today);
        const key = [...this.busyDayKeys()].reverse().find((candidate) => candidate < current);
        return key === undefined ? null : this.rowsByDay().get(key)![0].installationDate;
    });

    /** Closest later day with installations, or null. */
    private nextBusyDay = computed<Date | null>(() => {
        const day = this.selectedDay();
        const current = day ? toDayKey(day) : toDayKey(this.today);
        const key = this.busyDayKeys().find((candidate) => candidate > current);
        return key === undefined ? null : this.rowsByDay().get(key)![0].installationDate;
    });

    /** Whether the panel can step back to an earlier day with installations. */
    public hasPreviousDay = computed<boolean>(() => this.previousBusyDay() !== null);

    /** Whether the panel can step forward to a later day with installations. */
    public hasNextDay = computed<boolean>(() => this.nextBusyDay() !== null);

    /** Title of the day panel. */
    public panelTitle = computed<string>(() => {
        const day = this.selectedDay();
        return day ? formatLongDate(day) : '';
    });

    /** Loads the installations. */
    ngOnInit(): void {
        this.loadInstallations();
    }

    /**
     * Handles the table's refresh button: clears the search, the filters, the date window and
     * the upcoming chip, then reloads the installations.
     */
    public onTableReset(): void {
        this.searchTerm.set('');
        this.toolbar()?.clearSearch();
        this.filterDropdown()?.onClearAll();
        this.onFiltersCleared();
        this.loadInstallations();
    }

    /** Fetches the installations and maps them for the page. */
    private loadInstallations(): void {
        this.installationsService
            .getAll()
            .pipe(withLoading(this.isLoading), takeUntilDestroyed(this.destroyRef))
            .subscribe({
                next: (rows) =>
                    this.installations.set(
                        rows
                            .map((row) => mapInstallation(row, this.today))
                            .filter((row): row is UIInstallation => row !== null),
                    ),
                error: () => this.installations.set([]),
            });
    }

    /**
     * Switches between the calendar and the list.
     *
     * @param view - The view to show.
     */
    public setView(view: InstallationView): void {
        if (view === 'calendar') {
            this.selectedDateRange.set(null);
            this.filterCheckedMap.update((map) => {
                const { [STATUS_PREFIX + EXPIRED_LABEL]: _expired, ...rest } = map;
                return rest;
            });
        }
        this.view.set(view);
    }

    /**
     * Stores the search text.
     *
     * @param term - Text typed in the search box.
     */
    public onSearch(term: string): void {
        this.searchTerm.set(term);
    }

    /**
     * Stores the ticked filter options.
     *
     * @param options - The option tree after the change.
     */
    public onFilterOptionClick(options: FilterOption[]): void {
        const checked: Record<string, boolean> = {};
        const collect = (nodes: FilterOption[]): void => {
            for (const node of nodes) {
                if (node.id && node.checked) checked[node.id] = true;
                if (node.children?.length) collect(node.children);
            }
        };
        collect(options);
        this.filterCheckedMap.set(checked);
    }

    /**
     * Remembers which filter groups are open.
     *
     * @param node - The group that was opened or closed.
     */
    public onFilterExpandToggle(node: FilterOption): void {
        if (node.id) {
            this.filterExpandedMap.update((map) => ({ ...map, [node.id!]: !!node.expanded }));
        }
    }

    /** Clears the date window and the upcoming chip when the filters are cleared with Clear All. */
    public onFiltersCleared(): void {
        this.filterCheckedMap.set({});
        this.selectedDateRange.set(null);
        this.upcomingFilter.set('all');
    }

    /**
     * Stores the picked date window, resets the upcoming chip it would conflict with, and jumps
     * the calendar to its first month.
     *
     * @param range - The picked window.
     */
    public onDatesChange(range: PickedDateRange): void {
        this.selectedDateRange.set(range);
        this.upcomingFilter.set('all');
        this.month.set(new Date(range.start.getFullYear(), range.start.getMonth(), 1));
    }

    /**
     * Applies an upcoming chip, clearing the date window it would conflict with.
     *
     * @param filter - The chip clicked.
     */
    public onUpcomingChip(filter: InstallationUpcomingFilter): void {
        this.upcomingFilter.set(filter);
        if (filter !== 'all') this.selectedDateRange.set(null);
    }

    /**
     * Handles a toolbar button.
     *
     * @param action - Name of the button.
     */
    public onToolbarAction(action: string): void {
        if (action !== 'Export') return;
        const count =
            this.view() === 'calendar'
                ? [...this.rowsByDay().values()].reduce((total, rows) => total + rows.length, 0)
                : this.listRows().length;
        this.toastService.info(`Exporting ${pluralize(count, 'installation')} to Excel…`);
    }

    /**
     * Moves the calendar by whole months.
     *
     * @param step - Months to move; negative goes back.
     */
    public shiftMonth(step: number): void {
        const month = this.month();
        this.month.set(new Date(month.getFullYear(), month.getMonth() + step, 1));
    }

    /** Jumps the calendar to this month and selects today. */
    public goToday(): void {
        this.month.set(new Date(this.today.getFullYear(), this.today.getMonth(), 1));
        this.selectedDay.set(this.today);
    }

    /**
     * Selects a day and opens it in the side panel.
     *
     * @param cell - The day the user clicked.
     */
    public onDayPicked(cell: InstallationCalendarCell): void {
        this.selectedDay.set(cell.date);
    }

    /** Selects the closest earlier day with installations and shows its month. */
    public goToPreviousDay(): void {
        this.selectBusyDay(this.previousBusyDay());
    }

    /** Selects the closest later day with installations and shows its month. */
    public goToNextDay(): void {
        this.selectBusyDay(this.nextBusyDay());
    }

    /**
     * Selects a day and moves the calendar to its month.
     *
     * @param day - The day to select, or null to do nothing.
     */
    private selectBusyDay(day: Date | null): void {
        if (!day) return;
        this.selectedDay.set(day);
        this.month.set(new Date(day.getFullYear(), day.getMonth(), 1));
    }

    /** Closes the day panel. */
    public closePanel(): void {
        this.selectedDay.set(null);
    }

    /** Shows the expired installations in the list, with every other filter cleared. */
    public openExpired(): void {
        this.filterCheckedMap.set({ [STATUS_PREFIX + EXPIRED_LABEL]: true });
        this.selectedDateRange.set(null);
        this.searchTerm.set('');
        this.toolbar()?.clearSearch();
        this.view.set('list');
    }

    /**
     * Opens a license's single page.
     *
     * @param row - The installation whose license to open.
     */
    public openLicense(row: UIInstallation): void {
        this.router.navigate(['/licenses', row.licenseId]);
    }

    /**
     * Opens the license modal.
     *
     * @param row - The installation to show.
     * @param step - Step to open on.
     */
    public openLicenseModal(row: UIInstallation, step: InstallationModalStep = 'preview'): void {
        this.pickedDate.set(null);
        this.isConfirmingReschedule.set(false);
        this.modalStep.set(row.status === 'installed' ? 'preview' : step);
        this.modalRow.set(row);
    }

    /** Closes the license modal. */
    public closeLicenseModal(): void {
        if (this.isRescheduling()) return;
        this.modalRow.set(null);
        this.pickedDate.set(null);
        this.isConfirmingReschedule.set(false);
    }

    /**
     * Opens the Installation tab of the license in the modal.
     *
     * @param row - The installation whose license to open.
     */
    public goToLicenseInstallation(row: UIInstallation): void {
        this.router.navigate(['/licenses', row.licenseId], {
            queryParams: { tab: 'installation' },
        });
    }

    /** Shows the Reschedule License confirmation for the picked date. */
    public askToReschedule(): void {
        if (this.pickedDate()) this.isConfirmingReschedule.set(true);
    }

    /** Leaves the confirmation and returns to the date step of the license modal. */
    public cancelReschedule(): void {
        if (this.isRescheduling()) return;
        this.isConfirmingReschedule.set(false);
        this.modalStep.set('reschedule');
    }

    /**
     * Saves the new date, then shows the license on its new day in the calendar with the day
     * panel open.
     */
    public confirmReschedule(): void {
        const row = this.modalRow();
        const picked = this.pickedDate();
        if (!row || !picked || this.isRescheduling()) return;

        const newDate = startOfDay(picked);
        this.installationsService
            .reschedule(row.licenseId, { installDate: formatDateOnly(newDate) })
            .pipe(withLoading(this.isRescheduling), takeUntilDestroyed(this.destroyRef))
            .subscribe({
                next: () => {
                    const status = classifyInstallation(newDate, row.playerStatus, this.today);
                    this.installations.update((rows) =>
                        rows.map((item) =>
                            item.id === row.id
                                ? {
                                      ...item,
                                      installationDate: newDate,
                                      dayKey: toDayKey(newDate),
                                      installationDateLabel: formatShortDate(newDate),
                                      status,
                                      statusLabel: INSTALLATION_STATUS_LABELS[status],
                                  }
                                : item,
                        ),
                    );
                    this.modalRow.set(null);
                    this.pickedDate.set(null);
                    this.isConfirmingReschedule.set(false);
                    this.view.set('calendar');
                    this.selectBusyDay(newDate);
                    this.toastService.success(
                        `${row.licenseAlias} now installs on ${formatLongDate(newDate)}.`,
                        'License rescheduled',
                    );
                },
                error: () => {
                    this.isConfirmingReschedule.set(false);
                    this.modalStep.set('reschedule');
                    this.toastService.error('We could not reschedule this license. Try again.');
                },
            });
    }

    /**
     * Opens a host.
     *
     * @param group - The card whose host to open.
     */
    public openHost(group: InstallationHostGroup): void {
        this.router.navigate(['/hosts', group.hostId]);
    }

    /**
     * Opens the license or host behind a clicked table cell.
     *
     * @param event - The clicked cell.
     */
    public onCellClick(event: { field: string; value: unknown; row: UIInstallation }): void {
        if (event.field === 'licenseKey') this.openLicense(event.row);
        else if (event.field === 'hostName') {
            this.router.navigate(['/hosts', event.row.hostId]);
        } else if (event.field === 'progressPercent') {
            this.openLicenseModal(event.row);
        }
    }
}
