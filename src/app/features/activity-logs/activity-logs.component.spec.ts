import { HttpHeaders, HttpResponse } from '@angular/common/http';
import { provideZonelessChangeDetection } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Observable, of, Subject, throwError } from 'rxjs';

import {
    ActivityFeedStreamConfig,
    ActivityLogFilters,
    ActivityLogsService,
    ApiActivityFeedPage,
    ApiActivityFeedRow,
    ApiActivityKpi,
    ApiActivityLogMeta,
    ExportService,
} from '@core';

import { ActivityLogsComponent } from './activity-logs.component';
import { ACTIVITY_LOGS_EXPORT_FILE_NAME } from './constants/activity-logs.constants';

const KPI: ApiActivityKpi = {
    timezone: 'America/Anchorage',
    today: { count: 13, previous: 14, changePct: -8.3 },
    week: { count: 126, previous: 122, changePct: 3.3 },
    activeUsersToday: { count: 7, previous: 7, changePct: 0 },
};

const META: ApiActivityLogMeta = {
    entityTypes: [],
    modules: ['Licenses', 'Hosts'],
    actions: ['Update', 'Delete'],
    actorTypes: [],
    statuses: [],
    transports: [],
    activityCodes: [],
};

/**
 * Builds a feed row.
 *
 * @param id - Event id.
 * @returns The row.
 */
function row(id: string): ApiActivityFeedRow {
    return {
        eventId: id,
        logId: `AL-${id}`,
        itemType: 'evt',
        time: '2026-10-01T16:41:00.000Z',
        activityCode: 'licenses_delete',
        action: 'Delete',
        module: 'Licenses',
        actor: { name: 'Mark Villanueva', role: 'Dealer' },
        target: { name: 'LIC-50488' },
        organization: {},
        ip: '192.168.3.243',
        device: 'Chrome - Windows',
        details: { changed: { Alias: ['Old', 'New'] } },
    };
}

describe('ActivityLogsComponent', () => {
    let fixture: ComponentFixture<ActivityLogsComponent>;
    let component: ActivityLogsComponent;
    let el: HTMLElement;
    let pages: Subject<ApiActivityFeedPage>;
    let streamConfig: ActivityFeedStreamConfig;
    let lastFilters: ActivityLogFilters;
    let lastCursor: string | null;
    let lastRefresh: number;
    let service: {
        getFeedStream: ReturnType<typeof vi.fn>;
        getKpi: ReturnType<typeof vi.fn>;
        getMeta: ReturnType<typeof vi.fn>;
        exportFeed: ReturnType<typeof vi.fn>;
    };
    let exportService: { saveAttachment: ReturnType<typeof vi.fn> };

    const q = (testId: string): HTMLElement | null => el.querySelector(`[data-testid="${testId}"]`);
    const qa = (testId: string): HTMLElement[] =>
        Array.from(el.querySelectorAll(`[data-testid="${testId}"]`));

    /** Lets signals, effects and the table's render hops settle. */
    async function settle(): Promise<void> {
        fixture.detectChanges();
        TestBed.tick();
        await fixture.whenStable();
        fixture.detectChanges();
    }

    /**
     * Emits a feed page and skips the table's minimum skeleton time so its rows render.
     *
     * @param page - Feed page to emit.
     */
    async function renderPage(page: ApiActivityFeedPage): Promise<void> {
        vi.useFakeTimers({ toFake: ['setTimeout'] });
        try {
            pages.next(page);
            await settle();
            vi.advanceTimersByTime(2000);
        } finally {
            vi.useRealTimers();
        }
        await settle();
    }

    beforeEach(async () => {
        pages = new Subject<ApiActivityFeedPage>();
        service = {
            getFeedStream: vi.fn(
                (config: ActivityFeedStreamConfig): Observable<ApiActivityFeedPage> => {
                    streamConfig = config;
                    config.filters$.subscribe((filters) => (lastFilters = filters));
                    config.cursor$.subscribe((cursor) => (lastCursor = cursor));
                    config.refreshTrigger$.subscribe((count) => (lastRefresh = count));
                    return pages;
                },
            ),
            getKpi: vi.fn().mockReturnValue(of(KPI)),
            getMeta: vi.fn().mockReturnValue(of(META)),
            exportFeed: vi.fn(),
        };
        exportService = { saveAttachment: vi.fn() };

        await TestBed.configureTestingModule({
            imports: [ActivityLogsComponent],
            providers: [
                provideZonelessChangeDetection(),
                {
                    provide: ActivityLogsService,
                    useValue: service as unknown as ActivityLogsService,
                },
                { provide: ExportService, useValue: exportService as unknown as ExportService },
            ],
        }).compileComponents();

        fixture = TestBed.createComponent(ActivityLogsComponent);
        component = fixture.componentInstance;
        el = fixture.nativeElement;
        await settle();
    });

    it('requests the feed with the page size', () => {
        expect(service.getFeedStream).toHaveBeenCalledTimes(1);
        expect(streamConfig.limit).toBe(50);
    });

    it('keeps the table title above the skeleton while the first page loads', () => {
        expect(component.isTableSkeleton()).toBe(true);
        expect(q('activity-logs-loading-header')?.textContent?.trim()).toBe('Activity Log Data');
        expect(q('activity-logs-refresh')).toBeNull();
    });

    it('[E1] shows the Refresh button and hides the loading header once data renders', async () => {
        await renderPage({ data: [row('1')], meta: { limit: 50 } });

        expect(component.isTableSkeleton()).toBe(false);
        expect(q('activity-logs-loading-header')).toBeNull();
        expect(q('activity-logs-refresh')).toBeTruthy();
    });

    it('[E1] falls back to the extra-modules-only filter options when the meta request errors', async () => {
        TestBed.resetTestingModule();
        const erroringService = {
            getFeedStream: vi.fn(() => pages),
            getKpi: vi.fn().mockReturnValue(of(KPI)),
            getMeta: vi.fn().mockReturnValue(throwError(() => new Error('boom'))),
            exportFeed: vi.fn(),
        };

        await TestBed.configureTestingModule({
            imports: [ActivityLogsComponent],
            providers: [
                provideZonelessChangeDetection(),
                {
                    provide: ActivityLogsService,
                    useValue: erroringService as unknown as ActivityLogsService,
                },
                { provide: ExportService, useValue: exportService as unknown as ExportService },
            ],
        }).compileComponents();

        const errorFixture = TestBed.createComponent(ActivityLogsComponent);
        errorFixture.detectChanges();
        await errorFixture.whenStable();

        expect(() => errorFixture.componentInstance.filterOptions()).not.toThrow();
        const [modules] = errorFixture.componentInstance.filterOptions();
        expect(modules.children?.map((child) => child.label)).toEqual([
            'All',
            'Channel Library',
            'Device Control',
            'Folders',
        ]);
    });

    it('builds the three KPI cards with their totals and trends', () => {
        const cards = component.statsData();

        expect(cards.map((card) => card.title)).toEqual([
            'Activities Today',
            'Activities This Week',
            'Active Users Today',
        ]);
        expect(cards.map((card) => card.total)).toEqual(['13', '126', '7']);
        expect(cards[0].stats?.[0].trend?.value).toBe('down');
        expect(cards[1].stats?.[0].trend?.value).toBe('up');
        expect(cards[2].stats?.[0]).toMatchObject({ label: 'Yesterday', value: '0%' });
        expect(cards[2].stats?.[0].variant).toBeUndefined();
    });

    it('renders feed rows with role and action badges', async () => {
        await renderPage({ data: [row('1'), row('2')], meta: { limit: 50 } });

        expect(component.rows().length).toBe(2);
        expect(qa('activity-logs-role-tag').length).toBe(2);
        expect(qa('activity-logs-action-tag')[0].className).toContain('activity-logs__tag--danger');
        expect(q('pagination-info-count')?.textContent).toContain('Showing 2 of 2 items');
    });

    it('shows the API total as Y in "Showing X of Y items"', async () => {
        pages.next({
            data: [row('1')],
            meta: { limit: 10, nextCursor: 'c2', pagination: { totalCount: 42 } },
        });
        await settle();

        expect(q('pagination-info-count')?.textContent).toContain('Showing 1 of 42 items');
    });

    it('shows Show More when the cursor sits in the wrapper pagination', async () => {
        pages.next({ data: [row('1')], meta: { limit: 15, pagination: { nextCursor: 'c2' } } });
        await settle();

        expect(q('pagination-info-show-more')).not.toBeNull();
    });

    it('hides Show More on the last page', async () => {
        pages.next({ data: [row('1')], meta: { limit: 50 } });
        await settle();

        expect(q('pagination-info-show-more')).toBeNull();
    });

    it('Show More requests the next cursor and appends the page', async () => {
        pages.next({ data: [row('1')], meta: { limit: 50, nextCursor: 'next-1' } });
        await settle();

        q('pagination-info-show-more')!.click();
        await settle();
        expect(lastCursor).toBe('next-1');

        pages.next({ data: [row('2')], meta: { limit: 50 } });
        await settle();

        expect(component.rows().map((item) => item.id)).toEqual(['1', '2']);
        expect(q('pagination-info-show-more')).toBeNull();
    });

    it('filtering resets to the first page and replaces the rows', async () => {
        pages.next({ data: [row('1')], meta: { limit: 50, nextCursor: 'next-1' } });
        await settle();
        component.onShowMore();
        await settle();

        component.onFilterChange([
            {
                label: 'Module',
                children: [
                    { label: 'All', value: 'all', id: 'module', checked: false },
                    { label: 'Licenses', value: 'Licenses', id: 'module', checked: true },
                ],
            },
            {
                label: 'Action',
                children: [{ label: 'All', value: 'all', id: 'action', checked: true }],
            },
        ]);
        await settle();

        expect(lastCursor).toBeNull();
        expect(lastFilters.module).toBe('Licenses');
        expect(lastFilters.action).toBeUndefined();

        pages.next({ data: [row('9')], meta: { limit: 50 } });
        await settle();
        expect(component.rows().map((item) => item.id)).toEqual(['9']);
    });

    it('ignores search terms under the minimum length', async () => {
        component.onSearch('ab');
        await settle();
        expect(lastFilters.search).toBeUndefined();

        component.onSearch(' acme ');
        await settle();
        expect(lastFilters.search).toBe('acme');
    });

    it('Today sends a from bound at local midnight; All Timeframe clears it', async () => {
        component.onTimeframeChange({ label: 'Today', value: 'today' });
        await settle();

        const from = new Date(lastFilters.from!);
        expect([from.getHours(), from.getMinutes(), from.getSeconds()]).toEqual([0, 0, 0]);

        component.onTimeframeChange({ label: 'All Timeframe', value: 'all' });
        await settle();
        expect(lastFilters.from).toBeUndefined();
    });

    it('expands a row into Event, Session and Changes', async () => {
        await renderPage({ data: [row('1')], meta: { limit: 50 } });

        component.toggleRow('1');
        await settle();

        expect(q('activity-logs-event-section')?.textContent).toContain('AL-1');
        expect(q('activity-logs-session-section')?.textContent).toContain('192.168.3.243');
        expect(q('activity-logs-changes-section')?.textContent).toContain('Alias: Old → New');
    });

    it('exports with the current filters and saves the file', async () => {
        const response = new HttpResponse<Blob>({
            body: new Blob(['x']),
            headers: new HttpHeaders(),
        });
        service.exportFeed.mockReturnValue(of(response));
        component.onSearch('acme');
        await settle();

        component.onToolbarAction('Export');

        expect(service.exportFeed).toHaveBeenCalledWith(
            expect.objectContaining({ search: 'acme' }),
        );
        expect(exportService.saveAttachment).toHaveBeenCalledWith(
            response,
            ACTIVITY_LOGS_EXPORT_FILE_NAME,
        );
    });

    it('opens the error prompt when the export fails', async () => {
        service.exportFeed.mockReturnValue(throwError(() => new Error('fail')));

        component.onExport();
        await settle();

        expect(component.showExportErrorModal()).toBe(true);
        expect(exportService.saveAttachment).not.toHaveBeenCalled();
    });

    it('[E1] refresh resets paging, bumps the refresh trigger and reloads the KPIs', async () => {
        pages.next({ data: [row('1')], meta: { limit: 50, nextCursor: 'next-1' } });
        await settle();
        component.onShowMore();
        await settle();
        component.toggleRow('1');
        await settle();
        service.getKpi.mockClear();

        const refreshBefore = lastRefresh;
        component.onRefresh();
        await settle();

        expect(lastCursor).toBeNull();
        expect(component.expandedId()).toBeNull();
        expect(lastRefresh).toBe(refreshBefore + 1);
        expect(service.getKpi).toHaveBeenCalled();
    });

    it('[E2] closes the export error prompt', async () => {
        service.exportFeed.mockReturnValue(throwError(() => new Error('fail')));
        component.onExport();
        await settle();
        expect(component.showExportErrorModal()).toBe(true);

        component.closeExportErrorModal();

        expect(component.showExportErrorModal()).toBe(false);
    });

    it('[E3] clicking an expanded row again collapses it', async () => {
        await renderPage({ data: [row('1')], meta: { limit: 50 } });

        component.toggleRow('1');
        await settle();
        expect(component.expandedId()).toBe('1');

        component.toggleRow('1');
        await settle();

        expect(component.expandedId()).toBeNull();
    });

    it('[E4] falls back to the default tag modifier for an unrecognized role/action', () => {
        expect(component.roleClass('Unmapped Role')).toBe('activity-logs__tag--default');
        expect(component.actionClass('Unmapped Action')).toBe('activity-logs__tag--default');
    });
});
