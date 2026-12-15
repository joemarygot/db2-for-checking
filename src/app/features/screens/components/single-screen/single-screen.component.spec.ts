import { HttpErrorResponse, provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, DeferBlockState, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { provideRouter, Router } from '@angular/router';
import { EMPTY, of, Subject, throwError } from 'rxjs';

import {
    ApiDeviceTelemetry,
    ApiGetAllResponse,
    ApiLicense,
    ApiScreenType,
    AuthService,
    HostsService,
    LicensesService,
    ScreensService,
} from '@core';
import {
    ConfirmationModalComponent,
    LicensePickerModalComponent,
    SavingModalComponent,
} from '@shared';

import { toSingleScreenLicenseRow, toSpeedCell } from '@features/screens/utils/single-screen.util';
import { SingleScreenComponent } from './single-screen.component';

/** Wraps licenses in a one-page list response */
const licensePage = (licenses: object[]): ApiGetAllResponse<ApiLicense> => ({
    data: licenses as ApiLicense[],
    meta: {
        timestamp: '2026-11-17T00:00:00.000Z',
        statusCode: 200,
        pagination: {
            totalCount: licenses.length,
            page: 1,
            limit: 100,
            totalPages: 1,
            hasNextPage: false,
            hasPreviousPage: false,
        },
    },
});

/** Licenses on the screen, in License List order */
const SCREEN_LICENSES = [
    { licenseId: 'license-a', alias: 'Lobby', licenseKey: 'KEY-A' },
    { licenseId: 'license-b', alias: '', licenseKey: 'KEY-B' },
];

describe('SingleScreenComponent', () => {
    let component: SingleScreenComponent;
    let fixture: ComponentFixture<SingleScreenComponent>;

    beforeEach(async () => {
        await TestBed.configureTestingModule({
            imports: [SingleScreenComponent],
            providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting()],
        }).compileComponents();

        fixture = TestBed.createComponent(SingleScreenComponent);
        component = fixture.componentInstance;
        await fixture.whenStable();
    });

    it('should create', () => {
        expect(component).toBeTruthy();
    });

    describe('NTV-686 Single Screen page', () => {
        const SCREEN = {
            screenId: 'screen-1',
            screenName: 'Lobby Screen',
            description: 'Front desk',
            screenTypeId: 'type-ad',
            ownerId: 'dealer-1',
            ownerName: 'Acme Signs',
            hostLocationId: 'host-1',
            hostLocationName: 'HQ Lobby',
            createdByName: 'Jane Doe',
            templateName: 'Standard Template V2',
            metadata: { notes: 'Mounted by the entrance' },
        };

        const TEMPLATE = {
            id: 'template-1',
            name: 'Standard Template V2',
            canvasWidth: 1920,
            canvasHeight: 1080,
            zones: [
                { id: 'main', name: 'Main', xPos: 0, yPos: 0, width: 800, height: 600, zIndex: 1 },
                {
                    id: 'logo',
                    name: 'Logo',
                    xPos: 800,
                    yPos: 0,
                    width: 200,
                    height: 200,
                    zIndex: 2,
                },
            ],
        };

        const query = (testId: string): HTMLElement | null =>
            fixture.nativeElement.querySelector(`[data-testid="${testId}"]`);

        const renderPage = async (): Promise<void> => {
            component.screen.set(SCREEN as never);
            component['applyScreen'](SCREEN as never);
            component.template.set(TEMPLATE as never);
            component['zonePlaylistIds'].set({ main: 'playlist-1' });
            component['playlistNames'].set({ 'playlist-1': 'Lobby Loop' });
            component.isLoading.set(false);
            component.isTemplateLoading.set(false);
            component.isLicensesLoading.set(false);
            component.screenNotFound.set(false);
            fixture.detectChanges();
            for (const block of await fixture.getDeferBlocks()) {
                await block.render(DeferBlockState.Complete);
            }
            fixture.detectChanges();
        };

        it('[NTV-686 AC2] shows the breadcrumb "Screens > [Screen Name]"', () => {
            component.screen.set(SCREEN as never);
            component.isLoading.set(false);

            expect(component.breadcrumbItems()).toEqual([
                { label: 'Screens', url: '/screens' },
                { label: 'Lobby Screen' },
            ]);
        });

        it('[NTV-686 AC3] shows the Delete Screen and Save buttons in the header', async () => {
            await renderPage();

            expect(query('single-screen-delete')?.textContent).toContain('Delete Screen');
            expect(query('single-screen-save')?.textContent).toContain('Save');
        });

        it('[NTV-686 AC4] keeps Save unclickable until a Screen Information field is edited', async () => {
            await renderPage();
            expect(component.canSave()).toBe(false);

            component.updateInfo('screenName', 'Lobby Screen 2');
            expect(component.canSave()).toBe(true);

            component.updateInfo('screenName', 'Lobby Screen');
            expect(component.canSave()).toBe(false);
        });

        it('[NTV-686 AC5] gives the preview the template canvas with each zone carrying its playlist', async () => {
            component['contentsStore'] = {
                contents: () => ({ 'playlist-1': [] }),
                templateContents: () => [],
                load: vi.fn(),
            } as never;
            component['isZonePlaylistsLoading'].set(false);
            await renderPage();

            expect(query('single-screen-preview-template')).not.toBeNull();
            expect(component.canvasZones().map((zone) => zone.playlistId)).toEqual([
                'playlist-1',
                '',
            ]);
        });

        it('[NTV-686 AC6] shows the Screen Information title, subtext and the screen current values', async () => {
            await renderPage();

            const info = query('single-screen-info');
            expect(info?.textContent).toContain('Screen Information');
            expect(info?.textContent).toContain('Edit Screen Data');
            expect(component.info()).toEqual({
                screenName: 'Lobby Screen',
                description: 'Front desk',
                screenTypeId: 'type-ad',
                ownerId: 'dealer-1',
                hostLocationId: 'host-1',
                notes: 'Mounted by the entrance',
            });
            expect(component.ownerName()).toBe('Acme Signs');
            expect(component.hostName()).toBe('HQ Lobby');
            expect(
                (
                    query('single-screen-published-by-field')?.querySelector(
                        'input',
                    ) as HTMLInputElement
                )?.value,
            ).toBe('Jane Doe');
            expect(
                (query('single-screen-template-field')?.querySelector('input') as HTMLInputElement)
                    ?.value,
            ).toBe('Standard Template V2');
            expect((query('single-screen-notes-input') as HTMLTextAreaElement).value).toBe(
                'Mounted by the entrance',
            );
        });

        it('[NTV-686 AC7] disables Published By and Template and leaves the other fields editable', async () => {
            await renderPage();
            const input = (testId: string): HTMLInputElement | null =>
                query(testId)?.querySelector('input') ?? null;

            expect(input('single-screen-published-by-field')?.disabled).toBe(true);
            expect(input('single-screen-template-field')?.disabled).toBe(true);
            expect(input('single-screen-title-field')?.disabled).toBe(false);
            expect(input('single-screen-description-field')?.disabled).toBe(false);
            expect((query('single-screen-notes-input') as HTMLTextAreaElement).disabled).toBe(
                false,
            );
        });

        it('[NTV-686 AC9] shows the template name, its helper text and the Change Template button', async () => {
            await renderPage();

            const heading = query('single-screen-template-heading')?.textContent;
            expect(heading).toContain('Standard Template V2');
            expect(heading?.replace(/\s+/g, ' ')).toContain(
                'Below are the zones of Standard Template V2. Click a Zone to edit its Playlist',
            );
            expect(query('single-screen-change-template')?.textContent).toContain(
                'Change Template',
            );
        });

        it('[NTV-686 AC10] lists each zone with its name and assigned playlist name', async () => {
            await renderPage();

            const rows = fixture.nativeElement.querySelectorAll(
                '[data-testid="single-screen-zone-row"]',
            );
            expect(rows.length).toBe(2);
            expect(rows[0].textContent).toContain('Main');
            expect(rows[0].textContent).toContain('Lobby Loop');
            expect(rows[1].textContent).toContain('Logo');
            expect(rows[1].textContent).toContain('Assign Playlist');
        });

        it('[NTV-686 AC11a] shows the License List title, "Playing in [count] license(s)" and both buttons', async () => {
            component.licenseTotal.set(3);
            await renderPage();

            const head = query('single-screen-licenses-head')?.textContent?.replace(/\s+/g, ' ');
            expect(head).toContain('License List');
            expect(head).toContain('Playing in 3 license(s)');
            expect(query('single-screen-unassign-licenses')?.textContent).toContain(
                'Unassign Licenses',
            );
            expect(query('single-screen-assign-licenses')?.textContent).toContain(
                'Assign Licenses',
            );
        });

        it('[NTV-686 AC11b] shows the columns #, License Key, Alias, Internet Type, Internet Speed and Action', async () => {
            component.licenseRows.set([
                toSingleScreenLicenseRow(SCREEN_LICENSES[0] as ApiLicense, 'Active'),
            ]);
            component.licenseTotal.set(1);
            await renderPage();

            const headers = Array.from(
                (query('single-screen-licenses-table') as HTMLElement).querySelectorAll('th'),
            ).map((th) => th.textContent?.replace(/\s+/g, ' ').trim());
            expect(headers).toEqual([
                '#',
                'License Key',
                'Alias',
                'Internet Type',
                'Internet Speed',
                'Action',
            ]);
        });

        it('[NTV-686 AC11c] paints the status dot beside the license key in the license status colour', async () => {
            component.licenseRows.set([
                toSingleScreenLicenseRow(SCREEN_LICENSES[0] as ApiLicense, 'Active'),
            ]);
            component.licenseTotal.set(1);
            await renderPage();

            const dot = query('single-screen-license-key')?.querySelector(
                '.license-key-cell__dot',
            ) as HTMLElement;
            expect(dot).not.toBeNull();
            expect(dot.style.backgroundColor).not.toBe('');
        });

        it('[NTV-686 AC11d] shows the alias with a pencil icon that does not open Assign Licenses', async () => {
            component.licenseRows.set([
                toSingleScreenLicenseRow(SCREEN_LICENSES[0] as ApiLicense, 'Active'),
            ]);
            component.licenseTotal.set(1);
            await renderPage();

            const alias = query('single-screen-license-alias');
            expect(alias?.textContent).toContain('Lobby');
            expect(alias?.querySelector('svg use')?.getAttribute('href')).toContain('#');
            alias?.querySelector('svg')?.dispatchEvent(new Event('click', { bubbles: true }));
            fixture.detectChanges();
            expect(query('single-screen-assign-modal')).toBeNull();
        });

        it('[NTV-686 AC11e] shows Internet Speed in a badge', async () => {
            component.licenseRows.set([
                {
                    ...toSingleScreenLicenseRow(SCREEN_LICENSES[0] as ApiLicense, 'Active'),
                    internetSpeed: toSpeedCell(36),
                },
            ]);
            component.licenseTotal.set(1);
            await renderPage();

            const badge = query('single-screen-license-speed') as HTMLElement;
            expect(badge.textContent?.trim()).toBe('36.00 Mbps');
            expect(badge.style.color).not.toBe('');
            expect(badge.style.backgroundColor).not.toBe('');
        });

        it('[NTV-686 AC11f] offers sort on License Key, Alias and Internet Type only', () => {
            const sortable = component.licenseColumns
                .filter((column) => column.filter)
                .map((column) => column.header);

            expect(sortable).toEqual(['License Key', 'Alias', 'Internet Type']);
        });

        it('[NTV-686 AC11g] loads 10 licenses first and Show More appends the rest', () => {
            const ids = Array.from({ length: 12 }, (_, i) => `license-${i + 1}`);
            const getAll = vi
                .spyOn(TestBed.inject(LicensesService), 'getAll')
                .mockImplementation((params) => {
                    const wanted: string[] = (
                        params as { filters: { licenseId: { _in: string[] } } }
                    ).filters.licenseId._in;
                    return of(
                        licensePage(
                            wanted.map((id) => ({ licenseId: id, licenseKey: `KEY-${id}` })),
                        ),
                    );
                });
            vi.spyOn(TestBed.inject(LicensesService), 'getTelemetry').mockReturnValue(EMPTY);
            component['licenseIds'].set(ids);

            component['fetchLicensePage'](1);
            expect(component.licenseRows().length).toBe(10);
            expect(component.licenseTotal()).toBe(12);

            component.onLicensesShowMore();
            expect(getAll).toHaveBeenCalledTimes(2);
            expect(component.licenseRows().map((row) => row.id)).toEqual(ids);

            component.onLicensesShowMore();
            expect(getAll).toHaveBeenCalledTimes(2);
        });

        it('[NTV-686 E1] shows Screen Not Found without a request when the id is empty', () => {
            const getScreenById = vi.spyOn(TestBed.inject(ScreensService), 'getScreenById');

            component['loadScreen']('');

            expect(component.screenNotFound()).toBe(true);
            expect(component.isLoading()).toBe(false);
            expect(getScreenById).not.toHaveBeenCalled();
        });

        it('[NTV-686 E2] leaves a license row unchanged when its telemetry fails and updates the others', () => {
            vi.spyOn(TestBed.inject(LicensesService), 'getTelemetry').mockImplementation(
                (id: string) =>
                    id === 'license-a'
                        ? throwError(() => new HttpErrorResponse({ status: 500 }))
                        : of({
                              piStatus: 'Online',
                              playerStatus: { value: 'running', reportedAt: '' },
                              connectionType: { value: 'wired', reportedAt: '' },
                          } as ApiDeviceTelemetry),
            );
            const rows = SCREEN_LICENSES.map((license) =>
                toSingleScreenLicenseRow(license as ApiLicense, 'Inactive'),
            );
            component.licenseRows.set(rows);

            component['loadLicenseTelemetry'](['license-a', 'license-b']);

            const [failed, updated] = component.licenseRows();
            expect(failed).toEqual(rows[0]);
            expect(updated.status).toBe('Active');
            expect(updated.internetType).toBe('Wired');
        });

        it('[NTV-686 E3] never asks for the telemetry of a row with no license id', () => {
            const getTelemetry = vi
                .spyOn(TestBed.inject(LicensesService), 'getTelemetry')
                .mockReturnValue(EMPTY);

            component['loadLicenseTelemetry'](['', 'license-a']);

            expect(getTelemetry).toHaveBeenCalledExactlyOnceWith('license-a');
        });

        it('[NTV-686 E4] keeps Save disabled when an edited screen has no title or no host', async () => {
            await renderPage();

            component.updateInfo('description', 'New text');
            expect(component.canSave()).toBe(true);

            component.updateInfo('screenName', '   ');
            expect(component.canSave()).toBe(false);

            component.updateInfo('screenName', 'Lobby Screen');
            component.info.update((info) => ({ ...info, hostLocationId: '' }));
            expect(component.canSave()).toBe(false);
        });

        it('[NTV-686 E5] shows "Fetching..." while loading and the screen id when the load fails', () => {
            component.isLoading.set(true);
            expect(component.breadcrumbItems()[1]).toEqual({ label: 'Fetching...' });

            component.isLoading.set(false);
            component['screenId'].set('screen-9');
            expect(component.breadcrumbItems()[1]).toEqual({ label: 'screen-9' });
        });

        it('[NTV-686 E15] gives each preview playlist the contents from templateContents', () => {
            const blockItem = { id: 'content-1' };
            const templateContents = vi.fn().mockReturnValue([blockItem]);
            component['contentsStore'] = {
                contents: () => ({ 'playlist-1': [] }),
                templateContents,
                load: vi.fn(),
            } as never;
            component['zonePlaylistIds'].set({ main: 'playlist-1' });
            component['playlistNames'].set({ 'playlist-1': 'Lobby Loop' });

            expect(component.availablePlaylists()).toEqual([
                { id: 'playlist-1', name: 'Lobby Loop', contents: [blockItem] },
            ]);
            expect(templateContents).toHaveBeenCalledWith('playlist-1');
        });

        it('[NTV-686 E16] refetches page 1 on a header sort with the overlay loader, not the skeleton', () => {
            const response = new Subject<ApiGetAllResponse<ApiLicense>>();
            const getAll = vi
                .spyOn(TestBed.inject(LicensesService), 'getAll')
                .mockReturnValue(response);
            vi.spyOn(TestBed.inject(LicensesService), 'getTelemetry').mockReturnValue(EMPTY);
            component['licenseIds'].set(['license-a', 'license-b']);
            component.licenseRows.set([
                toSingleScreenLicenseRow(SCREEN_LICENSES[0] as ApiLicense, 'Active'),
            ]);
            component.isLicensesLoading.set(false);

            component.onLicenseTableStateChange({
                sortField: 'licenseKey',
                sortOrder: 'desc',
            } as never);

            expect(getAll).toHaveBeenCalledExactlyOnceWith(
                expect.objectContaining({ page: 1, sortBy: 'licenseKey', sortOrder: 'desc' }),
            );
            expect(component.isLicensesLoadingMore()).toBe(true);
            expect(component.isLicensesLoading()).toBe(false);

            response.next(licensePage([...SCREEN_LICENSES].reverse()));
            response.complete();

            expect(component.isLicensesLoadingMore()).toBe(false);
            expect(component.isLicensesLoading()).toBe(false);
            expect(component.licenseRows().map((row) => row.id)).toEqual([
                'license-b',
                'license-a',
            ]);
        });

        it('[NTV-686 E17] shows the skeleton, not the overlay, on the first License List load', () => {
            const response = new Subject<ApiGetAllResponse<ApiLicense>>();
            vi.spyOn(TestBed.inject(LicensesService), 'getAll').mockReturnValue(response);
            vi.spyOn(TestBed.inject(LicensesService), 'getTelemetry').mockReturnValue(EMPTY);
            component['licenseIds'].set(['license-a', 'license-b']);
            component.isLicensesLoading.set(false);

            component['fetchLicensePage'](1);

            expect(component.isLicensesLoading()).toBe(true);
            expect(component.isLicensesLoadingMore()).toBe(false);

            response.next(licensePage(SCREEN_LICENSES));
            response.complete();

            expect(component.isLicensesLoading()).toBe(false);
            expect(component.licenseRows().length).toBe(2);
        });
    });

    describe('License List footer', () => {
        it('[UAC 11g] reads "Showing X of Y items" in its own footer at the bottom of the card', () => {
            component.licenseRows.set([
                toSingleScreenLicenseRow(SCREEN_LICENSES[0] as ApiLicense, 'Active'),
            ]);
            component.licenseTotal.set(14);
            component.isLoading.set(false);
            component.screenNotFound.set(false);
            fixture.detectChanges();

            const card = fixture.nativeElement.querySelector(
                '[data-testid="single-screen-licenses"]',
            );
            const footer = card?.querySelector('[data-testid="single-screen-licenses-footer"]');
            expect(footer?.textContent?.replace(/\s+/g, ' ')).toContain('Showing 1 of 14 items');
            expect(card?.lastElementChild).toBe(footer);
        });
    });

    describe('Screen not found', () => {
        const query = (testId: string): HTMLElement | null =>
            fixture.nativeElement.querySelector(`[data-testid="${testId}"]`);

        it('shows the Screen Not Found page for an unknown or deleted screen id', () => {
            vi.spyOn(TestBed.inject(ScreensService), 'getScreenById').mockReturnValue(
                throwError(() => new HttpErrorResponse({ status: 404 })),
            );

            component['loadScreen']('missing-screen');
            fixture.detectChanges();

            expect(component.screenNotFound()).toBe(true);
            expect(query('single-screen-not-found')).not.toBeNull();
            expect(query('single-screen-header')).toBeNull();
        });

        it('shows the Screen Not Found page for a malformed screen id', () => {
            vi.spyOn(TestBed.inject(ScreensService), 'getScreenById').mockReturnValue(
                throwError(() => new HttpErrorResponse({ status: 400 })),
            );

            component['loadScreen']('not-a-uuid');

            expect(component.screenNotFound()).toBe(true);
        });

        it('keeps the page and shows the load-failed toast on a server error', () => {
            vi.spyOn(TestBed.inject(ScreensService), 'getScreenById').mockReturnValue(
                throwError(() => new HttpErrorResponse({ status: 500 })),
            );

            component['loadScreen']('screen-1');

            expect(component.screenNotFound()).toBe(false);
        });

        it('goes back to the Screens list', () => {
            const navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);

            component.onNotFoundGoBack();

            expect(navigate).toHaveBeenCalledWith(['/screens']);
        });
    });

    describe('License List license key', () => {
        it("links each license key to that license's Single License Page in a new tab", async () => {
            component.licenseRows.set([
                toSingleScreenLicenseRow(SCREEN_LICENSES[0] as ApiLicense, 'Active'),
            ]);
            component.licenseTotal.set(1);
            component.isLoading.set(false);
            component.screenNotFound.set(false);
            component.isLicensesLoading.set(false);
            fixture.detectChanges();
            const [deferBlock] = await fixture.getDeferBlocks();
            await deferBlock?.render(DeferBlockState.Complete);
            fixture.detectChanges();

            const link: HTMLAnchorElement | null = fixture.nativeElement.querySelector(
                '[data-testid="single-screen-license-link"]',
            );
            expect(link?.textContent?.trim()).toBe('KEY-A');
            expect(link?.getAttribute('href')).toBe('/licenses/license-a');
            expect(link?.getAttribute('target')).toBe('_blank');
        });
    });

    describe('License List alias edit', () => {
        let update: ReturnType<typeof vi.spyOn>;

        beforeEach(async () => {
            update = vi
                .spyOn(TestBed.inject(LicensesService), 'update')
                .mockReturnValue(of({} as ApiLicense));
            component.licenseRows.set(
                SCREEN_LICENSES.map((license) =>
                    toSingleScreenLicenseRow(license as ApiLicense, 'Active'),
                ),
            );
            component.licenseTotal.set(2);
            component.isLoading.set(false);
            component.screenNotFound.set(false);
            component.isLicensesLoading.set(false);
            fixture.detectChanges();
            const [deferBlock] = await fixture.getDeferBlocks();
            await deferBlock?.render(DeferBlockState.Complete);
            fixture.detectChanges();
        });

        /** Clicks the alias pencil on the given License List row. */
        const clickPencil = (index: number): void => {
            fixture.nativeElement
                .querySelectorAll('[data-testid="single-screen-license-alias-edit"]')
                [index].click();
            fixture.detectChanges();
        };

        it('[NTV-686 E6] opens the Edit Alias modal seeded with the row alias', () => {
            clickPencil(0);

            expect(
                fixture.nativeElement.querySelector('[data-testid="single-screen-alias-modal"]'),
            ).not.toBeNull();
            expect(component.editingAliasValue()).toBe('Lobby');
        });

        it('[NTV-686 E7] seeds an empty alias instead of the "—" placeholder', () => {
            clickPencil(1);

            expect(component.editingAliasValue()).toBe('');
        });

        it('[NTV-686 E8] saves the alias, updates that row only, and shows the success modal', () => {
            clickPencil(0);
            component.onAliasSave('Front Desk');
            fixture.detectChanges();

            expect(update).toHaveBeenCalledWith('license-a', { alias: 'Front Desk' });
            expect(component.licenseRows().map((row) => row.alias)).toEqual(['Front Desk', '—']);
            expect(component.editingAliasRow()).toBeNull();
            expect(component.showAliasSuccessModal()).toBe(true);
        });

        it('[NTV-686 E9] keeps the modal open with an error and the old alias when the save fails', () => {
            update.mockReturnValue(throwError(() => new Error('down')));
            clickPencil(0);
            component.onAliasSave('Front Desk');

            expect(component.aliasSaveError()).toBeTruthy();
            expect(component.isSavingAlias()).toBe(false);
            expect(component.editingAliasRow()?.id).toBe('license-a');
            expect(component.licenseRows()[0].alias).toBe('Lobby');
        });

        it('[NTV-686 E10] does not close the modal while a save is running', () => {
            clickPencil(0);
            component.isSavingAlias.set(true);
            component.closeAliasModal();

            expect(component.editingAliasRow()).not.toBeNull();
        });

        it('[NTV-686 E11] closes the modal and clears the error when no save is running', () => {
            clickPencil(0);
            component.aliasSaveError.set('We could not save this alias. Please try again.');
            component.closeAliasModal();
            fixture.detectChanges();

            expect(component.editingAliasRow()).toBeNull();
            expect(component.aliasSaveError()).toBeNull();
            expect(
                fixture.nativeElement.querySelector('[data-testid="single-screen-alias-modal"]'),
            ).toBeNull();
        });

        it('[NTV-686 E12] does not call the API when no row is open or a save is already running', () => {
            component.onAliasSave('Front Desk');
            expect(update).not.toHaveBeenCalled();

            clickPencil(0);
            component.isSavingAlias.set(true);
            component.onAliasSave('Front Desk');
            expect(update).not.toHaveBeenCalled();
        });

        it('[NTV-686 E13] clears the saved license cache after a successful save', () => {
            const clearCache = vi.spyOn(TestBed.inject(LicensesService), 'clearCache');
            clickPencil(0);
            component.onAliasSave('Front Desk');

            expect(clearCache).toHaveBeenCalledWith('license-a');
        });

        it('[NTV-686 E14] shows the License Alias Updated modal and hides it on Close', () => {
            clickPencil(0);
            component.onAliasSave('Front Desk');
            fixture.detectChanges();

            const modal = fixture.debugElement.query(
                By.css('[data-testid="single-screen-alias-success-modal"]'),
            );
            expect(modal).not.toBeNull();
            expect(modal.componentInstance.title()).toBe('License Alias Updated');

            component.closeAliasSuccessModal();
            fixture.detectChanges();

            expect(component.showAliasSuccessModal()).toBe(false);
            expect(
                fixture.nativeElement.querySelector(
                    '[data-testid="single-screen-alias-success-modal"]',
                ),
            ).toBeNull();
        });
    });

    describe('Screen Type dropdown', () => {
        const screenTypes = [
            'ad',
            'menu',
            'closed',
            'Projection',
            'LCD Display',
            'LED Display',
        ].map((name) => ({ screenTypeId: `type-${name}`, name }) as ApiScreenType);

        beforeEach(() => {
            vi.spyOn(TestBed.inject(ScreensService), 'getScreenTypes').mockReturnValue(
                of(screenTypes),
            );
            component['fetchScreenTypes']();
        });

        it('[UAC 6] shows only Ad, Menu and Closed', () => {
            expect(component.screenTypeOptions().map((option) => option.label)).toEqual([
                'Ad',
                'Menu',
                'Closed',
            ]);
        });

        it("[UAC 6] still shows a screen's own type when it is one of the hidden ones", () => {
            component.info.update((info) => ({ ...info, screenTypeId: 'type-Projection' }));

            expect(component.screenTypeOptions().map((option) => option.label)).toEqual([
                'Ad',
                'Menu',
                'Closed',
                'Projection',
            ]);
        });
    });

    describe('License List', () => {
        let hostLicenses: ReturnType<typeof vi.spyOn>;

        beforeEach(() => {
            hostLicenses = vi
                .spyOn(TestBed.inject(HostsService), 'getHostLicenses')
                .mockReturnValue(of(licensePage(SCREEN_LICENSES)));
        });

        it('[NTV-680 AC5d] shows 0 licenses when none were assigned, even if the host has some', () => {
            vi.spyOn(TestBed.inject(ScreensService), 'getScreenLicenseIds').mockReturnValue(of([]));

            component['loadLicenses']('screen-1');

            expect(component['licenseIds']()).toEqual([]);
            expect(component.licenseTotal()).toBe(0);
            expect(hostLicenses).not.toHaveBeenCalled();
        });

        it('[NTV-680 AC5d] lists only the licenses assigned to the screen, not every host license', () => {
            vi.spyOn(TestBed.inject(ScreensService), 'getScreenLicenseIds').mockReturnValue(
                of(['license-a']),
            );
            vi.spyOn(TestBed.inject(LicensesService), 'getAll').mockReturnValue(
                of(licensePage([SCREEN_LICENSES[0]])),
            );

            component['loadLicenses']('screen-1');

            expect(component['licenseIds']()).toEqual(['license-a']);
            expect(component.licenseTotal()).toBe(1);
        });

        it('[UAC 11c, 11e] shows each license status, internet type and speed from its live telemetry', () => {
            vi.spyOn(TestBed.inject(ScreensService), 'getScreenLicenseIds').mockReturnValue(
                of(['license-a', 'license-b']),
            );
            vi.spyOn(TestBed.inject(LicensesService), 'getAll').mockReturnValue(
                of(
                    licensePage(
                        SCREEN_LICENSES.map((license) => ({
                            ...license,
                            hostLocationId: 'host-1',
                        })),
                    ),
                ),
            );
            const getTelemetry = vi
                .spyOn(TestBed.inject(LicensesService), 'getTelemetry')
                .mockImplementation((id: string) =>
                    id === 'license-a'
                        ? of({
                              piStatus: 'Online',
                              playerStatus: { value: 'running', reportedAt: '' },
                              connectionType: { value: 'wired', reportedAt: '' },
                              speedtest: {
                                  downloadMbps: 39.65,
                                  uploadMbps: 10,
                                  pingMs: 5,
                                  reportedAt: '',
                              },
                          } as ApiDeviceTelemetry)
                        : throwError(() => new HttpErrorResponse({ status: 404 })),
                );

            component['loadLicenses']('screen-1');

            const [paired, unpaired] = component.licenseRows();
            expect(getTelemetry).toHaveBeenCalledTimes(2);
            expect(paired.status).toBe('Active');
            expect(paired.internetType).toBe('Wired');
            expect(paired.internetSpeed.label).toBe('39.65 Mbps');
            expect(unpaired.status).toBe('Inactive');
            expect(unpaired.internetType).toBe('—');
            expect(unpaired.internetSpeed.label).toBe('—');
        });

        it('[NTV-680 E36] shows 0 licenses and stops loading when the linked licenses fail to load', () => {
            vi.spyOn(TestBed.inject(ScreensService), 'getScreenLicenseIds').mockReturnValue(
                throwError(() => new Error('down')),
            );

            component['loadLicenses']('screen-1');

            expect(component['licenseIds']()).toEqual([]);
            expect(component.licenseTotal()).toBe(0);
            expect(component.isLicensesLoading()).toBe(false);
        });

        it('[NTV-680 E37] reloads the screen licenses by screen id after a successful assign or unassign', () => {
            const linked = vi
                .spyOn(TestBed.inject(ScreensService), 'getScreenLicenseIds')
                .mockReturnValue(of([]));
            component.screen.set({
                screenId: 'screen-1',
                hostLocationId: 'host-1',
            } as unknown as ReturnType<typeof component.screen>);

            component['assignResult'].set('success');
            component['onAssignResultClose']();
            component['unassignResult'].set('success');
            component['onUnassignResultClose']();

            expect(linked).toHaveBeenCalledTimes(2);
            expect(linked).toHaveBeenNthCalledWith(1, 'screen-1');
            expect(linked).toHaveBeenNthCalledWith(2, 'screen-1');
            expect(hostLicenses).not.toHaveBeenCalled();
        });
    });

    describe('zone selection', () => {
        beforeEach(() => {
            component.template.set({
                id: 'template-1',
                name: 'Template',
                canvasWidth: 1920,
                canvasHeight: 1080,
                zones: [
                    {
                        id: 'bg',
                        name: 'Background',
                        xPos: 0,
                        yPos: 0,
                        width: 1920,
                        height: 1080,
                        zIndex: 0,
                    },
                    {
                        id: 'main',
                        name: 'Main',
                        xPos: 100,
                        yPos: 100,
                        width: 800,
                        height: 600,
                        zIndex: 1,
                    },
                ],
            } as never);
        });

        it('opens the zone clicked in the preview and closes it when unselected', () => {
            component.onPreviewZoneSelected('main');
            expect(component.expandedZone()).toBe('main');
            expect(component.selectedZone()).toBe('main');

            component.onPreviewZoneSelected(null);
            expect(component.expandedZone()).toBeNull();
            expect(component.selectedZone()).toBeNull();
        });

        it('highlights in the preview the zone opened in the list', () => {
            component.toggleZone('main');
            expect(component.selectedZone()).toBe('main');

            component.toggleZone('main');
            expect(component.selectedZone()).toBeNull();
        });

        it('selects the background zone with Select Background', () => {
            expect(component.backgroundZoneId()).toBe('bg');

            component.onSelectBackground();

            expect(component.expandedZone()).toBe('bg');
            expect(component.selectedZone()).toBe('bg');
        });

        it('has no background when no zone covers the canvas', () => {
            component.template.set({
                id: 'template-1',
                name: 'Template',
                canvasWidth: 1920,
                canvasHeight: 1080,
                zones: [{ id: 'main', name: 'Main', xPos: 0, yPos: 0, width: 800, height: 600 }],
            } as never);

            component.onSelectBackground();

            expect(component.backgroundZoneId()).toBeNull();
            expect(component.expandedZone()).toBeNull();
        });
    });

    describe('zone playlist editor', () => {
        beforeEach(() => {
            component.template.set({
                id: 'template-1',
                name: 'Template',
                zones: [{ id: 'zone-1', name: 'Main', xPos: 0, yPos: 0, width: 10, height: 10 }],
            } as never);
            component['zonePlaylistIds'].set({ 'zone-1': 'playlist-1' });
            component['playlistNames'].set({ 'playlist-1': 'Playlist One' });
            vi.spyOn(TestBed.inject(ScreensService), 'getScreenZonePlaylists').mockReturnValue(
                of([]),
            );
        });

        it('clears the zones on a dealer change and removes them on Save', () => {
            const screensService = TestBed.inject(ScreensService);
            const remove = vi
                .spyOn(screensService, 'deleteScreenZonePlaylist')
                .mockReturnValue(of({}));
            vi.spyOn(screensService, 'updateScreen').mockReturnValue(
                of({ screenId: 'screen-1', ownerId: 'dealer-2' }) as never,
            );
            const saved = {
                screenName: 'Screen',
                description: '',
                screenTypeId: 'type-1',
                ownerId: 'dealer-1',
                hostLocationId: 'host-1',
                notes: '',
            };
            component.screen.set({
                screenId: 'screen-1',
                templateId: 'template-1',
                ownerId: 'dealer-1',
                hostLocationId: 'host-1',
            } as never);
            component.info.set(saved);
            component['savedInfo'].set(saved);

            component.onDealerSelected({ value: 'dealer-2', option: null } as never);
            expect(component.zoneDraftPlaylists()['zone-1']).toBeNull();

            component.onHostSelected({ value: 'host-2', option: null } as never);
            component.onSave();

            expect(remove).toHaveBeenCalledExactlyOnceWith('screen-1', 'template-1', 'zone-1');
            expect(component.zoneRows()[0].playlistId).toBe('');
            expect(component.showSaveSuccessModal()).toBe(true);
        });

        it('shows the saved playlists again when the saved dealer is picked back', () => {
            component.screen.set({ screenId: 'screen-1', ownerId: 'dealer-1' } as never);
            component.info.update((info) => ({ ...info, ownerId: 'dealer-1' }));

            component.onDealerSelected({ value: 'dealer-2', option: null } as never);
            component.onDealerSelected({ value: 'dealer-1', option: null } as never);

            expect(component.zoneDraftPlaylists()['zone-1']?.playlistId).toBe('playlist-1');
        });

        it('previews a picked playlist without enabling Save or saving it', () => {
            const screensService = TestBed.inject(ScreensService);
            const create = vi
                .spyOn(screensService, 'createScreenZonePlaylist')
                .mockReturnValue(EMPTY);
            const update = vi
                .spyOn(screensService, 'updateScreenZonePlaylist')
                .mockReturnValue(EMPTY);
            const remove = vi
                .spyOn(screensService, 'deleteScreenZonePlaylist')
                .mockReturnValue(EMPTY);
            component.screen.set({ screenId: 'screen-1', templateId: 'template-1' } as never);

            component.onZonePlaylistSelect('zone-1', {
                playlistId: 'playlist-2',
                playlistName: 'Playlist Two',
            });
            component.onZonePlaylistRemove('zone-1');
            component.onSave();

            expect(component.zoneRows()[0].playlistId).toBe('playlist-1');
            expect(component.canSave()).toBe(false);
            expect(create).not.toHaveBeenCalled();
            expect(update).not.toHaveBeenCalled();
            expect(remove).not.toHaveBeenCalled();
        });
    });

    describe('change template', () => {
        it('[NTV-689 AC1] opens the Change Template modal from the Template card button', () => {
            const isModalOpen = (): boolean =>
                !!fixture.debugElement.query(
                    By.css('[data-testid="single-screen-change-template-modal"]'),
                );
            expect(isModalOpen()).toBe(false);

            component.onChangeTemplate();
            fixture.detectChanges();

            expect(isModalOpen()).toBe(true);
        });
    });

    describe('unassign licenses', () => {
        let screensService: ScreensService;
        let licensesService: LicensesService;

        /** The rendered modal component with this test id, or null when it is closed */
        const modalWith = <T>(testId: string): T | null =>
            fixture.debugElement.query(By.css(`[data-testid="${testId}"]`))?.componentInstance ??
            null;

        /** The rendered Unassign picker */
        const picker = (): LicensePickerModalComponent | null =>
            modalWith<LicensePickerModalComponent>('single-screen-unassign-modal');

        /** The rendered confirmation modal */
        const confirmModal = (): ConfirmationModalComponent | null =>
            modalWith<ConfirmationModalComponent>('single-screen-unassign-confirm-modal');

        /** The rendered result modal */
        const resultModal = (): ConfirmationModalComponent | null =>
            modalWith<ConfirmationModalComponent>('single-screen-unassign-result-modal');

        /** The rendered element with this test id */
        const elementWith = (testId: string): HTMLElement | null =>
            document.querySelector(`[data-testid="${testId}"]`);

        /** Opens the picker the way the Unassign Licenses button does */
        const openPicker = async (): Promise<void> => {
            component['onLicenseAction']('unassign');
            fixture.detectChanges();
            await fixture.whenStable();
        };

        beforeEach(() => {
            screensService = TestBed.inject(ScreensService);
            licensesService = TestBed.inject(LicensesService);
            component.screen.set({ screenId: 'screen-1', hostLocationId: null } as never);
            component['licenseIds'].set(['license-a', 'license-b']);
            vi.spyOn(licensesService, 'getAll').mockReturnValue(of(licensePage(SCREEN_LICENSES)));
            vi.spyOn(licensesService, 'update').mockReturnValue(of({} as ApiLicense));
        });

        afterEach(() => vi.useRealTimers());

        it('[NTV-693 AC1] opens the Unassign Licenses modal from the License List button', async () => {
            expect(picker()).toBeNull();

            await openPicker();

            expect(picker()).not.toBeNull();
        });

        it('[NTV-693 AC2] shows the title, subtitle, X and every license of the screen in order', async () => {
            await openPicker();

            const instance = picker()!;
            expect(instance.title()).toBe('Unassign Licenses');
            expect(instance.subtitle()).toBe('Check the licenses you want to unassign');
            expect(elementWith('modal-close')).not.toBeNull();
            expect(licensesService.getAll).toHaveBeenCalledWith(
                expect.objectContaining({
                    filters: { licenseId: { _in: ['license-a', 'license-b'] } },
                }),
            );
            expect(instance.licenses()).toEqual([
                { id: 'license-a', label: 'Lobby' },
                { id: 'license-b', label: 'KEY-B' },
            ]);
        });

        it('[NTV-693 AC3] lets several licenses be checked and submits all of them', async () => {
            await openPicker();
            const instance = picker()!;
            const submitted = vi.spyOn(instance.submitted, 'emit');

            instance['toggle']({ id: 'license-a', label: 'Lobby' });
            instance['toggle']({ id: 'license-b', label: 'KEY-B' });
            instance['onSubmit']();

            expect(submitted).toHaveBeenCalledExactlyOnceWith(['license-a', 'license-b']);
        });

        it('[NTV-693 AC4] shows Cancel and Unassign Licenses buttons under the list', async () => {
            await openPicker();

            expect(elementWith('license-picker-cancel')?.textContent?.trim()).toBe('Cancel');
            expect(elementWith('license-picker-submit')?.textContent?.trim()).toBe(
                'Unassign Licenses',
            );
        });

        it('[NTV-693 AC5] keeps Unassign Licenses disabled until a license is checked, and again once all are unchecked', async () => {
            await openPicker();
            const instance = picker()!;
            const license = { id: 'license-a', label: 'Lobby' };

            expect(instance['isSubmitDisabled']()).toBe(true);
            instance['toggle'](license);
            expect(instance['isSubmitDisabled']()).toBe(false);
            instance['toggle'](license);
            expect(instance['isSubmitDisabled']()).toBe(true);
        });

        it('[NTV-693 AC6] closes on X or Cancel without unassigning', async () => {
            const unassign = vi.spyOn(screensService, 'unassignLicenses');
            await openPicker();

            picker()!['onClose']();
            fixture.detectChanges();

            expect(picker()).toBeNull();
            expect(confirmModal()).toBeNull();
            expect(unassign).not.toHaveBeenCalled();
        });

        it('[NTV-693 AC7] closes the picker and opens the confirmation on Unassign Licenses', async () => {
            await openPicker();

            picker()!['toggle']({ id: 'license-a', label: 'Lobby' });
            picker()!['onSubmit']();
            fixture.detectChanges();

            expect(picker()).toBeNull();
            expect(confirmModal()).not.toBeNull();
        });

        it('[NTV-693 AC8] shows a warning confirmation with the copy and Cancel / Proceed', () => {
            component['onUnassignSubmitted'](['license-a']);
            fixture.detectChanges();

            const confirm = confirmModal()!;
            expect(confirm.type()).toBe('warning');
            expect(confirm.title()).toBe('Unassign License');
            expect(confirm.message()).toBe(
                'This will remove all screen data associated with this license. Are you sure you want to continue?',
            );
            expect(confirm.confirmText()).toBe('Proceed');
            expect(confirm.cancelText()).toBe('Cancel');
            expect(confirm.showCancelButton()).toBe(true);
        });

        it('[NTV-693 AC9] closes the confirmation on Cancel without unassigning', () => {
            const unassign = vi.spyOn(screensService, 'unassignLicenses');
            component['onUnassignSubmitted'](['license-a']);
            fixture.detectChanges();

            confirmModal()!.cancel.emit();
            fixture.detectChanges();

            expect(confirmModal()).toBeNull();
            expect(unassign).not.toHaveBeenCalled();
        });

        it('[NTV-693 AC10] unassigns the checked licenses on Proceed and opens the success modal', () => {
            vi.useFakeTimers();
            const unassign = vi
                .spyOn(screensService, 'unassignLicenses')
                .mockReturnValue(of('Licenses unassigned'));
            component['onUnassignSubmitted'](['license-a', 'license-b']);
            fixture.detectChanges();

            confirmModal()!.confirm.emit();
            vi.advanceTimersByTime(1500);
            fixture.detectChanges();

            expect(unassign).toHaveBeenCalledExactlyOnceWith('screen-1', {
                licenseIds: ['license-a', 'license-b'],
            });
            expect(confirmModal()).toBeNull();
            expect(resultModal()?.type()).toBe('success');
        });

        it('[NTV-693 AC11] shows the success icon, title, text and Ok', () => {
            component['unassignResult'].set('success');
            fixture.detectChanges();

            const result = resultModal()!;
            expect(result.type()).toBe('success');
            expect(result.title()).toBe('License/s Unassigned');
            expect(result.message()).toBe(
                'The selected license/s have been successfully unassigned.',
            );
            expect(result.confirmText()).toBe('Ok');
        });

        it('[NTV-693 AC12] closes on Ok and reloads the License List and its count', () => {
            const linked = vi
                .spyOn(screensService, 'getScreenLicenseIds')
                .mockReturnValue(of(['license-b']));
            vi.mocked(licensesService.getAll).mockReturnValue(
                of(licensePage([SCREEN_LICENSES[1]])),
            );
            component['unassignResult'].set('success');
            fixture.detectChanges();

            resultModal()!.confirm.emit();
            fixture.detectChanges();

            expect(linked).toHaveBeenCalledWith('screen-1');
            expect(component['licenseIds']()).toEqual(['license-b']);
            expect(component.licenseTotal()).toBe(1);
            expect(resultModal()).toBeNull();
        });

        it('[NTV-693 E2] shows the API reason in the error modal when Proceed fails', () => {
            vi.useFakeTimers();
            vi.spyOn(screensService, 'unassignLicenses').mockReturnValue(
                throwError(
                    () =>
                        new HttpErrorResponse({
                            status: 404,
                            error: { errors: ['Licenses license-x not found'] },
                        }),
                ),
            );
            component['onUnassignSubmitted'](['license-x']);

            component['onConfirmUnassign']();
            vi.advanceTimersByTime(1500);
            fixture.detectChanges();

            const result = resultModal()!;
            expect(result.type()).toBe('error');
            expect(result.title()).toBe('License Unassignment Failed');
            expect(result.message()).toBe('Licenses license-x not found');
        });

        it('[NTV-693 E3] falls back to the default error text when the API gives no reason', () => {
            vi.useFakeTimers();
            vi.spyOn(screensService, 'unassignLicenses').mockReturnValue(
                throwError(() => new HttpErrorResponse({ status: 500 })),
            );
            component['onUnassignSubmitted'](['license-a']);

            component['onConfirmUnassign']();
            vi.advanceTimersByTime(1500);

            expect(component['unassignErrorMessage']()).toBe(
                'The licenses could not be unassigned. Try again.',
            );
        });

        it('[NTV-693 E4] does not reload the License List when Ok closes the error modal', () => {
            const linked = vi.spyOn(screensService, 'getScreenLicenseIds');
            component['unassignResult'].set('error');

            component['onUnassignResultClose']();

            expect(linked).not.toHaveBeenCalled();
            expect(component['unassignResult']()).toBeNull();
        });

        it('[NTV-693 E5] skips the fetch and shows the empty text when the screen has no licenses', async () => {
            component['licenseIds'].set([]);

            await openPicker();

            expect(licensesService.getAll).not.toHaveBeenCalled();
            expect(picker()!.licenses()).toEqual([]);
            expect(elementWith('license-picker-empty')?.textContent?.trim()).toBe(
                'No licenses to unassign.',
            );
        });

        it('[NTV-693 E6] lists nothing and stops loading when the licenses fail to load', async () => {
            vi.mocked(licensesService.getAll).mockReturnValue(throwError(() => new Error('down')));

            await openPicker();

            expect(component['unassignableLicenses']()).toEqual([]);
            expect(component['isUnassignableLoading']()).toBe(false);
        });

        it('[NTV-693 E7] ignores a second Proceed while the first request is running', () => {
            const unassign = vi.spyOn(screensService, 'unassignLicenses').mockReturnValue(EMPTY);
            component['isUnassigning'].set(true);
            component['onUnassignSubmitted'](['license-a']);

            component['onConfirmUnassign']();

            expect(unassign).not.toHaveBeenCalled();
        });

        it('[NTV-693 E8] leaves out of the Assign picker licenses on another screen or already listed', () => {
            component.screen.set({
                screenId: 'screen-1',
                hostLocationId: 'host-1',
                ownerId: 'dealer-1',
            } as never);
            vi.spyOn(TestBed.inject(HostsService), 'getHostLicenses').mockReturnValue(
                of(
                    licensePage([
                        { licenseId: 'license-a', alias: 'Lobby' },
                        { licenseId: 'license-c', alias: 'Bar', screen: { screenId: 'other' } },
                        { licenseId: 'license-d', alias: 'Patio', screen: null },
                    ]),
                ),
            );
            vi.mocked(licensesService.getAll).mockReturnValue(
                of(licensePage([{ licenseId: 'license-e', alias: 'Spare' }])),
            );

            component['onLicenseAction']('assign');

            expect(component['assignableLicenses']()).toEqual([
                { id: 'license-d', label: 'Patio' },
                { id: 'license-e', label: 'Spare' },
            ]);
        });

        it('[NTV-693 E11] clears the host of each license after unassigning it from the screen', () => {
            vi.useFakeTimers();
            const unassign = vi
                .spyOn(screensService, 'unassignLicenses')
                .mockReturnValue(of('Licenses unassigned'));
            component['onUnassignSubmitted'](['license-a', 'license-b']);

            component['onConfirmUnassign']();
            vi.advanceTimersByTime(1500);

            const update = vi.mocked(licensesService.update);
            expect(update).toHaveBeenCalledTimes(2);
            expect(update).toHaveBeenCalledWith('license-a', { hostLocationId: null });
            expect(update).toHaveBeenCalledWith('license-b', { hostLocationId: null });
            expect(unassign.mock.invocationCallOrder[0]).toBeLessThan(
                update.mock.invocationCallOrder[0],
            );
            expect(component['unassignResult']()).toBe('success');
        });

        it('[NTV-693 E12] keeps the host and shows the error modal when the screen unassign fails', () => {
            vi.useFakeTimers();
            vi.spyOn(screensService, 'unassignLicenses').mockReturnValue(
                throwError(() => new HttpErrorResponse({ status: 500 })),
            );
            component['onUnassignSubmitted'](['license-a']);

            component['onConfirmUnassign']();
            vi.advanceTimersByTime(1500);

            expect(licensesService.update).not.toHaveBeenCalled();
            expect(component['unassignResult']()).toBe('error');
        });

        it('[NTV-693 E13] shows the error modal when clearing the host fails', () => {
            vi.useFakeTimers();
            vi.spyOn(screensService, 'unassignLicenses').mockReturnValue(of('Licenses unassigned'));
            vi.mocked(licensesService.update).mockReturnValue(
                throwError(() => new HttpErrorResponse({ status: 500 })),
            );
            component['onUnassignSubmitted'](['license-a']);

            component['onConfirmUnassign']();
            vi.advanceTimersByTime(1500);

            expect(component['unassignResult']()).toBe('error');
            expect(component['unassignErrorMessage']()).toBe(
                'The licenses could not be unassigned. Try again.',
            );
        });
    });

    describe('assign licenses', () => {
        let screensService: ScreensService;
        let licensesService: LicensesService;
        let hostsService: HostsService;

        /** The rendered modal component with this test id, or null when it is closed */
        const modalWith = <T>(testId: string): T | null =>
            fixture.debugElement.query(By.css(`[data-testid="${testId}"]`))?.componentInstance ??
            null;

        /** The rendered Assign picker */
        const picker = (): LicensePickerModalComponent | null =>
            modalWith<LicensePickerModalComponent>('single-screen-assign-modal');

        /** The Blacklisting loading modal */
        const loadingModal = (): SavingModalComponent | null =>
            modalWith<SavingModalComponent>('single-screen-assign-loading');

        /** The rendered result modal */
        const resultModal = (): ConfirmationModalComponent | null =>
            modalWith<ConfirmationModalComponent>('single-screen-assign-result-modal');

        /** The rendered element with this test id */
        const elementWith = (testId: string): HTMLElement | null =>
            document.querySelector(`[data-testid="${testId}"]`);

        /** Opens the picker the way the Assign Licenses button does */
        const openPicker = async (): Promise<void> => {
            component['onLicenseAction']('assign');
            fixture.detectChanges();
            await fixture.whenStable();
        };

        beforeEach(() => {
            screensService = TestBed.inject(ScreensService);
            licensesService = TestBed.inject(LicensesService);
            hostsService = TestBed.inject(HostsService);
            component.screen.set({
                screenId: 'screen-1',
                hostLocationId: 'host-1',
                ownerId: 'dealer-1',
            } as never);
            vi.spyOn(hostsService, 'getHostLicenses').mockReturnValue(of(licensePage([])));
            vi.spyOn(licensesService, 'getAll').mockReturnValue(of(licensePage(SCREEN_LICENSES)));
        });

        afterEach(() => vi.useRealTimers());

        it('[NTV-692 AC1] opens the Assign Licenses modal from the License List button', async () => {
            expect(picker()).toBeNull();

            await openPicker();

            expect(picker()).not.toBeNull();
        });

        it("[NTV-692 AC2] shows the title, subtitle, X and the dealer's licenses", async () => {
            await openPicker();

            const instance = picker()!;
            expect(instance.title()).toBe('Assign Licenses');
            expect(instance.subtitle()).toBe('Check the license/s you want to assign');
            expect(elementWith('modal-close')).not.toBeNull();
            expect(licensesService.getAll).toHaveBeenCalledWith(
                expect.objectContaining({
                    licenseStatus: ['unassigned'],
                    filters: { ownerId: { _eq: 'dealer-1' } },
                }),
            );
            expect(instance.licenses()).toEqual([
                { id: 'license-a', label: 'Lobby' },
                { id: 'license-b', label: 'KEY-B' },
            ]);
        });

        it('[NTV-692 AC3] lets several licenses be checked and submits all of them', async () => {
            await openPicker();
            const instance = picker()!;
            const submitted = vi.spyOn(instance.submitted, 'emit');

            instance['toggle']({ id: 'license-a', label: 'Lobby' });
            instance['toggle']({ id: 'license-b', label: 'KEY-B' });
            instance['onSubmit']();

            expect(submitted).toHaveBeenCalledExactlyOnceWith(['license-a', 'license-b']);
        });

        it('[NTV-692 AC4] shows Cancel and Assign Licenses buttons under the list', async () => {
            await openPicker();

            expect(elementWith('license-picker-cancel')?.textContent?.trim()).toBe('Cancel');
            expect(elementWith('license-picker-submit')?.textContent?.trim()).toBe(
                'Assign Licenses',
            );
        });

        it('[NTV-692 AC5] keeps Assign Licenses disabled until a license is checked, and again once all are unchecked', async () => {
            await openPicker();
            const instance = picker()!;
            const license = { id: 'license-a', label: 'Lobby' };

            expect(instance['isSubmitDisabled']()).toBe(true);
            instance['toggle'](license);
            expect(instance['isSubmitDisabled']()).toBe(false);
            instance['toggle'](license);
            expect(instance['isSubmitDisabled']()).toBe(true);
        });

        it('[NTV-692 AC6] closes on X or Cancel without assigning', async () => {
            const assign = vi.spyOn(screensService, 'assignLicenses');
            const update = vi.spyOn(licensesService, 'update');
            await openPicker();

            picker()!['onClose']();
            fixture.detectChanges();

            expect(picker()).toBeNull();
            expect(update).not.toHaveBeenCalled();
            expect(assign).not.toHaveBeenCalled();
        });

        it('[NTV-692 AC7] assigns the checked licenses, closes the picker and opens the loading modal', async () => {
            await openPicker();
            vi.useFakeTimers();
            vi.spyOn(licensesService, 'update').mockReturnValue(of({} as ApiLicense));
            const assign = vi
                .spyOn(screensService, 'assignLicenses')
                .mockReturnValue(of('Licenses assigned'));

            picker()!['toggle']({ id: 'license-a', label: 'Lobby' });
            picker()!['onSubmit']();
            fixture.detectChanges();

            expect(picker()).toBeNull();
            expect(assign).toHaveBeenCalledExactlyOnceWith('screen-1', {
                licenseIds: ['license-a'],
            });
            expect(loadingModal()?.isVisible()).toBe(true);
            expect(resultModal()).toBeNull();
        });

        it('[NTV-692 AC8] shows a spinner, the Blacklisting title and text, no buttons, and cannot be dismissed', () => {
            component['isAssigning'].set(true);
            fixture.detectChanges();

            const loading = loadingModal()!;
            const overlay = elementWith('saving-overlay')!;
            expect(loading.isVisible()).toBe(true);
            expect(loading.title()).toBe('Blacklisting');
            expect(loading.message()).toBe('Applying Blacklist Properties, Please wait..');
            expect(elementWith('saving-modal-animation')).not.toBeNull();
            expect(overlay.querySelectorAll('button')).toHaveLength(0);

            overlay.click();
            fixture.detectChanges();

            expect(elementWith('saving-overlay')).not.toBeNull();
            expect(component['isAssigning']()).toBe(true);
        });

        it('[NTV-692 AC9] replaces the loading modal with the success modal once assigned', () => {
            vi.useFakeTimers();
            vi.spyOn(licensesService, 'update').mockReturnValue(of({} as ApiLicense));
            vi.spyOn(screensService, 'assignLicenses').mockReturnValue(of('Licenses assigned'));

            component['onAssignLicenses'](['license-a']);
            vi.advanceTimersByTime(1500);
            fixture.detectChanges();

            const result = resultModal()!;
            expect(loadingModal()?.isVisible()).toBe(false);
            expect(result.type()).toBe('success');
            expect(result.title()).toBe('License Assignment Successful');
            expect(result.message()).toBe(
                'The selected license/s have been successfully assigned to this screen',
            );
            expect(result.confirmText()).toBe('Ok');
        });

        it('[NTV-692 AC10] closes on Ok and reloads the License List with the new licenses', () => {
            const linked = vi
                .spyOn(screensService, 'getScreenLicenseIds')
                .mockReturnValue(of(['license-a', 'license-b']));
            component['assignResult'].set('success');
            fixture.detectChanges();

            resultModal()!.confirm.emit();
            fixture.detectChanges();

            expect(linked).toHaveBeenCalledWith('screen-1');
            expect(component['licenseIds']()).toEqual(['license-a', 'license-b']);
            expect(component.licenseTotal()).toBe(2);
            expect(resultModal()).toBeNull();
        });

        it('[NTV-692 E1] moves each checked license to the screen host before assigning it to the screen', () => {
            vi.useFakeTimers();
            const update = vi
                .spyOn(licensesService, 'update')
                .mockReturnValue(of({} as ApiLicense));
            const assign = vi
                .spyOn(screensService, 'assignLicenses')
                .mockReturnValue(of('Licenses assigned'));

            component['onAssignLicenses'](['license-a', 'license-b']);
            vi.advanceTimersByTime(1500);

            expect(update).toHaveBeenCalledTimes(2);
            expect(update).toHaveBeenCalledWith('license-a', { hostLocationId: 'host-1' });
            expect(update).toHaveBeenCalledWith('license-b', { hostLocationId: 'host-1' });
            expect(update.mock.invocationCallOrder[1]).toBeLessThan(
                assign.mock.invocationCallOrder[0],
            );
            expect(assign).toHaveBeenCalledExactlyOnceWith('screen-1', {
                licenseIds: ['license-a', 'license-b'],
            });
            expect(component['assignResult']()).toBe('success');
        });

        it('[NTV-692 E2] skips the screen assign and shows the error modal when the host update fails', () => {
            vi.useFakeTimers();
            vi.spyOn(licensesService, 'update').mockReturnValue(
                throwError(() => new HttpErrorResponse({ status: 500 })),
            );
            const assign = vi.spyOn(screensService, 'assignLicenses');

            component['onAssignLicenses'](['license-a']);
            vi.advanceTimersByTime(1500);

            expect(assign).not.toHaveBeenCalled();
            expect(component['assignResult']()).toBe('error');
        });

        it('[NTV-692 E3] shows the conflict text when a license already plays another screen', () => {
            vi.useFakeTimers();
            vi.spyOn(licensesService, 'update').mockReturnValue(of({} as ApiLicense));
            vi.spyOn(screensService, 'assignLicenses').mockReturnValue(
                throwError(() => new HttpErrorResponse({ status: 409 })),
            );

            component['onAssignLicenses'](['license-a']);
            vi.advanceTimersByTime(1500);
            fixture.detectChanges();

            const result = resultModal()!;
            expect(result.type()).toBe('error');
            expect(result.title()).toBe('License Assignment Failed');
            expect(result.message()).toBe(
                'One or more selected licenses already play another screen.',
            );
        });

        it('[NTV-692 E4] does not reload the License List when Ok closes the error modal', () => {
            const linked = vi.spyOn(screensService, 'getScreenLicenseIds');
            component['assignResult'].set('error');

            component['onAssignResultClose']();

            expect(linked).not.toHaveBeenCalled();
            expect(component['assignResult']()).toBeNull();
        });

        it('[NTV-692 E5] ignores a submit with no licenses or while an assignment is running', () => {
            const update = vi.spyOn(licensesService, 'update');
            const assign = vi.spyOn(screensService, 'assignLicenses');

            component['onAssignLicenses']([]);
            component['isAssigning'].set(true);
            component['onAssignLicenses'](['license-a']);

            expect(update).not.toHaveBeenCalled();
            expect(assign).not.toHaveBeenCalled();
        });
    });
});

describe('SingleScreenComponent header for roles', () => {
    const headerLabels = async (role: string): Promise<string[]> => {
        await TestBed.configureTestingModule({
            imports: [SingleScreenComponent],
            providers: [
                provideRouter([]),
                provideHttpClient(),
                provideHttpClientTesting(),
                { provide: AuthService, useValue: { effectiveRoleName: () => role } },
            ],
        }).compileComponents();
        const roleFixture = TestBed.createComponent(SingleScreenComponent);
        return roleFixture.componentInstance['headerButtons']().map((button) => button.label);
    };

    it('[NTV-686 AC3] shows Clone Screen to an admin, before Delete Screen and Save', async () => {
        expect(await headerLabels('Admin')).toEqual(['Clone Screen', 'Delete Screen', 'Save']);
    });
});
