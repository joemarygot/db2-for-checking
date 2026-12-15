import type { MockedObject } from 'vitest';
/** Angular Imports */
import { HttpResponse, provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { provideZonelessChangeDetection } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import {
    ActivatedRoute,
    convertToParamMap,
    ParamMap,
    provideRouter,
    Router,
} from '@angular/router';
import { BehaviorSubject, Observable, of, config as rxjsConfig, Subject, throwError } from 'rxjs';

/** Component Pantry */
import { Table } from '@ntv360/component-pantry';

/** Core Imports */
import { DealerService, ExportService, LicensesService, TimezoneService } from '@core';
import { formatFileNameDate } from '@shared';
import { ToastService } from '@shared/components/toast/toast.service';

/** Local Imports */
import { LicenseActionModalsComponent } from '../license-action-modals/license-action-modals.component';
import { SingleDealerComponent } from './single-dealer.component';
import { SINGLE_DEALER_LICENSE_MORE_ACTIONS } from './single-dealer.constants';

/** Resolves after the given number of milliseconds. */
const sleep = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms));

/** A license as the dealer licenses endpoint returns it. */
function license(licenseId: string, alias: string): Record<string, unknown> {
    return { licenseId, licenseKey: `KEY-${licenseId}`, alias, state: 'online' };
}

/** Wraps licenses in the paginated envelope the endpoint returns. */
function page(licenses: Record<string, unknown>[]): { data: unknown[]; meta: unknown } {
    return {
        data: licenses,
        meta: { pagination: { totalCount: licenses.length, hasNextPage: false } },
    };
}

/** The `columns` value of an export of every column the Licenses table shows, as the backend expects it. */
const EXPORT_COLUMNS =
    'licenseKey,tags,hostName,alias,lastUpdate,lastStartup,uploadMbps,downloadMbps,displayStatus,macAddress,anyDeskId,screenName,installDate,installRequestDate';

/** What the export endpoint answers: the workbook, with its download name in the headers. */
const EXPORT_RESPONSE = new HttpResponse<Blob>({
    body: new Blob(['alias'], {
        type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
    }),
    status: 200,
});

const ALL_LICENSES = [license('l-1', 'Front Counter'), license('l-2', 'Drive Thru')];
const SEARCHED_LICENSES = [ALL_LICENSES[0]];

describe('SingleDealerComponent Licenses refresh', () => {
    let fixture: ComponentFixture<SingleDealerComponent>;
    let dealerService: MockedObject<DealerService>;
    let exportService: MockedObject<ExportService>;

    /** What the licenses endpoint answers; swapped by a test to hold a request open. */
    let respond: (params: Record<string, unknown>) => Observable<unknown>;

    /** The page's query params; a test pushes a new map to simulate a reload or back/forward. */
    let queryParams$: BehaviorSubject<ParamMap>;

    /** Spy on `Router.navigate`, which writes the `tab` query param. */
    let navigate: ReturnType<typeof vi.spyOn>;

    const host = (): HTMLElement => fixture.nativeElement as HTMLElement;
    const component = (): any => fixture.componentInstance;

    const settle = async (): Promise<void> => {
        await fixture.whenStable();
        fixture.detectChanges();
    };

    const waitFor = async (condition: () => boolean, timeoutMs = 4000): Promise<void> => {
        const started = Date.now();
        while (!condition()) {
            if (Date.now() - started > timeoutMs) throw new Error('Timed out waiting for the page');
            await sleep(40);
            fixture.detectChanges();
        }
    };

    /** The Licenses table header's Refresh button. */
    const refreshButton = (): HTMLButtonElement | null =>
        host().querySelector<HTMLButtonElement>('ntv-button[title="Reset column filters"] button');

    const searchInput = (): HTMLInputElement | null =>
        host().querySelector<HTMLInputElement>('app-searchbar input');

    /** Query params of the latest licenses request. */
    const lastParams = (): Record<string, unknown> =>
        dealerService.getDealerLicenses.mock.lastCall![1] as Record<string, unknown>;

    const shownAliases = (): string[] =>
        component()
            .licenseData()
            .map((row: { alias: string }) => row.alias);

    const searchFor = async (term: string): Promise<void> => {
        const input = searchInput()!;
        input.value = term;
        input.dispatchEvent(new Event('input', { bubbles: true }));
        await sleep(1200);
        await settle();
    };

    const clickRefresh = async (): Promise<void> => {
        refreshButton()!.click();
        await settle();
    };

    afterEach(() => localStorage.clear());

    beforeEach(async () => {
        // The table persists column visibility, so a hidden column would leak into the next test.
        localStorage.clear();
        queryParams$ = new BehaviorSubject<ParamMap>(convertToParamMap({}));
        respond = (params) =>
            params['search'] ? of(page(SEARCHED_LICENSES)) : of(page(ALL_LICENSES));

        dealerService = {
            getDealerById: vi.fn().mockName('DealerService.getDealerById'),
            getDealerLicenses: vi.fn().mockName('DealerService.getDealerLicenses'),
            exportDealerLicenses: vi.fn().mockName('DealerService.exportDealerLicenses'),
        } as unknown as MockedObject<DealerService>;
        dealerService.exportDealerLicenses.mockReturnValue(of(EXPORT_RESPONSE));
        exportService = {
            saveAttachment: vi.fn().mockName('ExportService.saveAttachment'),
        } as unknown as MockedObject<ExportService>;
        dealerService.getDealerById.mockReturnValue(
            of(null) as unknown as ReturnType<DealerService['getDealerById']>,
        );
        dealerService.getDealerLicenses.mockImplementation(
            (_id: string, params: unknown) =>
                respond(params as Record<string, unknown>) as ReturnType<
                    DealerService['getDealerLicenses']
                >,
        );

        const timezoneService = {
            getAll: vi.fn().mockName('TimezoneService.getAll'),
        } as unknown as MockedObject<TimezoneService>;
        timezoneService.getAll.mockReturnValue(
            of({ data: [] }) as unknown as ReturnType<TimezoneService['getAll']>,
        );

        await TestBed.configureTestingModule({
            imports: [SingleDealerComponent],
            providers: [
                provideZonelessChangeDetection(),
                provideRouter([]),
                provideHttpClient(),
                provideHttpClientTesting(),
                { provide: DealerService, useValue: dealerService },
                { provide: ExportService, useValue: exportService },
                { provide: TimezoneService, useValue: timezoneService },
                {
                    provide: ActivatedRoute,
                    useValue: {
                        snapshot: { paramMap: { get: () => 'dealer-1' } },
                        queryParamMap: queryParams$,
                    },
                },
            ],
        }).compileComponents();

        navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
        fixture = TestBed.createComponent(SingleDealerComponent);
        fixture.detectChanges();
        await settle();
    });

    it('shows a Refresh button in the Licenses header that can be clicked', () => {
        const button = refreshButton();

        expect(button).not.toBeNull();
        expect(button!.disabled).toBe(false);
    });

    it('refetches page 1 of the dealer licenses from the database', async () => {
        const before = dealerService.getDealerLicenses.mock.calls.length;

        await clickRefresh();

        expect(dealerService.getDealerLicenses.mock.calls.length).toBe(before + 1);
        expect(dealerService.getDealerLicenses.mock.lastCall![0]).toBe('dealer-1');
        expect(lastParams()['page']).toBe(1);
    });

    it('clears the search and shows the unfiltered list', async () => {
        await searchFor('front');
        expect(shownAliases()).toEqual(['Front Counter']);

        await clickRefresh();

        expect(searchInput()!.value).toBe('');
        expect(component().licenseSearchTerm()).toBe('');
        expect(lastParams()['search']).toBeFalsy();
        expect(shownAliases()).toEqual(['Front Counter', 'Drive Thru']);
    });

    it('drops the Filter by selection, timezone and date range', async () => {
        component().currentLicenseFilters.set({ online: true });
        component().selectedTimezone.set('PST');
        component().selectedDateRange.set({ start: '2026-01-01', end: '2026-01-31' });
        await settle();

        await clickRefresh();

        expect(component().currentLicenseFilters()).toEqual({});
        expect(component().selectedTimezone()).toBeNull();
        expect(component().selectedDateRange()).toBeNull();
        expect(lastParams()['filters']).toBeFalsy();
    });

    it('brings back the columns the user hid', async () => {
        const table = fixture.debugElement.query(By.directive(Table)).componentInstance as Table;
        const alias = table.allColumns().find((col) => col.field === 'alias')!;
        table.toggleColumnVisibility(alias);
        await settle();
        expect(table.visibleColumns().some((col) => col.field === 'alias')).toBe(false);

        await clickRefresh();

        expect(table.visibleColumns().some((col) => col.field === 'alias')).toBe(true);
    });

    it('sends a single request when the search box was already empty', async () => {
        const before = dealerService.getDealerLicenses.mock.calls.length;

        await clickRefresh();
        await sleep(1200);

        expect(dealerService.getDealerLicenses.mock.calls.length).toBe(before + 1);
    });

    it('shows the spinner and disables Refresh until the data lands', async () => {
        let release!: () => void;
        respond = () =>
            new Observable((subscriber) => {
                release = () => {
                    subscriber.next(page(ALL_LICENSES));
                    subscriber.complete();
                };
            });

        await clickRefresh();

        expect(component().isLicensesOverlayLoading()).toBe(true);
        expect(host().querySelector('.table__ntv-wrapper--refreshing')).not.toBeNull();

        release();
        await waitFor(() => !component().isLicensesOverlayLoading());
        await waitFor(() => host().querySelector('.table__ntv-wrapper--refreshing') === null);

        expect(host().querySelector('.table__ntv-wrapper--refreshing')).toBeNull();
    });

    describe('Export button', () => {
        /** The Export button in the toolbar above the Licenses Data table, whatever it reads. */
        const exportButton = (): HTMLButtonElement | null =>
            Array.from(
                host().querySelectorAll<HTMLButtonElement>('app-table-toolbar ntv-button button'),
            ).find((button) => /Export/.test(button.textContent ?? '')) ?? null;

        const clickExport = async (): Promise<void> => {
            exportButton()!.click();
            await settle();
        };

        /** The dealer id and query of the latest export request. */
        const lastExport = (): { id: string; query: Record<string, unknown> } => {
            const [id, query] = dealerService.exportDealerLicenses.mock.lastCall!;
            return { id, query: query as unknown as Record<string, unknown> };
        };

        /** Hides a column the way the table's column settings do, so the table stops showing it. */
        const hideColumn = async (field: string): Promise<void> => {
            const table = fixture.debugElement.query(By.directive(Table))
                .componentInstance as Table;
            table.toggleColumnVisibility(table.allColumns().find((col) => col.field === field)!);
            await settle();
        };

        /** The export columns minus the given backend keys. */
        const exportColumnsWithout = (...keys: string[]): string =>
            EXPORT_COLUMNS.split(',')
                .filter((key) => !keys.includes(key))
                .join(',');

        it('reads Export, beside the search field', () => {
            expect(exportButton()!.textContent).toContain('Export');
            expect(exportButton()!.disabled).toBe(false);
        });

        it("asks for the dealer's licenses with the columns the table shows", async () => {
            await clickExport();

            expect(dealerService.exportDealerLicenses).toHaveBeenCalledTimes(1);
            expect(lastExport().id).toBe('dealer-1');
            expect(lastExport().query['columns']).toBe(EXPORT_COLUMNS);
        });

        it('never asks for the Screenshot, Activate, Actions or row number columns', async () => {
            await clickExport();

            const columns = (lastExport().query['columns'] as string).split(',');
            expect(columns).not.toContain('screenshot');
            expect(columns).not.toContain('activate');
            expect(columns).not.toContain('actions');
            expect(columns).not.toContain('rowNumber');
        });

        it('sends no page or limit, so Show More never narrows the file', async () => {
            await clickExport();

            expect('page' in lastExport().query).toBe(false);
            expect('limit' in lastExport().query).toBe(false);
        });

        it('carries the search the table is narrowed by', async () => {
            await searchFor('front');

            await clickExport();

            expect(lastExport().query['search']).toBe('front');
            expect(lastExport().query['searchFields']).toBeTruthy();
        });

        it('carries the Filter by, timezone and date range the table is narrowed by', async () => {
            component().selectedDateRange.set({ start: '2026-01-01', end: '2026-01-31' });
            await settle();
            const narrowed = component().buildLicenseQuery()['filters'];

            await clickExport();

            expect(narrowed).toBeTruthy();
            expect(lastExport().query['filters']).toEqual(narrowed);
        });

        it('exports with no filter at all when the table has none applied', async () => {
            await clickExport();

            expect(lastExport().query['search']).toBeUndefined();
            expect(lastExport().query['filters']).toBeUndefined();
        });

        it('sends only the columns left visible after one is hidden', async () => {
            await hideColumn('alias');

            await clickExport();

            expect(lastExport().query['columns']).toBe(exportColumnsWithout('alias'));
        });

        it('sends the hidden column again once it is shown again', async () => {
            await hideColumn('alias');
            await hideColumn('alias');

            await clickExport();

            expect(lastExport().query['columns']).toBe(EXPORT_COLUMNS);
        });

        it('brings the hidden columns back on Reset, and exports them', async () => {
            const table = fixture.debugElement.query(By.directive(Table))
                .componentInstance as Table;
            const shown = (field: string): boolean =>
                table.visibleColumns().some((col) => col.field === field);
            await hideColumn('alias');
            await hideColumn('host');
            expect(shown('alias')).toBe(false);
            expect(shown('host')).toBe(false);

            await clickRefresh();

            expect(shown('alias')).toBe(true);
            expect(shown('host')).toBe(true);

            await clickExport();

            expect(lastExport().query['columns']).toBe(EXPORT_COLUMNS);
        });

        it('names the file Dealer_License_ and the US date, MM-DD-YYYY', async () => {
            await clickExport();

            expect(lastExport().query['fileName']).toBe(`Dealer_License_${formatFileNameDate()}`);
            expect(lastExport().query['fileName']).toMatch(/^Dealer_License_\d{2}-\d{2}-\d{4}$/);
        });

        it('saves the downloaded file as an .xlsx', async () => {
            await clickExport();

            expect(exportService.saveAttachment).toHaveBeenCalledExactlyOnceWith(
                EXPORT_RESPONSE,
                `Dealer_License_${formatFileNameDate()}.xlsx`,
            );
        });

        it('does not reload the table or touch what it shows', async () => {
            const requests = dealerService.getDealerLicenses.mock.calls.length;
            const shown = shownAliases();

            await clickExport();

            expect(dealerService.getDealerLicenses.mock.calls.length).toBe(requests);
            expect(shownAliases()).toEqual(shown);
        });

        it('does nothing from another tab', async () => {
            component().activeTab.set(1);

            component().onToolbarAction('Export');
            await settle();

            expect(dealerService.exportDealerLicenses).not.toHaveBeenCalled();
        });

        describe('while the export is in progress', () => {
            let pending: Subject<HttpResponse<Blob>>;

            beforeEach(async () => {
                pending = new Subject<HttpResponse<Blob>>();
                dealerService.exportDealerLicenses.mockReturnValue(pending);

                await clickExport();
            });

            it('reads Exporting... and is disabled', () => {
                expect(exportButton()!.textContent).toContain('Exporting...');
                expect(exportButton()!.disabled).toBe(true);
            });

            it('does not start a second export', async () => {
                component().exportLicenses();
                await settle();

                expect(dealerService.exportDealerLicenses).toHaveBeenCalledTimes(1);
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
                dealerService.exportDealerLicenses.mockReturnValue(
                    throwError(() => new Error('export failed')),
                );

                await clickExport();
            });

            it('tells the admin in an error message with a way to retry', () => {
                expect(component().showExportErrorModal()).toBe(true);
                expect(host().textContent).toContain('Export Failed');
                expect(host().textContent).toContain('Retry');
            });

            it('saves nothing and puts the button back', () => {
                expect(exportService.saveAttachment).not.toHaveBeenCalled();
                expect(exportButton()!.textContent).not.toContain('Exporting...');
                expect(exportButton()!.disabled).toBe(false);
            });

            it('asks for the export again on Retry, and downloads it this time', async () => {
                dealerService.exportDealerLicenses.mockReturnValue(of(EXPORT_RESPONSE));

                component().onRetryLicenseExport();
                await settle();

                expect(dealerService.exportDealerLicenses).toHaveBeenCalledTimes(2);
                expect(component().showExportErrorModal()).toBe(false);
                expect(exportService.saveAttachment).toHaveBeenCalledTimes(1);
            });

            it('closes the message without exporting again', async () => {
                component().closeExportErrorModal();
                await settle();

                expect(component().showExportErrorModal()).toBe(false);
                expect(dealerService.exportDealerLicenses).toHaveBeenCalledTimes(1);
            });
        });
    });

    describe('Activity tab', () => {
        const activityIndex = (): number =>
            component().tabConfigs.findIndex((tab: { kind: string }) => tab.kind === 'activity');

        it('[NTV-762 AC1] lists an Activity tab', () => {
            expect(activityIndex()).toBeGreaterThan(-1);
            expect(component().tabs.map((tab: { label: string }) => tab.label)).toContain(
                'Activity',
            );
        });

        it('[NTV-762 AC1] shows the Activities table when the Activity tab is selected', async () => {
            expect(host().querySelector('app-dealer-activity-tab')).toBeNull();

            component().onTabChange(activityIndex());
            await settle();

            expect(host().querySelector('app-dealer-activity-tab')).not.toBeNull();
            expect(host().querySelector('[data-testid="dealer-activity-table"]')).not.toBeNull();
        });
    });

    describe('Territory tab', () => {
        const territoryIndex = (): number =>
            component().tabConfigs.findIndex((tab: { kind: string }) => tab.kind === 'territory');

        it('[NTV-519 AC1] lists a Territory tab', () => {
            expect(territoryIndex()).toBeGreaterThan(-1);
            expect(component().tabs.map((tab: { label: string }) => tab.label)).toContain(
                'Territory',
            );
        });

        it('[NTV-519 AC1] shows the territory map and side panel when the tab is selected', async () => {
            expect(host().querySelector('app-dealer-territory-tab')).toBeNull();

            component().onTabChange(territoryIndex());
            await settle();

            expect(host().querySelector('app-dealer-territory-tab')).not.toBeNull();
            expect(host().querySelector('[data-testid="dealer-territory-map"]')).not.toBeNull();
            expect(host().querySelector('[data-testid="dealer-territory-panel"]')).not.toBeNull();
        });

        it('[NTV-519 AC1] opens the Territory tab from ?tab=territory', async () => {
            queryParams$.next(convertToParamMap({ tab: 'territory' }));
            await settle();

            expect(component().activeTab()).toBe(territoryIndex());
            expect(host().querySelector('[data-testid="dealer-territory-map"]')).not.toBeNull();
            expect(host().querySelector('[data-testid="dealer-territory-panel"]')).not.toBeNull();
        });

        it('[NTV-519 AC1] selecting Territory writes tab=territory to the URL', () => {
            component().onTabChange(territoryIndex());

            expect(navigate).toHaveBeenCalledWith(
                [],
                expect.objectContaining({ queryParams: { tab: 'territory' } }),
            );
        });
    });

    describe('tab in the URL', () => {
        const indexOf = (kind: string): number =>
            component().tabConfigs.findIndex((tab: { kind: string }) => tab.kind === kind);

        it('writes the selected tab to the `tab` query param', () => {
            component().onTabChange(indexOf('territory'));

            expect(navigate).toHaveBeenCalledWith(
                [],
                expect.objectContaining({
                    queryParams: { tab: 'territory' },
                    queryParamsHandling: 'merge',
                    replaceUrl: true,
                }),
            );
        });

        it('drops the `tab` query param for Licenses, the default tab', () => {
            component().onTabChange(0);

            expect(navigate).toHaveBeenCalledWith(
                [],
                expect.objectContaining({ queryParams: { tab: null } }),
            );
        });

        it('opens the tab the query param names after a reload', async () => {
            queryParams$.next(convertToParamMap({ tab: 'territory' }));
            await settle();

            expect(component().activeTab()).toBe(indexOf('territory'));
            expect(host().querySelector('app-dealer-territory-tab')).not.toBeNull();
        });

        it('reads a multi-word tab like Impersonate Log', () => {
            queryParams$.next(convertToParamMap({ tab: 'impersonate-log' }));

            expect(component().activeTab()).toBe(4);
        });

        it('falls back to Licenses for an unknown tab', () => {
            queryParams$.next(convertToParamMap({ tab: 'nope' }));

            expect(component().activeTab()).toBe(0);
        });
    });

    describe('three-dot menu actions', () => {
        const row = { id: 'lic-1' };

        it('[NTV-566 AC1] the menu lists Screenshot, Reboot Player in order', () => {
            expect(SINGLE_DEALER_LICENSE_MORE_ACTIONS.map((action) => action.name)).toEqual([
                'Screenshot',
                'Reboot Player',
            ]);
        });

        it('[NTV-566 AC2] selecting Screenshot opens the action flow for that license', async () => {
            component().onActionClick({ action: 'Screenshot', row });
            await settle();

            expect(component().licenseActionRequest()).toEqual({
                action: 'screenshot',
                licenseId: 'lic-1',
            });
            expect(
                host().querySelector('[data-testid="license-action-confirm-modal"]'),
            ).not.toBeNull();
        });

        it('[NTV-566 AC2] selecting Reboot Player opens the action flow for that license', () => {
            component().onActionClick({ action: 'Reboot Player', row });

            expect(component().licenseActionRequest()).toEqual({
                action: 'reboot-player',
                licenseId: 'lic-1',
            });
        });

        it('[NTV-566 E1] delete opens the delete prompt, not an action modal', () => {
            const prompt = vi
                .spyOn(component(), 'promptLicenseDelete')
                .mockImplementation(() => {});

            component().onActionClick({ action: 'delete', row });

            expect(prompt).toHaveBeenCalledWith(row);
            expect(component().licenseActionRequest()).toBeNull();
        });

        it('[NTV-566 E2] an unknown action opens no modal', () => {
            component().onActionClick({ action: 'Explode', row });

            expect(component().licenseActionRequest()).toBeNull();
        });

        it('[NTV-566 E3] closing the flow clears the request and removes the modal', async () => {
            component().onActionClick({ action: 'Screenshot', row });
            await settle();

            fixture.debugElement
                .query(By.directive(LicenseActionModalsComponent))
                .componentInstance.onCancel();
            await settle();

            expect(component().licenseActionRequest()).toBeNull();
            expect(host().querySelector('app-license-action-modals')).toBeNull();
        });
    });

    describe('activate / deactivate toggle', () => {
        let licensesService: LicensesService;
        let update: ReturnType<typeof vi.spyOn>;
        let deviceInfo: ReturnType<typeof vi.spyOn>;
        let unlink: ReturnType<typeof vi.spyOn>;
        let toastError: ReturnType<typeof vi.spyOn>;

        /** Every confirmation modal on the page, including ones portalled to the body. */
        const modals = (): HTMLElement[] =>
            Array.from(
                document.querySelectorAll<HTMLElement>('[data-testid="confirmation-modal"]'),
            );

        const modalTitled = (title: string): HTMLElement | null =>
            modals().find(
                (m) => m.querySelector('.confirmation-modal__title')?.textContent?.trim() === title,
            ) ?? null;

        const modalMessage = (modal: HTMLElement): string =>
            modal.querySelector('.confirmation-modal__message')?.textContent?.trim() ?? '';

        const modalButtons = (modal: HTMLElement): HTMLElement[] =>
            Array.from(
                modal.querySelectorAll<HTMLElement>('.confirmation-modal__actions ntv-button'),
            );

        const buttonLabel = (button: HTMLElement): string => button.textContent?.trim() ?? '';

        const clickButton = async (modal: HTMLElement, label: string): Promise<void> => {
            const button = modalButtons(modal).find((b) => buttonLabel(b) === label)!;
            (button.querySelector('button') ?? button).click();
            await settle();
        };

        const row = (id: string): any =>
            component()
                .licenseData()
                .find((r: { id: string }) => r.id === id);

        /** Toggles the given row to `checked` the way the table cell does. */
        const toggle = async (id: string, checked: boolean): Promise<void> => {
            component().onActivateToggle(checked, row(id));
            await settle();
        };

        beforeEach(() => {
            component().licenseData.update((rows: { id: string }[]) =>
                rows.map((r) => ({ ...r, activate: r.id === 'l-1' })),
            );
            fixture.detectChanges();

            licensesService = TestBed.inject(LicensesService);
            update = vi
                .spyOn(licensesService, 'update')
                .mockReturnValue(of({}) as unknown as ReturnType<LicensesService['update']>);
            deviceInfo = vi
                .spyOn(licensesService, 'getLicenseDeviceInfo')
                .mockReturnValue(
                    of({ serialKey: 'SN-1' }) as unknown as ReturnType<
                        LicensesService['getLicenseDeviceInfo']
                    >,
                );
            unlink = vi
                .spyOn(licensesService, 'sendDeviceControlCommand')
                .mockReturnValue(
                    of({}) as unknown as ReturnType<LicensesService['sendDeviceControlCommand']>,
                );
            toastError = vi
                .spyOn(TestBed.inject(ToastService), 'error')
                .mockImplementation(() => undefined as never);
        });

        it('[NTV-378 AC1a] toggling an active license off opens the Deactivate confirmation', async () => {
            await toggle('l-1', false);

            expect(modalTitled('Deactivate License')).not.toBeNull();
        });

        it('[NTV-378 AC1a] Cancel closes the confirmation without changing the license', async () => {
            await toggle('l-1', false);

            await clickButton(modalTitled('Deactivate License')!, 'Cancel');

            expect(modalTitled('Deactivate License')).toBeNull();
            expect(update).not.toHaveBeenCalled();
            expect(unlink).not.toHaveBeenCalled();
            expect(row('l-1').activate).toBe(true);
        });

        it('[NTV-378 AC1b] Deactivate unlinks the device, sets the license inactive and shows success', async () => {
            await toggle('l-1', false);

            await clickButton(modalTitled('Deactivate License')!, 'Deactivate');

            expect(update).toHaveBeenCalledWith('l-1', { isActivated: false });
            expect(unlink).toHaveBeenCalledWith('unlinkLicense', ['l-1']);
            expect(update.mock.invocationCallOrder[0]).toBeLessThan(
                unlink.mock.invocationCallOrder[0],
            );
            expect(row('l-1').activate).toBe(false);
            expect(modalTitled('Deactivate License')).toBeNull();
            expect(modalTitled('License Deactivated')).not.toBeNull();
        });

        it('[NTV-378 AC1c] the deactivate success modal button reads Ok', async () => {
            await toggle('l-1', false);
            await clickButton(modalTitled('Deactivate License')!, 'Deactivate');

            expect(modalButtons(modalTitled('License Deactivated')!).map(buttonLabel)).toEqual([
                'Ok',
            ]);
        });

        it('[NTV-378 AC1c] clicking the deactivate success button closes the modal', async () => {
            await toggle('l-1', false);
            await clickButton(modalTitled('Deactivate License')!, 'Deactivate');
            const success = modalTitled('License Deactivated')!;

            await clickButton(success, buttonLabel(modalButtons(success)[0]));

            expect(modalTitled('License Deactivated')).toBeNull();
        });

        it('[NTV-378 AC2a] toggling an inactive license on activates it with no confirmation', async () => {
            await toggle('l-2', true);

            expect(modalTitled('Activate License')).toBeNull();
            expect(update).toHaveBeenCalledWith('l-2', { isActivated: true });
            expect(row('l-2').activate).toBe(true);
            expect(modalTitled('License Activated')).not.toBeNull();
        });

        /** Turns l-2 on, confirming only if the page asks for a confirmation. */
        const activate = async (): Promise<void> => {
            await toggle('l-2', true);
            const confirm = modalTitled('Activate License');
            if (confirm) await clickButton(confirm, 'Activate');
        };

        it('[NTV-378 AC2b] the activate success modal button reads Ok', async () => {
            await activate();

            expect(modalButtons(modalTitled('License Activated')!).map(buttonLabel)).toEqual([
                'Ok',
            ]);
        });

        it('[NTV-378 AC2b] clicking the activate success button closes the modal', async () => {
            await activate();
            const success = modalTitled('License Activated')!;

            await clickButton(success, buttonLabel(modalButtons(success)[0]));

            expect(modalTitled('License Activated')).toBeNull();
        });

        it('[NTV-378 E1] a failed device-info read opens no modal and throws no uncaught error', async () => {
            let uncaught: unknown = null;
            const previous = rxjsConfig.onUnhandledError;
            rxjsConfig.onUnhandledError = (err) => (uncaught = err);
            deviceInfo.mockReturnValue(throwError(() => new Error('device-info down')));

            try {
                await toggle('l-1', false);
                await sleep(20);
            } finally {
                rxjsConfig.onUnhandledError = previous;
            }

            expect(uncaught).toBeNull();
            expect(modalTitled('Deactivate License')).toBeNull();
        });

        it('[NTV-378 E2] a blank serial key shows the generic deactivate message', async () => {
            deviceInfo.mockReturnValue(
                of({ serialKey: '   ' }) as unknown as ReturnType<
                    LicensesService['getLicenseDeviceInfo']
                >,
            );

            await toggle('l-1', false);

            expect(modalMessage(modalTitled('Deactivate License')!)).toBe(
                'Are you sure you want to deactivate this license? It will no longer be available for use until it is reactivated.',
            );
        });

        it('[NTV-378 E2] no device info shows the generic deactivate message', async () => {
            deviceInfo.mockReturnValue(
                of(null) as unknown as ReturnType<LicensesService['getLicenseDeviceInfo']>,
            );

            await toggle('l-1', false);

            expect(component().pendingActivation().isPaired).toBe(false);
            expect(modalMessage(modalTitled('Deactivate License')!)).toContain(
                'Are you sure you want to deactivate this license?',
            );
        });

        it('[NTV-378 E3] a paired license warns that deactivating unlinks the player', async () => {
            await toggle('l-1', false);

            expect(modalMessage(modalTitled('Deactivate License')!)).toBe(
                'Deactivating license KEY-l-1 will unlink it from its player device. The device will stop pulling content until it is linked again.',
            );
        });

        it('[NTV-378 E4] an unpaired deactivate only saves the state and does not unlink', async () => {
            deviceInfo.mockReturnValue(
                of({ serialKey: '' }) as unknown as ReturnType<
                    LicensesService['getLicenseDeviceInfo']
                >,
            );
            await toggle('l-1', false);

            await clickButton(modalTitled('Deactivate License')!, 'Deactivate');

            expect(update).toHaveBeenCalledTimes(1);
            expect(update).toHaveBeenCalledWith('l-1', { isActivated: false });
            expect(unlink).not.toHaveBeenCalled();
            expect(modalMessage(modalTitled('License Deactivated')!)).toBe(
                'License KEY-l-1 has been successfully deactivated.',
            );
        });

        it('[NTV-378 E5] a failed unlink puts the license back to active and shows an error', async () => {
            unlink.mockReturnValue(throwError(() => new Error('unlink failed')));
            await toggle('l-1', false);

            await clickButton(modalTitled('Deactivate License')!, 'Deactivate');

            expect(update).toHaveBeenNthCalledWith(1, 'l-1', { isActivated: false });
            expect(update).toHaveBeenNthCalledWith(2, 'l-1', { isActivated: true });
            expect(toastError).toHaveBeenCalledWith(
                'We could not deactivate license KEY-l-1. Please try again.',
                'Could not deactivate license',
            );
            expect(modalTitled('License Deactivated')).toBeNull();
            expect(row('l-1').activate).toBe(true);
        });

        it('[NTV-378 E6] a failed deactivate save never unlinks and shows an error', async () => {
            update.mockReturnValue(throwError(() => new Error('save failed')));
            await toggle('l-1', false);

            await clickButton(modalTitled('Deactivate License')!, 'Deactivate');

            expect(unlink).not.toHaveBeenCalled();
            expect(toastError).toHaveBeenCalled();
            expect(modalTitled('Deactivate License')).toBeNull();
            expect(row('l-1').activate).toBe(true);
        });

        it('[NTV-378 E7] a paired deactivate success says the player was unlinked', async () => {
            await toggle('l-1', false);

            await clickButton(modalTitled('Deactivate License')!, 'Deactivate');

            expect(modalMessage(modalTitled('License Deactivated')!)).toBe(
                'License KEY-l-1 has been deactivated and unlinked from its player device.',
            );
        });

        it('[NTV-378 E9] a failed activate shows an error and leaves the license inactive', async () => {
            update.mockReturnValue(throwError(() => new Error('save failed')));

            await activate();

            expect(toastError).toHaveBeenCalledWith(
                'We could not activate license KEY-l-2. Please try again.',
                'Could not activate license',
            );
            expect(component().pendingActivation()).toBeNull();
            expect(modalTitled('License Activated')).toBeNull();
            expect(row('l-2').activate).toBe(false);
        });
    });

    describe('licenses table height', () => {
        const licensesTable = (): any =>
            fixture.debugElement
                .queryAll(By.directive(Table))
                .map((d) => d.componentInstance)
                .find((t: any) => {
                    const data = typeof t.data === 'function' ? t.data() : t.data;
                    return data === component().licenseData();
                });

        const tableHeight = (): unknown => {
            const value = licensesTable().tableHeight;
            return typeof value === 'function' ? value() : value;
        };

        it('[NTV-378 E8] stays auto at 15 rows or fewer', () => {
            expect(component().licenseData().length).toBeLessThanOrEqual(15);
            expect(tableHeight()).toBe('auto');
        });

        it('[NTV-378 E8] caps at 680px past 15 rows', async () => {
            const many = Array.from({ length: 16 }, (_, i) => license(`m-${i}`, `Alias ${i}`));
            respond = () => of(page(many));

            await clickRefresh();
            await waitFor(() => component().licenseData().length === 16);

            expect(tableHeight()).toBe('680px');
        });
    });
});
