import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { ActivatedRoute, provideRouter, Router } from '@angular/router';

import { ApiChannelContentReport, ApiContentChannel, ExportService } from '@core';

import { TableComponent } from '@shared';

import { SingleChannelContentComponent } from './single-channel-content.component';

describe('SingleChannelContentComponent Channel Reports', () => {
    let fixture: ComponentFixture<SingleChannelContentComponent>;
    let component: SingleChannelContentComponent;
    let httpMock: HttpTestingController;
    let exportService: { saveAttachment: ReturnType<typeof vi.fn> };

    const range = { start: new Date(2025, 9, 6), end: new Date(2025, 9, 16) };
    const report: ApiChannelContentReport = {
        channelName: 'Beyond the Blue',
        playlistName: 'Morning Lobby Rotation',
        blockName: 'Space Block',
        totalPlay: 0,
        startDate: '2025-10-06',
        endDate: '2025-10-16',
    };
    const channel: ApiContentChannel = {
        channelId: 'channel-9',
        channelName: 'Beyond the Blue',
        genreNames: 'Nature',
        thumbnailUrl: 'https://cdn.example/blue.jpg',
        createdAt: '2025-09-25T00:00:00Z',
        createdBy: 'someone',
    };

    /** The report requests made so far. */
    const reportRequests = () =>
        httpMock.match((req) => req.url === '/api/channel-library/content-1/reports');

    /** The report download requests made so far. */
    const exportRequests = () =>
        httpMock.match((req) => req.url === '/api/channel-library/content-1/reports/export');

    /**
     * Lets the report resource notice its changed inputs and take in a response.
     *
     * @remarks Not `fixture.whenStable()`: an open request is a pending task, so that would wait
     * for a response the test has not flushed yet and time out.
     */
    const settle = async (): Promise<void> => {
        TestBed.tick();
        await new Promise<void>((resolve) => setTimeout(resolve));
        TestBed.tick();
    };

    /** Applies the window, as the picker does with a fresh range each time, and answers the report request it sends with the given rows. */
    const applyWith = async (rows: ApiChannelContentReport[]): Promise<void> => {
        component.onDatesChange({ ...range });
        await settle();
        reportRequests()[0].flush(rows);
        await settle();
    };

    beforeEach(async () => {
        exportService = { saveAttachment: vi.fn() };

        await TestBed.configureTestingModule({
            imports: [SingleChannelContentComponent],
            providers: [
                provideHttpClient(),
                provideHttpClientTesting(),
                provideRouter([]),
                {
                    provide: ActivatedRoute,
                    useValue: { snapshot: { params: { id: 'content-1' } } },
                },
                { provide: ExportService, useValue: exportService },
            ],
        }).compileComponents();
        httpMock = TestBed.inject(HttpTestingController);

        fixture = TestBed.createComponent(SingleChannelContentComponent);
        component = fixture.componentInstance;
        component.contentId.set('content-1');
    });

    afterEach(() => {
        // `verify()` throws when a test left a request open; vitest then skips the hooks queued
        // after this one, including Angular's own TestBed reset, so every later test would fail
        // at `configureTestingModule` instead of reporting its own result.
        try {
            // The page also loads the content, its channels and the genres on its own; those are
            // not under test here, so drop them and keep `verify()` for the report requests.
            httpMock.match((req) => !req.url.includes('/reports'));
            httpMock.verify();
        } finally {
            TestBed.resetTestingModule();
        }
    });

    it('fetches nothing until a window is applied', async () => {
        await settle();

        expect(component.hasReportRange()).toBe(false);
        expect(reportRequests().length).toBe(0);
    });

    it('loads the report as soon as a window is applied', async () => {
        component.onDatesChange(range);
        await settle();

        const [request] = reportRequests();
        expect(request.request.params.get('startDate')).toBe('2025-10-06');
        expect(request.request.params.get('endDate')).toBe('2025-10-16');
        expect(request.request.params.has('search')).toBe(false);
        request.flush([]);
    });

    it('turns the response into the table’s rows', async () => {
        await applyWith([{ ...report, totalPlay: 189 }]);

        expect(component.isReportLoading()).toBe(false);
        expect(component.reportData()).toEqual([
            {
                id: '1',
                channel: 'Beyond the Blue',
                playlist: 'Morning Lobby Rotation',
                block: 'Space Block',
                totalPlay: '189',
                startDate: 'Oct 06, 2025',
                endDate: 'Oct 16, 2025',
            },
        ]);
    });

    it('loads again for a new window', async () => {
        await applyWith([report]);

        component.onDatesChange({ start: new Date(2025, 10, 1), end: new Date(2025, 10, 7) });
        await settle();

        const [request] = reportRequests();
        expect(request.request.params.get('startDate')).toBe('2025-11-01');
        expect(request.request.params.get('endDate')).toBe('2025-11-07');
        request.flush([]);
    });

    it('asks again when the same window is applied once more', async () => {
        await applyWith([]);

        component.onDatesChange({ ...range });
        await settle();

        expect(reportRequests().length).toBe(1);
    });

    it('drops the report when the dates are cleared', async () => {
        await applyWith([report]);

        component.onDatesCleared();
        await settle();

        expect(component.hasReportRange()).toBe(false);
        expect(component.reportData()).toEqual([]);
        expect(reportRequests().length).toBe(0);
    });

    it('says the report failed, and clears it when the window is applied again', async () => {
        component.onDatesChange(range);
        await settle();
        reportRequests()[0].flush('boom', { status: 500, statusText: 'Server Error' });
        await settle();

        expect(component.hasReportError()).toBe(true);
        expect(component.reportData()).toEqual([]);

        await applyWith([report]);

        expect(component.hasReportError()).toBe(false);
        expect(component.reportData().length).toBe(1);
    });

    it('sends the trimmed search term with the window', async () => {
        component.onReportSearch('  lobby ');
        component.onDatesChange(range);
        await settle();

        const [request] = reportRequests();
        expect(request.request.params.get('search')).toBe('lobby');
        request.flush([]);
    });

    it('narrows the In Channel cards by channel name', () => {
        component.contentChannels.set([
            channel,
            { ...channel, channelId: 'channel-10', channelName: 'SketchQuest' },
        ]);
        component.setReportTab(1);

        component.onReportSearch('sketch');

        expect(component.inChannelCards().map((card) => card.name)).toEqual(['SketchQuest']);
    });

    it('keeps each tab’s own search term', async () => {
        component.contentChannels.set([channel]);
        component.onReportSearch('lobby');

        component.setReportTab(1);
        expect(component.reportSearch(), 'In Channel starts unsearched').toBe('');
        expect(component.inChannelCards().length, 'the Reports term does not narrow cards').toBe(1);

        component.setReportTab(0);
        expect(component.reportSearch()).toBe('lobby');
    });

    it('names what each tab searches in the search bar placeholder', () => {
        expect(component.reportSearchPlaceholder()).toBe('Search channels, playlists or blocks');

        component.setReportTab(1);

        expect(component.reportSearchPlaceholder()).toBe('Search channels');
    });

    describe('Generate Report download', () => {
        it('is off until the Reports tab has rows for an applied window', async () => {
            expect(component.canExportReport()).toBe(false);

            await applyWith([]);
            expect(component.canExportReport(), 'no rows').toBe(false);

            await applyWith([report]);
            expect(component.canExportReport()).toBe(true);
        });

        it('is off on the In Channel tab', async () => {
            await applyWith([report]);

            component.setReportTab(1);

            expect(component.canExportReport()).toBe(false);
        });

        it('downloads the applied window and search, and saves the file', async () => {
            component.onReportSearch('lobby');
            await applyWith([report]);

            component.exportReport();

            const [request] = exportRequests();
            expect(request.request.params.get('startDate')).toBe('2025-10-06');
            expect(request.request.params.get('endDate')).toBe('2025-10-16');
            expect(request.request.params.get('search')).toBe('lobby');
            request.flush(new Blob(['x']));

            expect(exportService.saveAttachment).toHaveBeenCalledWith(
                expect.anything(),
                expect.stringContaining('.xlsx'),
            );
        });

        it('downloads nothing before a window is applied', () => {
            component.exportReport();

            expect(exportRequests().length).toBe(0);
        });
    });

    it('[NTV-312 E3] fetches nothing when a window is applied before the content id resolves', async () => {
        // The first tick runs `ngOnInit`, which takes the id off the route — clear it after.
        await settle();
        component.contentId.set(null);
        component.onDatesChange(range);
        await settle();

        expect(component.hasReportRange(), 'the window was taken').toBe(true);
        expect(reportRequests().length, 'but there is no id to ask about').toBe(0);
    });

    describe('rendered page', () => {
        /** The element carrying that test id, if it is on the page. */
        const el = (testId: string): HTMLElement | null =>
            (fixture.nativeElement as HTMLElement).querySelector(`[data-testid="${testId}"]`);

        /**
         * Renders the page and lets its deferred blocks and resources settle.
         *
         * @remarks The page's own content and In Channel loads are not under test here and are
         * never answered, so their spinners are switched off — otherwise the whole section stays
         * a skeleton and nothing below can be found.
         */
        const render = async (): Promise<void> => {
            fixture.detectChanges();
            component.isLoading.set(false);
            component.isInChannelLoading.set(false);
            await settle();
            fixture.detectChanges();
        };

        /** The Generate Report button's own `<button>`. */
        const generateButton = (): HTMLButtonElement =>
            (fixture.nativeElement as HTMLElement).querySelector(
                'app-button[label="Generate Report"] button',
            ) as HTMLButtonElement;

        it('[NTV-312 AC1] puts the Channel Reports section after the content information', async () => {
            await render();

            const info = el('content-info');
            const reports = el('channel-reports');
            expect(info).not.toBeNull();
            expect(reports).not.toBeNull();

            // DOCUMENT_POSITION_FOLLOWING: the reports section comes later in the page.
            expect(info!.compareDocumentPosition(reports!) & Node.DOCUMENT_POSITION_FOLLOWING).toBe(
                Node.DOCUMENT_POSITION_FOLLOWING,
            );
        });

        it('[NTV-312 AC2] opens on the Reports tab with the select-a-range empty state', async () => {
            await render();

            expect(component.currentReportTab(), 'Reports is the first tab').toBe(0);
            expect(component['activeReportTab']()?.label).toBe('Reports');
            expect(component.hasReportRange()).toBe(false);
            expect(el('channel-reports-empty')?.textContent).toContain(
                'Select Date Range to view reports',
            );
        });

        it('[NTV-312 AC3] offers a date range picker in the section header', async () => {
            await render();

            const actions = el('channel-reports-actions');
            expect(actions?.querySelector('app-report-date-range-picker')).not.toBeNull();
        });

        it('offers a search bar in the section header', async () => {
            await render();

            expect(el('channel-reports-actions')?.querySelector('app-searchbar')).not.toBeNull();
        });

        it('hides the date range picker on the In Channel tab', async () => {
            component.setReportTab(1);
            await render();

            expect(el('channel-reports-dates')).toBeNull();
        });

        it('[NTV-312 AC4.1] shows the file-X icon in the empty state', async () => {
            await render();

            const use = el('channel-reports-empty')?.querySelector('use');
            expect(use?.getAttribute('href')).toContain(`#${component.icons['fileX']}`);
        });

        it('[NTV-312 AC4.2] spells out the select-a-range message and its subtext', async () => {
            await render();

            const empty = el('channel-reports-empty');
            expect(empty?.textContent).toContain('Select Date Range to view reports');
            expect(empty?.textContent?.replace(/\s+/g, ' ')).toContain(
                'Choose start and end dates above to load play activity for this content.',
            );
        });

        it('[NTV-312 AC5] offers a Generate Report button, off until a range is picked', async () => {
            await render();

            expect(generateButton()).not.toBeNull();
            expect(generateButton().disabled).toBe(true);

            await applyWith([report]);
            await render();

            expect(generateButton().disabled).toBe(false);
        });

        it('[NTV-312 AC6] lists the report columns in the order the ticket gives', async () => {
            await applyWith([report]);
            await render();

            // The rendered header cells belong to pantry; what this page owns is the column set
            // it hands over, plus leaving the table's leading `#` column switched on.
            const table = fixture.debugElement.query(By.directive(TableComponent))
                .componentInstance as TableComponent;

            expect(table.hasIndex(), 'the leading # column is on').toBe(true);
            expect(component.reportColumns().map((col) => col.header)).toEqual([
                'Channel',
                'Playlist',
                'Block',
                'Total Play',
                'Start Date',
                'End Date',
            ]);
        });

        it('[NTV-312 AC6.5] shows a placeholder for Total Play until something has played', async () => {
            await applyWith([
                { ...report, totalPlay: 0 },
                { ...report, channelName: 'SketchQuest', totalPlay: 189 },
            ]);

            expect(component.reportData()[0]?.['totalPlay']).toBe('—');
            expect(component.reportData()[1]?.['totalPlay'], 'a real count still shows').toBe(
                '189',
            );
        });

        it('says there is no data when an applied window comes back empty', async () => {
            await applyWith([]);
            await render();

            expect(el('channel-reports-no-data')?.textContent).toContain('No Reports Data Yet');
        });

        it('says nothing matched when a searched window comes back empty', async () => {
            component.onReportSearch('zzz');
            await applyWith([]);
            await render();

            expect(el('channel-reports-no-data')?.textContent).toContain('No Matching Results');
        });

        it('[NTV-312 AC8] offers an In Channel tab beside Reports', async () => {
            await render();

            expect(component.reportTabs.map((tab) => tab.label)).toEqual(['Reports', 'In Channel']);
        });

        it('[NTV-312 AC10] shows a thumbnail, name and category tag on each channel card', async () => {
            component.contentChannels.set([channel]);
            component.setReportTab(1);
            await render();

            const [card] = component.inChannelCards();
            expect(card.name).toBe('Beyond the Blue');
            expect(card['thumbnail']).toBe('https://cdn.example/blue.jpg');
            expect(card['genreTagText']).toBe('Nature');
            expect(el('in-channel'), 'the cards grid is on the page').not.toBeNull();
        });

        it('[NTV-312 AC11] sends the user to the channel’s own page when a card is clicked', async () => {
            const router = TestBed.inject(Router);
            const navigate = vi.spyOn(router, 'navigateByUrl');

            component.contentChannels.set([channel]);
            component.setReportTab(1);
            await render();

            const tile = (fixture.nativeElement as HTMLElement).querySelector(
                '[data-testid="in-channel"] .thumbnail-item',
            ) as HTMLElement | null;
            expect(tile, 'a channel card must render to be clicked').not.toBeNull();

            tile!.click();
            await render();

            expect(navigate).toHaveBeenCalled();
            expect(String(navigate.mock.calls[0]?.[0])).toContain('channel-9');
        });

        it('[NTV-312 E5] disables Generate Report while the request is out', async () => {
            component.onDatesChange(range);
            await render();

            expect(component.isReportLoading()).toBe(true);
            expect(generateButton().disabled).toBe(true);

            reportRequests()[0].flush([report]);
            await render();

            expect(generateButton().disabled).toBe(false);
        });

        it('[NTV-312 E6] puts the error state where the table was', async () => {
            component.onDatesChange(range);
            await settle();
            reportRequests()[0].flush('boom', { status: 500, statusText: 'Server Error' });
            await render();

            expect(el('channel-reports-error')?.textContent).toContain("Couldn't load the report");
            expect(
                (fixture.nativeElement as HTMLElement).querySelector('app-table'),
                'the table is gone while the error shows',
            ).toBeNull();
        });
    });
});
