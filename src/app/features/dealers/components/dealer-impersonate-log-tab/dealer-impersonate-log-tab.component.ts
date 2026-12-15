/** Angular Imports */
import { Component, computed, DestroyRef, effect, inject, input, signal } from '@angular/core';
import { takeUntilDestroyed, toObservable } from '@angular/core/rxjs-interop';
import { catchError, combineLatest, of, switchMap } from 'rxjs';

/** Core Imports */
import { ExportService } from '@core';
import { ApiDealerImpersonationLog } from '@core/services/dealer/dealer-admin-tabs.interfaces';
import { DealerAdminTabsService } from '@core/services/dealer/dealer-admin-tabs.service';

/** Shared Imports */
import {
    ConfirmationModalComponent,
    NtvTableCellDirective,
    TablePanelComponent,
    TableToolbarButton,
} from '@shared';
import { ReportDateRangePickerComponent } from '@shared/components/report-date-range-picker/report-date-range-picker.component';
import { PickedDateRange } from '@shared/components/report-date-range-picker/report-date-range-picker.interface';
import { ToastService } from '@shared/components/toast/toast.service';
import { SVG_ICONS } from '@shared/constants';
import { withLoading } from '@shared/utils';

/** Local Imports */
import {
    IMPERSONATE_LOG_COLUMNS,
    IMPERSONATE_LOG_DEFAULT_DAYS,
    IMPERSONATE_LOG_EXPORT_COLUMNS,
    IMPERSONATE_LOG_PAGE_SIZE,
} from '../../constants';
import { UiImpersonationLogRow, UiImpersonationSession } from '../../interfaces';
import {
    buildImpersonationSession,
    formatSessionDate,
    formatSessionTime,
    mapImpersonationLogRow,
    toApiDay,
} from './dealer-impersonate-log-tab.utils';
import { ImpersonationSessionModalComponent } from './impersonation-session-modal/impersonation-session-modal.component';

/** Impersonate Log tab of the single-dealer page: sessions, their replay and their removal. */
@Component({
    selector: 'app-dealer-impersonate-log-tab',
    standalone: true,
    imports: [
        ConfirmationModalComponent,
        ImpersonationSessionModalComponent,
        NtvTableCellDirective,
        ReportDateRangePickerComponent,
        TablePanelComponent,
    ],
    templateUrl: './dealer-impersonate-log-tab.component.html',
    styleUrl: './dealer-impersonate-log-tab.component.scss',
})
export class DealerImpersonateLogTabComponent {
    private adminTabsService = inject(DealerAdminTabsService);
    private exportService = inject(ExportService);
    private toastService = inject(ToastService);
    private destroyRef = inject(DestroyRef);

    /** Id of the dealer whose sessions are listed (the dealer's user id). */
    public dealerId = input.required<string>();

    /** Alias of the dealer, which starts the replay title. */
    public dealerAlias = input<string>('');

    /** Path to the shared SVG sprite. */
    public spritePath = 'assets/icons/icons-sprite.svg';

    /** Sprite icon lookup. */
    public icons: typeof SVG_ICONS = SVG_ICONS;

    /** Columns of the table. */
    public readonly columns = IMPERSONATE_LOG_COLUMNS;

    /** Picked date range; the last {@link IMPERSONATE_LOG_DEFAULT_DAYS} days until changed. */
    public dateRange = signal<PickedDateRange>(defaultRange());

    /** Search term typed in the toolbar. */
    public searchTerm = signal<string>('');

    /** Rows loaded so far. */
    public rows = signal<UiImpersonationLogRow[]>([]);

    /** Rows across every page. */
    public totalCount = signal<number>(0);

    /** Pages loaded so far. */
    public page = signal<number>(1);

    /** Bumped to fetch again with the same filters. */
    private refreshTrigger = signal<number>(0);

    /** Whether the first page is loading. */
    public isLoading = signal<boolean>(false);

    /** Whether a further page is loading. */
    public isLoadingMore = signal<boolean>(false);

    /** Rows ticked in the table. */
    public selectedRows = signal<UiImpersonationLogRow[]>([]);

    /** Session shown in the replay modal, or null when closed. */
    public activeSession = signal<UiImpersonationSession | null>(null);

    /** Rows waiting for the delete confirmation, or null when none is open. */
    public pendingDelete = signal<UiImpersonationLogRow[] | null>(null);

    /** Whether a delete is in flight. */
    public isDeleting = signal<boolean>(false);

    /** Toolbar buttons: Bulk Delete once a row is ticked, and Export. */
    public toolbarButtons = computed<TableToolbarButton[]>(() => [
        {
            buttonName: 'Bulk Delete',
            icon: 'delete',
            variant: this.selectedRows().length ? 'danger' : 'secondary',
            disabled: !this.selectedRows().length,
        },
        { buttonName: 'Export', icon: 'export', variant: 'secondary' },
    ]);

    /** Title of the delete confirmation. */
    public deleteTitle = computed(() => {
        const count = this.pendingDelete()?.length ?? 0;
        return count > 1 ? `Delete ${count} Impersonate Logs` : 'Delete Impersonate Log';
    });

    /** Message of the delete confirmation. */
    public deleteMessage = computed(() => {
        const rows = this.pendingDelete() ?? [];
        if (rows.length > 1) {
            return `Are you sure you want to delete ${rows.length} sessions? Their recordings and notes will be removed. This action can't be undone.`;
        }
        const row = rows[0];
        if (!row) return '';
        return `Are you sure you want to delete the session by ${row.impersonator} (${formatSessionDate(row.log.startedAt)} ${formatSessionTime(row.log.startedAt)})? The recording and its notes will be removed. This action can't be undone.`;
    });

    constructor() {
        this.initLogsStream();
        effect(() => {
            this.dealerId();
            this.selectedRows.set([]);
            this.page.set(1);
        });
    }

    /**
     * Applies a picked date range.
     *
     * @param range - The picked range.
     */
    public onDatesChange(range: PickedDateRange): void {
        this.page.set(1);
        this.dateRange.set(range);
    }

    /**
     * Applies the toolbar search.
     *
     * @param term - The typed term.
     */
    public onSearch(term: string): void {
        this.page.set(1);
        this.searchTerm.set(term.trim());
    }

    /**
     * Keeps the ticked rows.
     *
     * @param rows - Rows ticked in the table.
     */
    public onSelectionChange(rows: UiImpersonationLogRow[]): void {
        this.selectedRows.set(rows);
    }

    /**
     * Runs a toolbar button.
     *
     * @param action - Name of the clicked button.
     */
    public onToolbarAction(action: string): void {
        if (action === 'Bulk Delete' && this.selectedRows().length) {
            this.pendingDelete.set(this.selectedRows());
        }
        if (action === 'Export') this.exportRows();
    }

    /**
     * Handles the table's refresh button.
     *
     * @param event - Table state, flagged when refresh was clicked.
     */
    public onTableStateChange(event: { refreshTriggered?: boolean }): void {
        if (event?.refreshTriggered) this.refresh();
    }

    /** Loads the next page. */
    public onShowMore(): void {
        if (this.rows().length >= this.totalCount()) return;
        this.page.update((page) => page + 1);
    }

    /**
     * Opens the replay of a session.
     *
     * @param row - The session's row.
     */
    public openSession(row: UiImpersonationLogRow): void {
        this.activeSession.set(buildImpersonationSession(row.log, this.dealerAlias()));
    }

    /** Closes the replay. */
    public closeSession(): void {
        this.activeSession.set(null);
    }

    /**
     * Asks to confirm deleting one session.
     *
     * @param row - The session's row.
     */
    public askDelete(row: UiImpersonationLogRow): void {
        this.pendingDelete.set([row]);
    }

    /** Closes the delete confirmation. */
    public cancelDelete(): void {
        if (!this.isDeleting()) this.pendingDelete.set(null);
    }

    /** Deletes the sessions waiting for confirmation. */
    public confirmDelete(): void {
        const rows = this.pendingDelete() ?? [];
        if (!rows.length) return;
        const ids = rows.map((row) => row.id);
        const request =
            ids.length > 1
                ? this.adminTabsService.bulkDeleteImpersonationLogs(this.dealerId(), {
                      impersonationLogIds: ids,
                  })
                : this.adminTabsService.deleteImpersonationLog(this.dealerId(), ids[0]);

        request.pipe(withLoading(this.isDeleting), takeUntilDestroyed(this.destroyRef)).subscribe({
            next: () => {
                this.pendingDelete.set(null);
                this.selectedRows.set([]);
                this.toastService.success(
                    ids.length > 1 ? `${ids.length} sessions deleted` : 'Session deleted',
                );
                this.refresh();
            },
            error: () => {
                this.pendingDelete.set(null);
                this.toastService.error('The session could not be deleted');
            },
        });
    }

    /** Fetches the first page again with the current filters. */
    private refresh(): void {
        this.adminTabsService.clearCache(this.dealerId());
        this.page.set(1);
        this.refreshTrigger.update((value) => value + 1);
    }

    /** Writes the loaded rows to a spreadsheet. */
    private exportRows(): void {
        const rows = this.selectedRows().length ? this.selectedRows() : this.rows();
        if (!rows.length) {
            this.toastService.error('There are no sessions to export');
            return;
        }
        this.exportService.exportToExcel(rows, 'Impersonate Log', IMPERSONATE_LOG_EXPORT_COLUMNS);
    }

    /** Fetches sessions whenever the dealer, dates, search, page or refresh changes. */
    private initLogsStream(): void {
        const filters$ = combineLatest([
            toObservable(this.dealerId),
            toObservable(this.dateRange),
            toObservable(this.searchTerm),
            toObservable(this.refreshTrigger),
        ]);

        combineLatest([filters$, toObservable(this.page)])
            .pipe(
                switchMap(([[dealerId, range, search], page]) => {
                    const loading = page === 1 ? this.isLoading : this.isLoadingMore;
                    return this.adminTabsService
                        .getImpersonationLogs(dealerId, {
                            page,
                            limit: IMPERSONATE_LOG_PAGE_SIZE,
                            search: search || undefined,
                            startDate: toApiDay(range.start),
                            endDate: toApiDay(range.end),
                        })
                        .pipe(
                            withLoading(loading),
                            catchError(() => of(null)),
                        );
                }),
                takeUntilDestroyed(this.destroyRef),
            )
            .subscribe((response) => {
                if (!response) {
                    if (this.page() === 1) this.rows.set([]);
                    return;
                }
                const rows = response.data.map((log: ApiDealerImpersonationLog) =>
                    mapImpersonationLogRow(log),
                );
                this.rows.update((current) =>
                    response.meta.pagination.page > 1 ? [...current, ...rows] : rows,
                );
                this.totalCount.set(response.meta.pagination.totalCount);
            });
    }
}

/**
 * Builds the range the tab opens on: the last {@link IMPERSONATE_LOG_DEFAULT_DAYS} days.
 *
 * @returns The range, ending today.
 */
function defaultRange(): PickedDateRange {
    const end = new Date();
    end.setHours(0, 0, 0, 0);
    const start = new Date(end);
    start.setDate(end.getDate() - (IMPERSONATE_LOG_DEFAULT_DAYS - 1));
    return { start, end };
}
