import type { MockedObject } from 'vitest';
/** Angular Imports */
import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { provideZonelessChangeDetection } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { provideRouter } from '@angular/router';
import { Observable, of } from 'rxjs';

/** Core Imports */
import { ApiDeviceTelemetry, LicensesService, TemplatesService, TemplateZonesService } from '@core';
import { ApiTemplateZone } from '@core/services/template-zones/template-zones.interface';

/** Shared Imports */
import { formatFullTimestamp } from '@shared/utils';

/** Local Imports */
import { DetailsConceptComponent } from './details-concept.component';

/** Wraps a fixture in an observable of whatever type the spied method returns. */
function reply<T = any>(value: unknown): Observable<T> {
    return of(value as T);
}

/** Formats a timestamp the way the Player Status card renders it. */
function asStatusDate(date: string): string {
    return new Date(date).toLocaleString('en-US', {
        month: 'short',
        day: '2-digit',
        year: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
        hour12: true,
    });
}

/** The saved license record the Details tab renders before any telemetry arrives. */
const LICENSE = {
    licenseId: 'license-1',
    screenshotUrl: null,
    deviceStatus: {
        piStatus: false,
        playerStatus: false,
        tvPowerStatus: false,
        displayStatus: false,
        updatedAt: '2026-10-25T10:00:00Z',
    },
    deviceInfo: {
        anydeskId: '123456789',
        tvBrand: 'Samsung',
        freeStorage: '50%',
        totalStorage: '64 GB',
        memory: '4 GB',
        rpiModel: 'Pi 4 Model B',
        publicIp: '198.51.100.1',
        prevPublicIp: '198.51.100.2',
        macAddress: 'B8:27:EB:00:00:01',
        updatedAt: '2026-10-24T10:00:00Z',
    },
    anyDesk: { password: null },
};

/** When the saved license last came online. */
const SAVED_STARTUP = '2026-10-20T08:00:00Z';

/** The saved internet metric. */
const INTERNET_METRIC = {
    internetType: 'ethernet',
    downloadMbps: '50',
    uploadMbps: '10',
    dateCreated: '2026-10-20T08:00:00Z',
};

/** The license's screen: a few zones, each with its own playlist. */
const SCREEN_INFO = {
    screenName: 'Lobby Screen',
    screenTemplate: 'Two Zone',
    screenPlaylists: [
        { zone: 'Main', playlistId: 'playlist-a', playlistName: 'Morning Loop' },
        { zone: 'Vertical', playlistId: 'playlist-b', playlistName: 'Evening Loop' },
        { zone: 'Ticker', playlistId: '', playlistName: '' },
    ],
};

/** The template's zones on the 1920×1080 screen space; `Ticker` has no zone to match. */
const TEMPLATE_ZONES = [
    { name: 'Main', xPos: 0, yPos: 0, width: 1280, height: 720, deletedAt: null },
    { name: 'Vertical', xPos: 1280, yPos: 0, width: 640, height: 1080, deletedAt: null },
    { name: 'Old', xPos: 0, yPos: 0, width: 100, height: 100, deletedAt: '2026-10-01T00:00:00Z' },
];

/** A complete telemetry reading, every field reported. */
const TELEMETRY: ApiDeviceTelemetry = {
    serial: 'SN-1',
    piStatus: 'Online',
    lastBootAt: '2026-10-27T01:00:00Z',
    lastDisconnectAt: '2026-10-26T23:00:00Z',
    lastUpdatedAt: '2026-10-27T01:05:00Z',
    playerStatus: { value: 'running', reportedAt: '2026-10-27T01:05:00Z' },
    tvStatus: { value: 'on', reportedAt: '2026-10-27T01:05:00Z' },
    displayStatus: { state: 'connected', source: 'hdmi', reportedAt: '2026-10-27T01:05:00Z' },
    connectionType: { value: 'wifi', reportedAt: '2026-10-27T01:05:00Z' },
    speedtest: {
        downloadMbps: 95.5,
        uploadMbps: 20,
        pingMs: 12,
        reportedAt: '2026-10-27T01:00:00Z',
    },
    storage: { usedPercent: 37.5, usedGb: 24, totalGb: 64, reportedAt: '2026-10-27T01:05:00Z' },
    ram: { usedPercent: 25, totalMb: 4096, reportedAt: '2026-10-27T01:05:00Z' },
    piModel: { value: 'Raspberry Pi 5', reportedAt: '2026-10-27T01:05:00Z' },
    publicIp: { current: '203.0.113.7', changedAt: '2026-10-26T00:00:00Z' },
    macAddress: { value: 'DC:A6:32:01:02:03', reportedAt: '2026-10-27T01:05:00Z' },
};

/** What the rows that telemetry can update show from the saved license alone. */
const SAVED_ROWS: Record<string, string> = {
    'Connection Type': 'ETHERNET',
    'Download Speed': '50.00 Mbps',
    'Upload Speed': '10.00 Mbps',
    Storage: '32 GB free of 64 GB',
    'RAM/Memory': '4 GB',
    'Pi Version': 'Pi 4 Model B',
    'Current IP': '198.51.100.1',
    'Mac Address': 'B8:27:EB:00:00:01',
    'Last Startup': asStatusDate(SAVED_STARTUP),
    'Last Disconnect': asStatusDate(LICENSE.deviceStatus.updatedAt),
    'Last Update': asStatusDate(LICENSE.deviceInfo.updatedAt),
};

/** Shorter labels the tab shows, by the label of the data. */
const DISPLAY_LABELS: Record<string, string> = {
    'Pi Status': 'Pi',
    'Player Status': 'Player',
    'TV Status': 'TV',
    'Display Status': 'Display',
    'Connection Status': 'Connection',
    'Connection Type': 'Type',
    'Download Speed': 'Download',
    'Upload Speed': 'Upload',
    'Pi Version': 'Pi version',
    'RAM/Memory': 'RAM',
    'Player Version': 'Player',
    'Server Version': 'Server',
    'UI Version': 'UI',
    'Chromium Version': 'Chromium',
    'Mac Address': 'MAC Address',
};

/** Rows rendered as a status pill. */
const STATUS_LABELS: ReadonlySet<string> = new Set([
    'Pi Status',
    'Player Status',
    'TV Status',
    'Display Status',
]);

describe('DetailsConceptComponent', () => {
    let fixture: ComponentFixture<DetailsConceptComponent>;
    let licensesService: MockedObject<LicensesService>;
    let templatesService: MockedObject<TemplatesService>;
    let templateZonesService: MockedObject<TemplateZonesService>;

    const host = (): HTMLElement => fixture.nativeElement as HTMLElement;
    const component = (): DetailsConceptComponent => fixture.componentInstance;
    const pageText = (): string => (host().textContent ?? '').replace(/\s+/g, ' ');

    /** The Screen Info zone rows, in order. */
    const zoneRows = (): HTMLElement[] =>
        Array.from(host().querySelectorAll<HTMLElement>('[data-testid="screen-playlist-item"]'));

    /** Text of one part of a zone row, found by test id. */
    const rowPart = (row: HTMLElement, testId: string): string =>
        (row.querySelector(`[data-testid="${testId}"]`)?.textContent ?? '').trim();

    /** The value a Player Status or System Info row renders, found by its label. */
    const rowValue = (label: string): string | null => {
        const shown = DISPLAY_LABELS[label] ?? label;
        const row = Array.from(host().querySelectorAll('.details__player-info .status-item')).find(
            (item) => item.querySelector('.label')?.textContent?.trim() === shown,
        );
        const text = row?.querySelector('.value')?.textContent?.replace(/\s+/g, ' ').trim() ?? null;
        // The four status cards show their state as `Online` / `Offline`.
        return STATUS_LABELS.has(label) ? (text?.toUpperCase() ?? null) : text;
    };

    /** Creates the tab for `license-1`, optionally with a telemetry reading already in hand. */
    const createTab = async (telemetry: ApiDeviceTelemetry | null = null): Promise<void> => {
        fixture = TestBed.createComponent(DetailsConceptComponent);
        fixture.componentRef.setInput('licenseId', 'license-1');
        fixture.componentRef.setInput('telemetry', telemetry);
        await fixture.whenStable();
    };

    /** Hands the tab a new telemetry reading, as the page does after Check Status. */
    const receiveTelemetry = async (telemetry: ApiDeviceTelemetry): Promise<void> => {
        fixture.componentRef.setInput('telemetry', telemetry);
        await fixture.whenStable();
    };

    beforeEach(async () => {
        licensesService = {
            getLicenseById: vi.fn().mockName('LicensesService.getLicenseById'),
            getPlayerInfo: vi.fn().mockName('LicensesService.getPlayerInfo'),
            getTimestamp: vi.fn().mockName('LicensesService.getTimestamp'),
            getInternetMetrics: vi.fn().mockName('LicensesService.getInternetMetrics'),
            getPlaylistScreensByLicenseId: vi
                .fn()
                .mockName('LicensesService.getPlaylistScreensByLicenseId'),
        } as unknown as MockedObject<LicensesService>;
        licensesService.getLicenseById.mockReturnValue(reply(LICENSE));
        licensesService.getPlayerInfo.mockReturnValue(
            reply({ serverVersion: '3.1.0', uiVersion: '2.4.1', chromiumVersion: '120' }),
        );
        licensesService.getTimestamp.mockReturnValue(reply({ updatedAt: SAVED_STARTUP }));
        licensesService.getInternetMetrics.mockReturnValue(reply(INTERNET_METRIC));
        licensesService.getPlaylistScreensByLicenseId.mockReturnValue(reply({ data: SCREEN_INFO }));

        templatesService = {
            getAll: vi.fn().mockName('TemplatesService.getAll'),
        } as unknown as MockedObject<TemplatesService>;
        templatesService.getAll.mockReturnValue(reply([{ templateId: 'template-1' }]));

        templateZonesService = {
            getAll: vi.fn().mockName('TemplateZonesService.getAll'),
        } as unknown as MockedObject<TemplateZonesService>;
        templateZonesService.getAll.mockReturnValue(reply(TEMPLATE_ZONES as ApiTemplateZone[]));

        await TestBed.configureTestingModule({
            imports: [DetailsConceptComponent],
            providers: [
                provideZonelessChangeDetection(),
                provideHttpClient(),
                provideHttpClientTesting(),
                provideRouter([]),
                { provide: LicensesService, useValue: licensesService },
                { provide: TemplatesService, useValue: templatesService },
                { provide: TemplateZonesService, useValue: templateZonesService },
            ],
        }).compileComponents();
    });

    describe('screen info', () => {
        beforeEach(async () => {
            await createTab();
        });

        it('loads the license screen playlists on page load', () => {
            expect(licensesService.getPlaylistScreensByLicenseId).toHaveBeenCalledTimes(1);
            expect(licensesService.getPlaylistScreensByLicenseId).toHaveBeenCalledWith('license-1');
            expect(
                zoneRows().map((row) => [
                    rowPart(row, 'screen-zone-name'),
                    rowPart(row, 'screen-playlist-name'),
                ]),
            ).toEqual([
                ['Main', 'Morning Loop'],
                ['Vertical', 'Evening Loop'],
                ['Ticker', '—'],
            ]);
        });

        it('draws every template zone on each thumbnail, with only the row zone in red', () => {
            const thumbs = zoneRows().map((row) =>
                Array.from(row.querySelectorAll<HTMLElement>('.zone-thumb__fill')),
            );
            expect(thumbs.map((fills) => fills.length)).toEqual([2, 2, 2]);
            expect(
                thumbs.map((fills) =>
                    fills.findIndex((fill) => fill.classList.contains('zone-thumb__fill--current')),
                ),
            ).toEqual([0, 1, -1]);
        });

        it('opens the single playlist page from a zone row, and nothing for a row without one', () => {
            const open = vi.spyOn(window, 'open').mockReturnValue(null);

            zoneRows()[1].click();
            zoneRows()[2].click();

            expect(open).toHaveBeenCalledTimes(1);
            expect(open).toHaveBeenCalledWith('/playlists/playlist-b', '_blank');
        });

        it('shows the empty state when the screen has no playlists', async () => {
            licensesService.getPlaylistScreensByLicenseId.mockReturnValue(
                reply({ data: { ...SCREEN_INFO, screenPlaylists: [] } }),
            );
            fixture.destroy();
            await createTab();

            expect(host().querySelector('[data-testid="zone-list-empty"]')).not.toBeNull();
        });
    });

    describe('telemetry', () => {
        it('shows the saved license values until a reading arrives', async () => {
            await createTab();

            expect(rowValue('Pi Status')).toBe('OFFLINE');
            Object.entries(SAVED_ROWS).forEach(([label, value]) =>
                expect(rowValue(label), label).toBe(value),
            );
        });

        it('maps a full reading onto Player Status and System Info', async () => {
            await createTab();
            await receiveTelemetry(TELEMETRY);

            ['Pi Status', 'Player Status', 'TV Status', 'Display Status'].forEach((label) =>
                expect(rowValue(label), label).toBe('ONLINE'),
            );
            expect(rowValue('Last Startup')).toBe(asStatusDate(TELEMETRY.lastBootAt));
            expect(rowValue('Last Disconnect')).toBe(asStatusDate(TELEMETRY.lastDisconnectAt));
            expect(rowValue('Last Update')).toBe(asStatusDate(TELEMETRY.lastUpdatedAt));

            expect(rowValue('Connection Status')).toBe('Good');
            expect(rowValue('Connection Type')).toBe('WIFI');
            expect(rowValue('Download Speed')).toBe('95.50 Mbps');
            expect(rowValue('Upload Speed')).toBe('20.00 Mbps');
            expect(rowValue('Storage')).toBe('40.0 GB free of 64.0 GB');
            expect(rowValue('RAM/Memory')).toBe('3.0 GB free of 4.0 GB');
            expect(rowValue('Pi Version')).toBe('Raspberry Pi 5');
            expect(rowValue('Current IP')).toBe('203.0.113.7');
            expect(rowValue('Mac Address')).toBe('DC:A6:32:01:02:03');
            expect(component().lastSpeedtest()).toBe(
                formatFullTimestamp(TELEMETRY.speedtest!.reportedAt),
            );
        });

        it('applies a reading that arrives before the license details', async () => {
            await createTab(TELEMETRY);

            expect(rowValue('Pi Status')).toBe('ONLINE');
            expect(rowValue('Connection Type')).toBe('WIFI');
            expect(rowValue('Storage')).toBe('40.0 GB free of 64.0 GB');
        });

        describe('Anydesk password toggle', () => {
            const toggle = (): HTMLButtonElement =>
                host().querySelector<HTMLButtonElement>('[data-testid="anydesk-password-toggle"]')!;
            const toggleIcon = (): string | null =>
                toggle().querySelector('use')!.getAttribute('href');

            beforeEach(async () => {
                licensesService.getLicenseById.mockReturnValue(
                    reply({ ...LICENSE, anyDesk: { password: 'secret1' } }),
                );
                await createTab();
            });

            it('starts hidden, with the open eye offering to show it', () => {
                expect(rowValue('Anydesk Password')).toBe('•••••••');
                expect(toggleIcon()).toContain('#eye-glyph');
                expect(toggle().title).toBe('Show password');
            });

            it('shows the password with the closed eye once clicked', async () => {
                toggle().click();
                await fixture.whenStable();

                expect(rowValue('Anydesk Password')).toBe('secret1');
                expect(toggleIcon()).toContain('#eye-off-glyph');
                expect(toggle().title).toBe('Hide password');
            });

            it('hides it again, back to the open eye, on a second click', async () => {
                toggle().click();
                await fixture.whenStable();
                toggle().click();
                await fixture.whenStable();

                expect(rowValue('Anydesk Password')).toBe('•••••••');
                expect(toggleIcon()).toContain('#eye-glyph');
            });
        });

        it('splits the last speedtest into its date and its time, apart from the bullet', async () => {
            await createTab();
            component().lastSpeedtest.set('Mon, Nov 4, 2026 00:02:26 PST');
            await fixture.whenStable();

            expect(component().lastSpeedtestParts()).toEqual({
                date: 'Mon, Nov 4, 2026',
                time: '00:02:26 PST',
            });
            const subtitle = host().querySelector('[data-testid="speedtest-info"]')!;
            expect(subtitle.querySelector('.speedtest-sub__dot')?.textContent).toBe('•');
            expect(subtitle.querySelector('.speedtest-sub__time')?.textContent?.trim()).toBe(
                '00:02:26 PST',
            );
        });

        describe('Run Speedtest', () => {
            const button = (): HTMLElement =>
                host().querySelector<HTMLElement>('[data-testid="icon-refresh"]')!;
            const message = (): HTMLElement | null =>
                host().querySelector<HTMLElement>('[data-testid="speedtest-message"]');

            it('asks the page to run a speedtest when clicked', async () => {
                await createTab();
                const requested = vi.fn();
                component().speedtestRequested.subscribe(requested);

                button().click();

                expect(requested).toHaveBeenCalledTimes(1);
            });

            it('puts the button in its loading state while one is running', async () => {
                await createTab();
                fixture.componentRef.setInput('isRunningSpeedtest', true);
                await fixture.whenStable();

                const ntvButton = fixture.debugElement.query(By.css('[data-testid="icon-refresh"]'))
                    .componentInstance as { loading: () => boolean; disabled: () => boolean };
                expect(ntvButton.loading()).toBe(true);
                expect(ntvButton.disabled()).toBe(true);
            });

            it('shows the note under the button, and nothing when there is none', async () => {
                await createTab();
                expect(message()).toBeNull();

                fixture.componentRef.setInput('speedtestMessage', 'A speedtest ran recently.');
                await fixture.whenStable();

                expect(message()?.textContent?.trim()).toBe('A speedtest ran recently.');
            });
        });

        it('keeps an unreadable last speedtest as it is', async () => {
            await createTab();
            component().lastSpeedtest.set('N/A');

            expect(component().lastSpeedtestParts()).toEqual({ date: 'N/A', time: '' });
        });

        describe('loading skeleton', () => {
            const count = (selector: string): number => host().querySelectorAll(selector).length;

            beforeEach(async () => {
                await createTab();
                component().isLoading.set(true);
                fixture.detectChanges();
            });

            it('replaces the real content while loading', () => {
                expect(count('[data-testid="details-skeleton"]')).toBe(1);
                expect(count('[data-testid="details"]')).toBe(0);
            });

            it('lays the screenshots out as one row of two buttons and four thumbnails', () => {
                const container = host().querySelector(
                    '[data-testid="details-screenshot-container-skeleton"]',
                )!;

                expect(getComputedStyle(container).flexDirection).toBe('row');
                expect(
                    count('[data-testid="details-screenshot-icons-skeleton"] ntv-skeleton'),
                ).toBe(2);
                expect(
                    count('[data-testid="details-screenshot-thumbs-skeleton"] ntv-skeleton'),
                ).toBe(4);
            });

            it('draws four status cards and six meta items for Pi and Player Status', () => {
                expect(count('[data-testid="status-card-skeleton"]')).toBe(4);
                expect(
                    count(
                        '[data-testid="status-meta-skeleton"] [data-testid="status-item-skeleton"]',
                    ),
                ).toBe(6);
            });

            it('draws System Info as four columns holding 5, 2, 3 and 4 rows', () => {
                const rows = Array.from(
                    host().querySelectorAll('[data-testid="system-group-skeleton"]'),
                ).map((group) => group.querySelectorAll('.system-row').length);

                expect(rows).toEqual([5, 2, 3, 4]);
            });

            it('draws Screen Info with two details and three zone rows', () => {
                expect(
                    count(
                        '[data-testid="screen-details-skeleton"] [data-testid="status-item-skeleton"]',
                    ),
                ).toBe(2);
                expect(count('[data-testid="zone-list-skeleton"] .zone-list__item')).toBe(3);
            });

            it('gives way to the real content once loading ends', () => {
                component().isLoading.set(false);
                fixture.detectChanges();

                expect(count('[data-testid="details-skeleton"]')).toBe(0);
                expect(count('[data-testid="details"]')).toBe(1);
            });
        });

        it('leaves untouched the rows it has nothing to say about', async () => {
            await createTab();
            await receiveTelemetry(TELEMETRY);

            expect(rowValue('Anydesk')).toBe('123456789');
            expect(rowValue('TV Brand')).toBe('Samsung');
            expect(rowValue('Server Version')).toBe('3.1.0');
            expect(rowValue('Previous IP')).toBe('198.51.100.2');
        });

        describe('with missing properties', () => {
            /** Every field the reading may leave out, left out. */
            const EMPTY_READING = {} as ApiDeviceTelemetry;

            /** Every nested reading present but missing or garbling what the mapping needs. */
            const PARTIAL_READING = {
                serial: 'SN-1',
                lastBootAt: 'not-a-date',
                lastDisconnectAt: null,
                playerStatus: {},
                tvStatus: null,
                displayStatus: {},
                connectionType: { value: '' },
                speedtest: { pingMs: 12 },
                storage: { usedPercent: 50 },
                ram: { usedPercent: 50 },
                piModel: {},
                publicIp: {},
                macAddress: null,
            } as unknown as ApiDeviceTelemetry;

            [
                { name: 'an empty reading', reading: EMPTY_READING },
                { name: 'a reading with partial nested fields', reading: PARTIAL_READING },
            ].forEach(({ name, reading }) => {
                describe(name, () => {
                    beforeEach(async () => {
                        await createTab();
                        await receiveTelemetry(reading);
                    });

                    it('still renders the tab', () => {
                        expect(host().querySelector('[data-testid="details"]')).not.toBeNull();
                    });

                    it('reads an unreported status as offline', () => {
                        ['Pi Status', 'Player Status', 'TV Status', 'Display Status'].forEach(
                            (label) => expect(rowValue(label), label).toBe('OFFLINE'),
                        );
                        expect(rowValue('Connection Status')).toBe('Bad');
                    });

                    it('keeps the saved value of every row the reading cannot fill', () => {
                        Object.entries(SAVED_ROWS).forEach(([label, value]) =>
                            expect(rowValue(label), label).toBe(value),
                        );
                    });

                    it('never renders NaN, undefined or an invalid date', () => {
                        expect(pageText()).not.toMatch(/NaN|undefined|Invalid Date/);
                    });
                });
            });
        });
    });

    describe('NTV-521 Details tab content', () => {
        /** The Player Status or System Info row whose label reads `label`. */
        const rowOf = (label: string): HTMLElement | undefined => {
            const shown = DISPLAY_LABELS[label] ?? label;
            return Array.from(
                host().querySelectorAll<HTMLElement>('.details__player-info .status-item'),
            ).find((item) => item.querySelector('.label')?.textContent?.trim() === shown);
        };

        /** The value a System Info row renders, found by its label. */
        const systemValue = (label: string): string | null => {
            const shown = DISPLAY_LABELS[label] ?? label;
            const row = Array.from(
                host().querySelectorAll<HTMLElement>('[data-testid="system-info"] .status-item'),
            ).find((item) => item.querySelector('.label')?.textContent?.trim() === shown);
            return row?.querySelector('.value')?.textContent?.trim() ?? null;
        };

        it('[NTV-521 AC1] shows only Pi and Player Status, System Info and Screen Info, with no playlist content controls', async () => {
            await createTab();

            const headings = Array.from(host().querySelectorAll('h3')).map((heading) =>
                heading.textContent?.trim(),
            );
            expect(headings).toEqual(['Pi and Player Status', 'System Info', 'Screen Info']);
            expect(host().querySelector('[data-testid="playlist-content"]')).toBeNull();
            expect(host().querySelector('app-searchbar')).toBeNull();
            expect(host().querySelector('app-filter-dropdown')).toBeNull();
            expect(pageText()).not.toMatch(/See what's playing/i);
            expect(pageText()).not.toMatch(/Filter by/i);
        });

        it('[NTV-521 AC2a] shows Online or Offline for the Pi, Player, TV and Display', async () => {
            licensesService.getLicenseById.mockReturnValue(
                reply({
                    ...LICENSE,
                    deviceStatus: {
                        ...LICENSE.deviceStatus,
                        piStatus: true,
                        playerStatus: true,
                    },
                }),
            );
            await createTab();

            expect(host().querySelectorAll('.status-card').length).toBe(4);
            expect(rowValue('Pi Status')).toBe('ONLINE');
            expect(rowValue('Player Status')).toBe('ONLINE');
            expect(rowValue('TV Status')).toBe('OFFLINE');
            expect(rowValue('Display Status')).toBe('OFFLINE');
        });

        it('[NTV-521 AC2b] shows Last Startup, Last Disconnect, Last Update, TV Brand and a copyable Anydesk ID', async () => {
            await createTab();

            expect(rowValue('Last Startup')).toBe(SAVED_ROWS['Last Startup']);
            expect(rowValue('Last Disconnect')).toBe(SAVED_ROWS['Last Disconnect']);
            expect(rowValue('Last Update')).toBe(SAVED_ROWS['Last Update']);
            expect(rowValue('TV Brand')).toBe('Samsung');
            expect(rowValue('Anydesk')).toBe('123456789');
            expect(rowOf('Anydesk')?.querySelector('.copy-icon')).not.toBeNull();
        });

        it('[NTV-521 AC2b] hides the Anydesk password by default and reveals it on request', async () => {
            licensesService.getLicenseById.mockReturnValue(
                reply({ ...LICENSE, anyDesk: { password: 'secret1' } }),
            );
            await createTab();

            expect(rowValue('Anydesk Password')).not.toContain('secret1');

            host().querySelector<HTMLElement>('[data-testid="anydesk-password-toggle"]')!.click();
            await fixture.whenStable();

            expect(rowValue('Anydesk Password')).toBe('secret1');
        });

        it('[NTV-521 AC2c] shows the Screenshot and Delete buttons and "No Available Screenshots" when there is none', async () => {
            await createTab();

            const buttons = host().querySelectorAll(
                '[data-testid="details-screenshot-icons"] .icon',
            );
            expect(buttons.length).toBe(2);
            expect(buttons[0].querySelector('use')?.getAttribute('href')).toContain(
                '#camera-viewfinder',
            );
            expect(buttons[1].querySelector('use')?.getAttribute('href')).toContain('#trash');
            expect(buttons[1].classList).toContain('icon--disabled');
            expect(
                host()
                    .querySelector('[data-testid="details-screenshot-empty"]')
                    ?.textContent?.trim(),
            ).toBe('No Available Screenshots');
        });

        it('[NTV-521 AC3a] shows the Screen Name, the Screen Template and the playlist of each zone', async () => {
            await createTab();

            expect(
                host().querySelector('[data-testid="screen-name-value"]')?.textContent?.trim(),
            ).toBe('Lobby Screen');
            expect(
                host().querySelector('[data-testid="screen-template-value"]')?.textContent?.trim(),
            ).toBe('Two Zone');
            expect(
                zoneRows().map((row) => [
                    rowPart(row, 'screen-zone-name'),
                    rowPart(row, 'screen-playlist-name'),
                ]),
            ).toEqual([
                ['Main', 'Morning Loop'],
                ['Vertical', 'Evening Loop'],
                ['Ticker', '—'],
            ]);
        });

        it("[NTV-521 AC3b] opens the zone's Single Playlist page when its row is clicked", async () => {
            await createTab();
            const open = vi.spyOn(window, 'open').mockReturnValue(null);

            zoneRows()[0].click();

            expect(open).toHaveBeenCalledWith('/playlists/playlist-a', '_blank');
        });

        it('[NTV-521 AC4a] shows connection type, IPs, MAC address, speeds, hardware and software versions', async () => {
            await createTab();

            expect(rowValue('Connection Type')).toBe('ETHERNET');
            expect(rowValue('Current IP')).toBe('198.51.100.1');
            expect(rowValue('Previous IP')).toBe('198.51.100.2');
            expect(rowValue('Mac Address')).toBe('B8:27:EB:00:00:01');
            expect(rowValue('Download Speed')).toBe('50.00 Mbps');
            expect(rowValue('Upload Speed')).toBe('10.00 Mbps');
            expect(rowValue('Pi Version')).toBe('Pi 4 Model B');
            expect(rowValue('RAM/Memory')).toBe('4 GB');
            expect(rowValue('Storage')).toBe('32 GB free of 64 GB');
            expect(host().querySelector('[data-testid="storage-bar"]')).not.toBeNull();
            expect(systemValue('Player Version')).toBe('Version 2');
            expect(systemValue('Server Version')).toBe('3.1.0');
            expect(systemValue('UI Version')).toBe('2.4.1');
            expect(systemValue('Chromium Version')).toBe('120');
        });

        it('[NTV-521 AC4b] shows the date and time of the last speedtest and a Run Speedtest button', async () => {
            await createTab(TELEMETRY);

            const { date, time } = component().lastSpeedtestParts();
            expect(date).toBeTruthy();
            expect(time).toBeTruthy();
            const subtitle = host().querySelector('[data-testid="speedtest-info"]')!;
            expect(subtitle.textContent).toContain('Last speedtest');
            expect(subtitle.textContent).toContain(date);
            expect(subtitle.querySelector('.speedtest-sub__time')?.textContent?.trim()).toBe(time);
            expect(host().querySelector('[data-testid="icon-refresh"]')?.textContent?.trim()).toBe(
                'Run Speedtest',
            );
        });

        it('[NTV-521 E5] shows the external link icon only on zone rows that have a playlist', async () => {
            await createTab();

            const icons = zoneRows().map(
                (row) =>
                    row
                        .querySelector('[data-testid="screen-playlist-redirect"] use')
                        ?.getAttribute('href') ?? null,
            );
            expect(icons[0]).toContain('#external-link');
            expect(icons[1]).toContain('#external-link');
            expect(icons[2]).toBeNull();
        });
    });
});
