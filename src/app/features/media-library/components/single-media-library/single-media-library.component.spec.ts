import { HttpResponse } from '@angular/common/http';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute } from '@angular/router';
import { EMPTY, of } from 'rxjs';

import { ExportService, MediaLibraryService } from '@core';

import { SingleMediaLibraryComponent } from './single-media-library.component';

const activatedRouteStub = { snapshot: { params: { id: 'content-1' } } };

/** A service stub whose every method returns an Observable that completes at once, unless overridden. */
function stubService<T extends object>(overrides: Record<string, unknown> = {}): T {
    return new Proxy(overrides, {
        get: (target, prop: string) => {
            if (!(prop in target)) target[prop] = vi.fn().mockReturnValue(EMPTY);
            return target[prop];
        },
    }) as T;
}

describe('SingleMediaLibraryComponent', () => {
    let component: SingleMediaLibraryComponent;
    let fixture: ComponentFixture<SingleMediaLibraryComponent>;

    beforeEach(async () => {
        await TestBed.configureTestingModule({
            imports: [SingleMediaLibraryComponent],
            providers: [{ provide: ActivatedRoute, useValue: activatedRouteStub }],
        }).compileComponents();

        fixture = TestBed.createComponent(SingleMediaLibraryComponent);
        component = fixture.componentInstance;
        fixture.detectChanges();
    });

    it('should create', () => {
        expect(component).toBeTruthy();
    });
});

describe('SingleMediaLibraryComponent report filter', () => {
    let component: SingleMediaLibraryComponent;
    let fixture: ComponentFixture<SingleMediaLibraryComponent>;
    let mediaLibraryService: {
        getContentReports: ReturnType<typeof vi.fn>;
        getContentPlaylists: ReturnType<typeof vi.fn>;
        exportContentReport: ReturnType<typeof vi.fn>;
    };
    let exportService: { saveAttachment: ReturnType<typeof vi.fn> };

    const IN_PLAYLIST_TAB = 1;
    const HISTORY_TAB = 3;

    const range = (startDay: number, endDay: number): { start: Date; end: Date } => ({
        start: new Date(2026, 0, startDay),
        end: new Date(2026, 0, endDay),
    });

    /** One page holding a single report row. */
    const reportPage = () =>
        of({
            data: [
                {
                    hostName: 'Host',
                    playlist: 'Playlist',
                    totalPlay: 1,
                    totalDuration: 10,
                    startDate: null,
                    endDate: null,
                },
            ],
            meta: { pagination: { totalCount: 1 } },
        });

    /** One page holding a single In Playlist row. */
    const playlistPage = () =>
        of({
            data: [{ playlistName: 'Lobby Loop', businessName: 'Riverside Plaza' }],
            meta: { pagination: { totalCount: 1 } },
        });

    /** The page's own text, with runs of whitespace collapsed. */
    const pageText = (): string =>
        ((fixture.nativeElement as HTMLElement).textContent ?? '').replace(/\s+/g, ' ');

    /** The element carrying that test id, if it is on the page. */
    const el = (testId: string): HTMLElement | null =>
        (fixture.nativeElement as HTMLElement).querySelector(`[data-testid="${testId}"]`);

    beforeEach(async () => {
        mediaLibraryService = stubService({
            getContentReports: vi.fn().mockReturnValue(EMPTY),
            getContentPlaylists: vi.fn().mockReturnValue(EMPTY),
            exportContentReport: vi.fn().mockReturnValue(EMPTY),
        });
        exportService = { saveAttachment: vi.fn() };

        await TestBed.configureTestingModule({
            imports: [SingleMediaLibraryComponent],
            providers: [
                { provide: ActivatedRoute, useValue: activatedRouteStub },
                { provide: MediaLibraryService, useValue: mediaLibraryService },
                { provide: ExportService, useValue: exportService },
            ],
        }).compileComponents();

        fixture = TestBed.createComponent(SingleMediaLibraryComponent);
        component = fixture.componentInstance;
        fixture.detectChanges();
    });

    describe('initial load', () => {
        it('does not fetch report rows before a window is applied', () => {
            expect(mediaLibraryService.getContentReports).not.toHaveBeenCalled();
        });

        it('prompts to select a date range instead of rendering the table', () => {
            expect(el('single-media-library-report-prompt')).not.toBeNull();
            expect((fixture.nativeElement as HTMLElement).querySelector('app-table')).toBeNull();
            expect(pageText()).toContain('Select Date Range to view reports');
        });

        it('offers a search bar and one Generate Report button, with no separate Generate or Export', () => {
            const labels = Array.from(
                (fixture.nativeElement as HTMLElement).querySelectorAll('app-button'),
            ).map((button) => button.getAttribute('label'));

            expect(el('single-media-library-report-search')).not.toBeNull();
            expect(labels).toContain('Generate Report');
            expect(labels).not.toContain('Generate');
            expect(labels).not.toContain('Export');
        });
    });

    describe('onDatesChange', () => {
        it('applies the window to the open tab and loads it straight away', () => {
            component.onDatesChange(range(1, 5));

            expect(component.appliedDateRange()).toEqual(range(1, 5));
            expect(mediaLibraryService.getContentReports).toHaveBeenCalledWith(
                'content-1',
                expect.objectContaining({ startDate: '2026-01-01', endDate: '2026-01-05' }),
            );
        });

        it('does not fetch again when the same window is applied twice', () => {
            component.onDatesChange(range(1, 5));
            mediaLibraryService.getContentReports.mockClear();

            component.onDatesChange(range(1, 5));

            expect(mediaLibraryService.getContentReports).not.toHaveBeenCalled();
        });

        it('[E8] clears the applied window instead of setting it when passed null', () => {
            component.onDatesChange(range(1, 5));

            component.onDatesChange(null);

            expect(component.appliedDateRange()).toBeNull();
        });
    });

    describe('onDatesCleared', () => {
        it('does nothing when no window is applied', () => {
            component.onDatesCleared();

            expect(component.appliedDateRange()).toBeNull();
            expect(mediaLibraryService.getContentReports).not.toHaveBeenCalled();
        });

        it('[E10] drops the tab applied window and its rows without fetching again', () => {
            mediaLibraryService.getContentReports.mockReturnValue(reportPage());
            component.onDatesChange(range(1, 5));
            mediaLibraryService.getContentReports.mockClear();

            component.onDatesCleared();

            expect(component.appliedDateRange()).toBeNull();
            expect(component.reportTabData()).toEqual([]);
            expect(mediaLibraryService.getContentReports).not.toHaveBeenCalled();
        });
    });

    describe('onTabChange', () => {
        it('shows the date range picker only on the Reports and History tabs', () => {
            expect(component.showsDateRange(), 'Reports').toBe(true);

            component.onTabChange(IN_PLAYLIST_TAB);
            expect(component.showsDateRange(), 'In Playlist').toBe(false);

            component.onTabChange(2);
            expect(component.showsDateRange(), 'Playing Where').toBe(false);

            component.onTabChange(HISTORY_TAB);
            expect(component.showsDateRange(), 'History').toBe(true);
        });

        it('loads In Playlist on opening, without a window', () => {
            component.onTabChange(IN_PLAYLIST_TAB);

            expect(mediaLibraryService.getContentPlaylists).toHaveBeenCalledTimes(1);
            const params = mediaLibraryService.getContentPlaylists.mock.calls[0][1];
            expect(params.startDate).toBeUndefined();
            expect(params.endDate).toBeUndefined();
        });

        it('does not load a tab again when it is reopened under the same search', () => {
            component.onTabChange(IN_PLAYLIST_TAB);
            component.onTabChange(0);
            component.onTabChange(IN_PLAYLIST_TAB);

            expect(mediaLibraryService.getContentPlaylists).toHaveBeenCalledTimes(1);
        });

        it('hides the date range picker on In Playlist', async () => {
            component.onTabChange(IN_PLAYLIST_TAB);
            fixture.detectChanges();
            await fixture.whenStable();

            expect(el('single-media-library-report-dates')).toBeNull();
        });

        it('shows the date range picker on Reports', () => {
            expect(el('single-media-library-report-dates')).not.toBeNull();
        });
    });

    describe('appliedDateRange', () => {
        it('[E13] is null for a tab with no applied window of its own', () => {
            component.onDatesChange(range(1, 5));

            component.onTabChange(HISTORY_TAB);

            expect(component.appliedDateRange()).toBeNull();
        });
    });

    describe('onReportSearch', () => {
        it('sends the trimmed term with the open tab and its window', () => {
            component.onDatesChange(range(1, 5));
            mediaLibraryService.getContentReports.mockClear();

            component.onReportSearch('  lobby ');

            expect(component.reportSearch()).toBe('lobby');
            expect(mediaLibraryService.getContentReports).toHaveBeenCalledWith(
                'content-1',
                expect.objectContaining({ search: 'lobby', startDate: '2026-01-01' }),
            );
        });

        it('keeps each tab’s own term, leaving the other tabs unsearched', () => {
            component.onTabChange(IN_PLAYLIST_TAB);
            component.onReportSearch('lobby');

            component.onTabChange(HISTORY_TAB);
            expect(component.reportSearch(), 'History starts unsearched').toBe('');

            component.onTabChange(IN_PLAYLIST_TAB);
            expect(component.reportSearch()).toBe('lobby');
            expect(
                mediaLibraryService.getContentPlaylists,
                'reopening does not reload',
            ).toHaveBeenCalledTimes(2);
        });

        it('names what each tab searches in the search bar placeholder', () => {
            expect(component.reportSearchPlaceholder()).toBe('Search hosts or playlists');

            component.onTabChange(IN_PLAYLIST_TAB);
            expect(component.reportSearchPlaceholder()).toBe('Search playlists or businesses');

            component.onTabChange(2);
            expect(component.reportSearchPlaceholder()).toBe('Search licenses, hosts or screens');

            component.onTabChange(HISTORY_TAB);
            expect(component.reportSearchPlaceholder()).toBe('Search playlists, actions or users');
        });

        it('does nothing when the term has not changed', () => {
            component.onTabChange(IN_PLAYLIST_TAB);

            component.onReportSearch('   ');

            expect(mediaLibraryService.getContentPlaylists).toHaveBeenCalledTimes(1);
        });

        it('says nothing matched when a searched tab comes back empty', () => {
            component.onTabChange(IN_PLAYLIST_TAB);
            component.onReportSearch('zzz');
            fixture.detectChanges();

            expect(el('single-media-library-report-empty')?.textContent).toContain(
                'No Matching Results',
            );
        });
    });

    describe('canExportReport', () => {
        it('[E7] is false on Reports until a window is applied', () => {
            expect(component.canExportReport()).toBe(false);
        });

        it('is true once an applied window has at least one row', () => {
            mediaLibraryService.getContentReports.mockReturnValue(reportPage());
            component.onDatesChange(range(1, 5));

            expect(component.canExportReport()).toBe(true);
        });

        it('is false when the applied window has no rows', () => {
            component.onDatesChange(range(1, 5));

            expect(component.canExportReport()).toBe(false);
        });

        it('is true on In Playlist once it has rows, with no window', () => {
            mediaLibraryService.getContentPlaylists.mockReturnValue(playlistPage());
            component.onTabChange(IN_PLAYLIST_TAB);

            expect(component.canExportReport()).toBe(true);
        });

        it('is false on History, which has no export', () => {
            component.onTabChange(HISTORY_TAB);
            component.onDatesChange(range(1, 5));

            expect(component.canExportReport()).toBe(false);
        });
    });

    describe('onExportReport', () => {
        it('[E14] does not export Reports when no window is applied', () => {
            component.onExportReport();

            expect(mediaLibraryService.exportContentReport).not.toHaveBeenCalled();
            expect(exportService.saveAttachment).not.toHaveBeenCalled();
        });

        it('[E15] exports the applied window and search for the open tab and saves the attachment', () => {
            const response = {} as HttpResponse<Blob>;
            mediaLibraryService.exportContentReport.mockReturnValue(of(response));
            component.onDatesChange(range(1, 5));
            component.onReportSearch('lobby');

            component.onExportReport();

            expect(mediaLibraryService.exportContentReport).toHaveBeenCalledWith(
                'content-1',
                'reports',
                expect.objectContaining({
                    startDate: '2026-01-01',
                    endDate: '2026-01-05',
                    search: 'lobby',
                }),
            );
            expect(exportService.saveAttachment).toHaveBeenCalledWith(
                response,
                expect.stringContaining('.xlsx'),
            );
        });

        it('exports In Playlist without a window', () => {
            mediaLibraryService.exportContentReport.mockReturnValue(of({} as HttpResponse<Blob>));
            component.onTabChange(IN_PLAYLIST_TAB);

            component.onExportReport();

            const params = mediaLibraryService.exportContentReport.mock.calls[0][2];
            expect(mediaLibraryService.exportContentReport.mock.calls[0][1]).toBe('playlists');
            expect(params.startDate).toBeUndefined();
            expect(params.endDate).toBeUndefined();
        });
    });
});
