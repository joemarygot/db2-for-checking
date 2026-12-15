import type { MockedObject } from 'vitest';
/** Angular Imports */
import { HttpResponse, provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { provideZonelessChangeDetection } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { provideRouter } from '@angular/router';
import { Observable, of, Subject, throwError } from 'rxjs';

/** Third Party Imports */
import { Table } from '@ntv360/component-pantry';

/** Core Imports */
import { ApiDealerInformation, DealerService, ExportService, FilestackUploadService } from '@core';

/** Shared Imports */
import { BaseQueryParams, FilterOption } from '@shared';

/** Local Imports */
import { DEALER_FILTER_OPTIONS } from './constants/layout.constant';
import { DEALER_DEFAULT_SORT } from './constants/table.constant';
import { DealersComponent } from './dealers.component';

/** A dealer as the dealers endpoint returns it. */
function dealer(ownerId: string, businessName: string): ApiDealerInformation {
    return {
        user: {},
        clientInformation: { ownerId, alias: businessName, businessName, metadata: {} },
        status: { statusLabel: 'active' },
        userClientAssignmentId: `assignment-${ownerId}`,
        licenses: { total: 3, unassigned: 0, online: 3, offline: 0 },
        hosts: { total: 1, active: 1, scheduled: 0 },
        advertisers: { total: 1, active: 1 },
        age: 45,
        riskStatus: 'onTrack',
    } as unknown as ApiDealerInformation;
}

/** The full, unfiltered dealer list. */
const ALL_DEALERS = [
    dealer('d-1', 'Fiesta Vallarta'),
    dealer('d-2', 'Lobby Cafe'),
    dealer('d-3', 'Sushi Grill'),
];

/** The dealers a search for "fiesta" narrows the list to. */
const SEARCHED_DEALERS = [ALL_DEALERS[0]];

/** The dealers an "Unassigned: Less than 20%" filter narrows the list to. */
const FILTERED_DEALERS = [ALL_DEALERS[1]];

/** Wraps dealers in the paginated envelope the endpoint returns. */
function page(dealers: ApiDealerInformation[]): { data: ApiDealerInformation[]; meta: unknown } {
    return {
        data: dealers,
        meta: { pagination: { totalCount: dealers.length, hasNextPage: false } },
    };
}

/** Resolves after the given number of milliseconds. */
const sleep = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms));

/** The `columns` value of an export of every column the table shows, as the backend expects it. */
const EXPORT_COLUMNS =
    'alias,businessName,contactPerson,age,licensesTotal,licensesUnassigned,licensesOnline,licensesOffline,hostsScheduled,hostsTotal,hostsActive,advertisersTotal,advertisersActive,status';

/** What the export endpoint answers: the file, with its download name in the headers. */
const EXPORT_RESPONSE = new HttpResponse<Blob>({
    body: new Blob(['alias'], { type: 'text/csv' }),
    status: 200,
});

describe('DealersComponent', () => {
    let fixture: ComponentFixture<DealersComponent>;
    let dealerService: MockedObject<DealerService>;
    let exportService: MockedObject<ExportService>;

    /** Order in which the page cleared the cache and asked for dealers. */
    let callLog: string[];

    /** What the dealers endpoint answers; swapped by a test to hold a request open. */
    let respond: (params: Record<string, unknown>) => Observable<unknown>;

    const host = (): HTMLElement => fixture.nativeElement as HTMLElement;
    const component = (): any => fixture.componentInstance;

    /** The query params of the latest dealers request. */
    const lastParams = (): Record<string, unknown> =>
        dealerService.getDealers.mock.lastCall![0] as Record<string, unknown>;

    /** Polls until a condition holds, letting the page re-render in between. */
    const waitFor = async (condition: () => boolean, timeoutMs = 4000): Promise<void> => {
        const started = Date.now();
        while (!condition()) {
            if (Date.now() - started > timeoutMs) throw new Error('Timed out waiting for the page');
            await sleep(40);
            fixture.detectChanges();
        }
    };

    const settle = async (): Promise<void> => {
        await fixture.whenStable();
        fixture.detectChanges();
    };

    /** The table header's Refresh button. */
    const refreshButton = (): HTMLButtonElement | null =>
        host().querySelector<HTMLButtonElement>('ntv-button[title="Reset column filters"] button');

    const searchInput = (): HTMLInputElement | null =>
        host().querySelector<HTMLInputElement>('app-searchbar input');

    /** Names of the dealers the table holds. */
    const shownDealers = (): string[] =>
        component()
            .dealerData()
            .map((row: { businessName: string }) => row.businessName);

    /** Types into the search box and waits out the debounces until the results land. */
    const searchFor = async (term: string): Promise<void> => {
        const input = searchInput()!;
        input.value = term;
        input.dispatchEvent(new Event('input', { bubbles: true }));
        await sleep(1200);
        await settle();
    };

    /** Ticks a Filter by option the way the dropdown does, then reports the selection. */
    const applyFilter = async (label: string): Promise<void> => {
        const options = structuredClone(component().filterOptions()) as FilterOption[];
        const tick = (nodes: FilterOption[]): void =>
            nodes.forEach((node) => {
                if (node.label === label) node.checked = true;
                if (node.children) tick(node.children);
            });
        tick(options);

        component().filterOptions.set(options);
        component().onFilterOptionClick(options);
        await settle();
    };

    const filterChips = (): HTMLElement[] =>
        Array.from(host().querySelectorAll<HTMLElement>('.filter-chip'));

    const filterCounter = (): HTMLElement | null => host().querySelector('.main-btn__count');

    const clickRefresh = async (): Promise<void> => {
        refreshButton()!.click();
        await settle();
    };

    /** The Export button in the toolbar above the Dealer Data table, whatever it currently reads. */
    const exportButton = (): HTMLButtonElement | null =>
        Array.from(
            host().querySelectorAll<HTMLButtonElement>('app-table-toolbar ntv-button button'),
        ).find((button) => /Export/.test(button.textContent ?? '')) ?? null;

    const clickExport = async (): Promise<void> => {
        exportButton()!.click();
        await settle();
    };

    /** Hides a column the way the table's column settings do, so the table stops showing it. */
    const hideColumn = async (field: string): Promise<void> => {
        const table = fixture.debugElement.query(By.directive(Table)).componentInstance as Table;
        table.toggleColumnVisibility(table.allColumns().find((col) => col.field === field)!);
        await settle();
    };

    /** The export columns minus the given backend keys. */
    const exportColumnsWithout = (...keys: string[]): string =>
        EXPORT_COLUMNS.split(',')
            .filter((key) => !keys.includes(key))
            .join(',');

    /** The icon of the status modal the page raises, or null while none is up. */
    afterEach(() => localStorage.clear());

    beforeEach(async () => {
        // The table persists column visibility, so a hidden column would leak into the next test.
        localStorage.clear();
        callLog = [];

        respond = (params) => {
            if (params['search']) return of(page(SEARCHED_DEALERS));
            if (params['unassigned']) return of(page(FILTERED_DEALERS));
            return of(page(ALL_DEALERS));
        };

        dealerService = {
            getDealers: vi.fn().mockName('DealerService.getDealers'),
            getDealerStats: vi.fn().mockName('DealerService.getDealerStats'),
            getSetupProgressStats: vi.fn().mockName('DealerService.getSetupProgressStats'),
            getDealerRiskStats: vi.fn().mockName('DealerService.getDealerRiskStats'),
            clearCache: vi.fn().mockName('DealerService.clearCache'),
            exportDealers: vi.fn().mockName('DealerService.exportDealers'),
        } as unknown as MockedObject<DealerService>;
        dealerService.getDealers.mockImplementation((params?: BaseQueryParams) => {
            callLog.push('getDealers');
            return respond((params ?? {}) as Record<string, unknown>) as ReturnType<
                DealerService['getDealers']
            >;
        });
        dealerService.getDealerStats.mockReturnValue(of({ data: null }) as any);
        dealerService.clearCache.mockImplementation(() => {
            callLog.push('clearCache');
        });
        dealerService.exportDealers.mockReturnValue(of(EXPORT_RESPONSE));
        exportService = {
            saveAttachment: vi.fn().mockName('ExportService.saveAttachment'),
        } as unknown as MockedObject<ExportService>;

        await TestBed.configureTestingModule({
            imports: [DealersComponent],
            providers: [
                provideZonelessChangeDetection(),
                provideHttpClient(),
                provideHttpClientTesting(),
                provideRouter([]),
                { provide: DealerService, useValue: dealerService },
                { provide: ExportService, useValue: exportService },
                {
                    provide: FilestackUploadService,
                    useValue: {
                        uploadFile: vi.fn().mockName('FilestackUploadService.uploadFile'),
                    } as unknown as MockedObject<FilestackUploadService>,
                },
            ],
        }).compileComponents();

        fixture = TestBed.createComponent(DealersComponent);
        fixture.detectChanges();
        await waitFor(() => !!refreshButton());
    });

    it('should create', () => {
        expect(fixture.componentInstance).toBeTruthy();
    });

    describe('Refresh button', () => {
        it('is clickable', () => {
            const button = refreshButton()!;

            expect(button).not.toBeNull();
            expect(button.disabled).toBe(false);
        });

        it('fetches the latest dealers from the server instead of replaying the cache', async () => {
            callLog.length = 0;

            await clickRefresh();

            expect(dealerService.clearCache).toHaveBeenCalledTimes(1);
            expect(callLog).toEqual(['clearCache', 'getDealers']);
        });

        it('shows the latest unfiltered list in the Dealer Data table', async () => {
            await applyFilter('Less than 20%');
            expect(shownDealers()).toEqual(['Lobby Cafe']);

            await clickRefresh();

            expect(shownDealers()).toEqual(['Fiesta Vallarta', 'Lobby Cafe', 'Sushi Grill']);
            expect(lastParams()['unassigned']).toBeUndefined();
        });

        it('refreshes with a single request', async () => {
            const before = dealerService.getDealers.mock.calls.length;

            await clickRefresh();

            expect(dealerService.getDealers.mock.calls.length - before).toBe(1);
        });

        describe('after a search', () => {
            beforeEach(async () => {
                await searchFor('fiesta');
            });

            it('has narrowed the table to the matches first', () => {
                expect(lastParams()['search']).toBe('fiesta');
                expect(shownDealers()).toEqual(['Fiesta Vallarta']);
            });

            it('empties the search box', async () => {
                await clickRefresh();

                expect(searchInput()!.value).toBe('');
            });

            it('drops the search from the request and shows fresh, unfiltered results', async () => {
                await clickRefresh();

                expect(lastParams()['search']).toBeUndefined();
                expect(shownDealers()).toEqual(['Fiesta Vallarta', 'Lobby Cafe', 'Sushi Grill']);
            });
        });

        describe('after a Filter by selection', () => {
            beforeEach(async () => {
                await applyFilter('Less than 20%');
            });

            it('has shown the filter as a chip and on the counter first', () => {
                expect(filterChips().length).toBe(1);
                expect(filterChips()[0].textContent).toContain('Less than 20%');
                expect(filterCounter()?.textContent?.trim()).toBe('1');
            });

            it('removes every applied filter from the request', async () => {
                expect(lastParams()['unassigned']).toBeDefined();

                await clickRefresh();

                expect(lastParams()['unassigned']).toBeUndefined();
            });

            it('removes the applied-filter chips', async () => {
                await clickRefresh();

                expect(filterChips().length).toBe(0);
            });

            it('removes the counter from the Filter by button', async () => {
                await clickRefresh();

                expect(filterCounter()).toBeNull();
            });

            it('leaves the shared filter options unticked for the next visit', async () => {
                await clickRefresh();

                const anyChecked = (nodes: FilterOption[]): boolean =>
                    nodes.some((node) => node.checked || anyChecked(node.children ?? []));
                expect(anyChecked(DEALER_FILTER_OPTIONS)).toBe(false);
            });
        });

        it('treats the page as a fresh load: search, filters and sort all cleared together', async () => {
            await searchFor('fiesta');
            await applyFilter('Less than 20%');

            await clickRefresh();

            expect(searchInput()!.value).toBe('');
            expect(filterChips().length).toBe(0);
            expect(filterCounter()).toBeNull();
            expect(lastParams()['search']).toBeUndefined();
            expect(lastParams()['unassigned']).toBeUndefined();
            expect(lastParams()['sortBy']).toBe(DEALER_DEFAULT_SORT.field);
            expect(shownDealers()).toEqual(['Fiesta Vallarta', 'Lobby Cafe', 'Sushi Grill']);
        });

        describe('while the refresh is in progress', () => {
            let pending: Subject<unknown>;

            beforeEach(async () => {
                pending = new Subject<unknown>();
                respond = () => pending;

                await clickRefresh();
            });

            it('shows a spinner', () => {
                expect(host().querySelector('.table__loading-spinner')).not.toBeNull();
            });

            it('disables the Refresh button', () => {
                expect(host().querySelector('.table__ntv-wrapper--refreshing')).not.toBeNull();
            });

            it('does not start another refresh when it is clicked again', async () => {
                const requests = dealerService.getDealers.mock.calls.length;
                const clears = dealerService.clearCache.mock.calls.length;

                await clickRefresh();

                expect(dealerService.getDealers.mock.calls.length).toBe(requests);
                expect(dealerService.clearCache.mock.calls.length).toBe(clears);
            });

            it('turns the spinner off and the button back on once the refresh completes', async () => {
                pending.next(page(ALL_DEALERS));
                pending.complete();
                await settle();

                expect(host().querySelector('.table__loading-spinner')).toBeNull();
                expect(host().querySelector('.table__ntv-wrapper--refreshing')).toBeNull();
                expect(shownDealers()).toEqual(['Fiesta Vallarta', 'Lobby Cafe', 'Sushi Grill']);
            });
        });
    });

    describe('Export button', () => {
        it('is an accent button reading Export', () => {
            expect(exportButton()!.textContent).toContain('Export');
            expect(component().toolbarButtons()[0].variant).toBe('accent');
        });

        it('asks for every dealer with the columns the table shows', async () => {
            await clickExport();

            expect(dealerService.exportDealers).toHaveBeenCalledExactlyOnceWith({
                columns: EXPORT_COLUMNS,
            });
        });

        it('sends nothing but the columns, whatever the table is currently narrowed by', async () => {
            await searchFor('fiesta');
            await applyFilter('Less than 20%');
            component().selectedRows.set([ALL_DEALERS[0]]);

            await clickExport();

            expect(dealerService.exportDealers).toHaveBeenCalledExactlyOnceWith({
                columns: EXPORT_COLUMNS,
            });
        });

        it('sends only the columns left visible after one is hidden', async () => {
            await hideColumn('age');

            await clickExport();

            expect(dealerService.exportDealers).toHaveBeenCalledExactlyOnceWith({
                columns: exportColumnsWithout('age'),
            });
        });

        it('brings the hidden columns back on Reset, and exports them', async () => {
            const table = fixture.debugElement.query(By.directive(Table))
                .componentInstance as Table;
            const shown = (field: string): boolean =>
                table.visibleColumns().some((col) => col.field === field);
            await hideColumn('age');
            await hideColumn('hosts.schedule');
            expect(shown('age')).toBe(false);
            expect(shown('hosts.schedule')).toBe(false);

            await clickRefresh();

            expect(shown('age')).toBe(true);
            expect(shown('hosts.schedule')).toBe(true);

            await clickExport();

            expect(dealerService.exportDealers).toHaveBeenCalledExactlyOnceWith({
                columns: EXPORT_COLUMNS,
            });
        });

        it('leaves a hidden group sub-column out of the payload', async () => {
            await hideColumn('hosts.schedule');
            await hideColumn('licenses.offline');

            await clickExport();

            expect(dealerService.exportDealers).toHaveBeenCalledExactlyOnceWith({
                columns: exportColumnsWithout('hostsScheduled', 'licensesOffline'),
            });
        });

        it('sends the hidden column again once it is shown again', async () => {
            await hideColumn('age');
            await hideColumn('age');

            await clickExport();

            expect(dealerService.exportDealers).toHaveBeenCalledExactlyOnceWith({
                columns: EXPORT_COLUMNS,
            });
        });

        it('does not reload the table or touch what it shows', async () => {
            const requests = dealerService.getDealers.mock.calls.length;
            const shown = shownDealers();

            await clickExport();

            expect(dealerService.getDealers.mock.calls.length).toBe(requests);
            expect(shownDealers()).toEqual(shown);
        });

        it('saves the downloaded file under the name the server gave it', async () => {
            await clickExport();

            expect(exportService.saveAttachment).toHaveBeenCalledExactlyOnceWith(
                EXPORT_RESPONSE,
                'Dealer Data.csv',
            );
        });

        describe('while the export is in progress', () => {
            let pending: Subject<HttpResponse<Blob>>;

            beforeEach(async () => {
                pending = new Subject<HttpResponse<Blob>>();
                dealerService.exportDealers.mockReturnValue(pending);

                await clickExport();
            });

            it('reads Exporting... and is disabled', () => {
                expect(exportButton()!.textContent).toContain('Exporting...');
                expect(exportButton()!.disabled).toBe(true);
            });

            it('does not start a second export', async () => {
                component().exportDealers();
                await settle();

                expect(dealerService.exportDealers).toHaveBeenCalledTimes(1);
            });

            it('goes back to Export and saves the file once it arrives', async () => {
                pending.next(EXPORT_RESPONSE);
                pending.complete();
                await settle();

                expect(exportButton()!.textContent).not.toContain('Exporting...');
                expect(exportButton()!.disabled).toBe(false);
                expect(exportService.saveAttachment).toHaveBeenCalledTimes(1);
            });
        });

        describe('when the export fails', () => {
            beforeEach(async () => {
                dealerService.exportDealers.mockReturnValue(
                    throwError(() => new Error('export failed')),
                );

                await clickExport();
            });

            it('tells the user in an error message', () => {
                expect(component().showStatusModal()).toBe(true);
                expect(component().statusModalType()).toBe('error');
                expect(component().statusModalTitle()).toBe('Export Failed');
            });

            it('saves nothing and lets the user try again', () => {
                expect(exportService.saveAttachment).not.toHaveBeenCalled();
                expect(exportButton()!.textContent).not.toContain('Exporting...');
                expect(exportButton()!.disabled).toBe(false);
            });
        });
    });
});
