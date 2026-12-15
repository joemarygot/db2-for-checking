import type { MockedObject } from 'vitest';
/** Angular Imports */
import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { provideZonelessChangeDetection } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, provideRouter } from '@angular/router';

/** Third Party Imports */
import { BehaviorSubject, NEVER, Observable, of, throwError } from 'rxjs';

/** Local Imports */
import {
    ApiDealerInformation,
    ApiGetAllResponse,
    ApiHostLocation,
    ApiLicense,
    ApiSingleResponse,
    ApiTimezone,
    DealerService,
    DeviceControlService,
    DeviceControlTriggerResult,
    EnvironmentService,
    HostsService,
    LicensesService,
    PaginatedResponse,
    PlayerEventsSocketService,
    PlaylistScreensPushResult,
    PlaylistScreensService,
    ScreensService,
    TimezoneService,
    UsersService,
} from '@core';
import { UILicense } from '@features';
import {
    SingleHostActionResultModal,
    SingleHostLicensePagination,
    SingleHostQuickActionItem,
    UIHostLicenseRow,
} from '@features/hosts/interface';
import { SingleHostComponent } from './single-host.component';

/** Streams handed to `getLicensesStream`, captured so the tests can drive them. */
interface CapturedLicenseStreams {
    searchTerm$: Observable<string>;
    refreshTrigger$: Observable<number>;
    page$?: Observable<number>;
    limit$?: Observable<number>;
    searchFields?: readonly string[];
    searchDebounceMs?: number;
}

describe('SingleHostComponent', () => {
    let fixture: ComponentFixture<SingleHostComponent>;
    let component: SingleHostComponent;
    let host: HTMLElement;
    let licensesService: MockedObject<LicensesService>;
    let deviceControl: MockedObject<DeviceControlService>;
    let playlistScreens: MockedObject<PlaylistScreensService>;
    let playerEvents: MockedObject<PlayerEventsSocketService>;
    let licensePage$: BehaviorSubject<PaginatedResponse<UILicense>>;
    let streams: CapturedLicenseStreams;

    const HOST_ID = 'host-1';

    const apiHost = {
        hostLocationId: HOST_ID,
        hostLocationName: 'Peppa Flame',
        ownerId: 'dealer-1',
        createdBy: '',
        timezoneId: 1,
        addressLine1: '900 S Wabash Ave',
        city: 'Chicago',
        state: 'IL',
        zip: '60605',
        statusId: 1,
        logo: null,
        businessHours: null,
        tags: [],
        category: 'Music Store',
        notes: null,
    } as unknown as ApiHostLocation;

    const hostLicenses: ApiLicense[] = [
        { licenseId: 'l-1', licenseKey: 'KEY-1', alias: 'License # 1' },
        { licenseId: 'l-2', licenseKey: 'KEY-2', alias: null },
    ];

    const toPage = (data: ApiLicense[]): ApiGetAllResponse<ApiLicense> =>
        ({
            data,
            meta: { pagination: { totalCount: data.length, page: 1, limit: 100 } },
        }) as ApiGetAllResponse<ApiLicense>;

    const toRows = (
        count: number,
        total: number = count,
        offset: number = 0,
    ): PaginatedResponse<UILicense> => ({
        data: Array.from({ length: count }, (_, i) => ({ id: `l-${offset + i + 1}` }) as UILicense),
        total,
        page: 1,
        pageSize: 10,
    });

    /** Collects every value a stream emits from now on. */
    const record = <T>(stream$: Observable<T>): T[] => {
        const values: T[] = [];
        stream$.subscribe((value) => values.push(value));
        return values;
    };

    const last = <T>(values: T[]): T => values[values.length - 1];

    const call = <T = void>(name: string, ...args: unknown[]): T =>
        (component as unknown as Record<string, (...a: unknown[]) => T>)[name](...args);

    const read = <T>(name: string): T => (component as unknown as Record<string, () => T>)[name]();

    const query = (testId: string): HTMLElement | null =>
        host.querySelector(`[data-testid="${testId}"]`);

    const settle = async (): Promise<void> => {
        await fixture.whenStable();
        fixture.detectChanges();
        await fixture.whenStable();
        fixture.detectChanges();
    };

    beforeEach(async () => {
        licensePage$ = new BehaviorSubject(toRows(2));
        licensesService = {
            getLicensesStream: vi.fn().mockName('LicensesService.getLicensesStream'),
            getAll: vi.fn().mockName('LicensesService.getAll'),
            update: vi.fn().mockName('LicensesService.update'),
            clearCache: vi.fn().mockName('LicensesService.clearCache'),
        } as unknown as MockedObject<LicensesService>;
        licensesService.getLicensesStream.mockImplementation((config) => {
            streams = config;
            return licensePage$.asObservable();
        });
        licensesService.getAll.mockReturnValue(of(toPage(hostLicenses)));
        licensesService.update.mockReturnValue(of({} as ApiLicense));

        deviceControl = {
            trigger: vi.fn().mockName('DeviceControlService.trigger'),
        } as unknown as MockedObject<DeviceControlService>;
        playlistScreens = {
            pushContentUpdate: vi.fn().mockName('PlaylistScreensService.pushContentUpdate'),
        } as unknown as MockedObject<PlaylistScreensService>;
        playerEvents = {
            connect: vi.fn().mockName('PlayerEventsSocketService.connect'),
        } as unknown as MockedObject<PlayerEventsSocketService>;

        const hostsService = {
            getHostById: vi.fn().mockName('HostsService.getHostById'),
            getStatsById: vi.fn().mockName('HostsService.getStatsById'),
            update: vi.fn().mockName('HostsService.update'),
        };
        hostsService.getHostById.mockReturnValue(of(apiHost));
        hostsService.getStatsById.mockReturnValue(NEVER);

        const dealerService = {
            getDealerById: vi.fn().mockName('DealerService.getDealerById'),
            getDealerLicenses: vi.fn().mockName('DealerService.getDealerLicenses'),
        };
        dealerService.getDealerById.mockReturnValue(of({} as ApiDealerInformation));

        const screensService = {
            getScreenTypes: vi.fn().mockName('ScreensService.getScreenTypes'),
        };
        screensService.getScreenTypes.mockReturnValue(of([]));

        const timezoneService = {
            getById: vi.fn().mockName('TimezoneService.getById'),
        };
        timezoneService.getById.mockReturnValue(
            of({ data: { timezoneName: 'America/Chicago' } } as ApiSingleResponse<ApiTimezone>),
        );

        await TestBed.configureTestingModule({
            imports: [SingleHostComponent],
            providers: [
                provideZonelessChangeDetection(),
                provideHttpClient(),
                provideHttpClientTesting(),
                provideRouter([]),
                {
                    provide: ActivatedRoute,
                    useValue: { snapshot: { paramMap: convertToParamMap({ id: HOST_ID }) } },
                },
                {
                    provide: EnvironmentService,
                    useValue: { config: { filestack: { apiKey: 'test-key' } } },
                },
                { provide: HostsService, useValue: hostsService },
                { provide: LicensesService, useValue: licensesService },
                { provide: DealerService, useValue: dealerService },
                {
                    provide: UsersService,
                    useValue: {
                        getUserById: vi.fn().mockName('UsersService.getUserById'),
                    },
                },
                { provide: ScreensService, useValue: screensService },
                { provide: TimezoneService, useValue: timezoneService },
                { provide: DeviceControlService, useValue: deviceControl },
                { provide: PlaylistScreensService, useValue: playlistScreens },
                { provide: PlayerEventsSocketService, useValue: playerEvents },
            ],
        }).compileComponents();

        fixture = TestBed.createComponent(SingleHostComponent);
        component = fixture.componentInstance;
        host = fixture.nativeElement;
        fixture.detectChanges();
        await settle();
    });

    it('should create', () => {
        expect(component).toBeTruthy();
    });

    describe('quick action menu', () => {
        it('offers Reload, Unassign License, Content Update, Screenshot and Reboot Pi only', () => {
            const options = (
                component as unknown as Record<
                    string,
                    {
                        label: string;
                    }[]
                >
            )['quickActionOptions'];
            expect(options.map((option) => option.label)).toEqual([
                'Reload',
                'Unassign License',
                'Content Update',
                'Screenshot',
                'Reboot Pi',
            ]);
        });
    });

    describe('pagination', () => {
        it('starts on the first page of 10 with the total from the first response', () => {
            const pages = record(streams.page$!);
            const limits = record(streams.limit$!);

            expect(last(pages)).toBe(1);
            expect(last(limits)).toBe(10);
            expect(read<SingleHostLicensePagination>('pagination')).toEqual({
                page: 1,
                limit: 10,
                totalCount: 2,
            });
        });

        it('keeps the page and page size when a new total arrives', () => {
            const pages = record(streams.page$!);
            const limits = record(streams.limit$!);

            licensePage$.next(toRows(10, 25));
            TestBed.tick();

            expect(read<SingleHostLicensePagination>('pagination')).toEqual({
                page: 1,
                limit: 10,
                totalCount: 25,
            });
            expect(pages).toEqual([1]);
            expect(limits).toEqual([10]);
        });

        it('passes the total to the table', async () => {
            licensePage$.next(toRows(10, 25));
            await settle();

            expect(read<SingleHostLicensePagination>('pagination').totalCount).toBe(25);
            expect(read<UIHostLicenseRow[]>('licenseRows').length).toBe(10);
        });

        it('Show More requests the next page and appends its rows', () => {
            licensePage$.next(toRows(10, 25));
            const pages = record(streams.page$!);

            call('onShowMore');
            TestBed.tick();

            expect(last(pages)).toBe(2);
            expect(read<boolean>('isTableOverlayLoading')).toBe(true);

            licensePage$.next(toRows(10, 25, 10));

            const rows = read<UIHostLicenseRow[]>('licenseRows');
            expect(rows.length).toBe(20);
            expect(rows[0].id).toBe('l-1');
            expect(rows[19].id).toBe('l-20');
            expect(read<SingleHostLicensePagination>('pagination').page).toBe(2);
            expect(read<boolean>('isTableOverlayLoading')).toBe(false);
        });

        it('Show More does nothing once every license is loaded', () => {
            const pages = record(streams.page$!);

            call('onShowMore');
            TestBed.tick();

            expect(pages).toEqual([1]);
            expect(read<SingleHostLicensePagination>('pagination').page).toBe(1);
            expect(read<boolean>('isTableOverlayLoading')).toBe(false);
        });

        it('a new search rewinds to the first page and replaces the rows', () => {
            licensePage$.next(toRows(10, 25));
            call('onShowMore');
            licensePage$.next(toRows(10, 25, 10));
            const pages = record(streams.page$!);

            call('onSearch', 'KEY-1');
            TestBed.tick();
            licensePage$.next(toRows(1));

            expect(last(pages)).toBe(1);
            expect(read<SingleHostLicensePagination>('pagination')).toEqual({
                page: 1,
                limit: 10,
                totalCount: 1,
            });
            expect(read<UIHostLicenseRow[]>('licenseRows').length).toBe(1);
        });

        it('Reload rewinds to the first page', () => {
            licensePage$.next(toRows(10, 25));
            call('onShowMore');
            licensePage$.next(toRows(10, 25, 10));
            const pages = record(streams.page$!);

            call('onQuickAction', 'reload');
            TestBed.tick();

            expect(last(pages)).toBe(1);
            expect(read<SingleHostLicensePagination>('pagination').page).toBe(1);
        });

        it('counts every license on the host for a device action', () => {
            licensePage$.next(toRows(10, 25));

            call('onQuickAction', 'reboot');

            expect(read<string>('deviceActionMessage')).toContain('25 licenses');
        });
    });

    describe('search', () => {
        it('searches licenses by license key and alias', () => {
            expect(streams.searchFields).toEqual(['licenseKey', 'alias']);
        });

        it('skips the stream debounce, since the toolbar already debounces', () => {
            expect(streams.searchDebounceMs).toBe(0);
        });

        it('pushes the trimmed search text into the license stream', () => {
            const terms: string[] = [];
            streams.searchTerm$.subscribe((term) => terms.push(term));

            call('onSearch', '  KEY-1 ');
            TestBed.tick();

            expect(terms[terms.length - 1]).toBe('KEY-1');
        });

        it('shows the table overlay until the search results arrive', () => {
            call('onSearch', 'KEY-1');
            expect(read<boolean>('isTableOverlayLoading')).toBe(true);

            licensePage$.next(toRows(1));

            expect(read<boolean>('isTableOverlayLoading')).toBe(false);
        });

        it('ignores a search that matches the current one', () => {
            call('onSearch', 'KEY-1');
            licensePage$.next(toRows(1));

            call('onSearch', 'KEY-1 ');

            expect(read<boolean>('isTableOverlayLoading')).toBe(false);
        });
    });

    describe('Reload', () => {
        it('clears the cache and refetches the licenses behind the skeleton', () => {
            const refreshes: number[] = [];
            streams.refreshTrigger$.subscribe((value) => refreshes.push(value));
            const before = refreshes[refreshes.length - 1];

            call('onQuickAction', 'reload');
            TestBed.tick();

            expect(licensesService.clearCache).toHaveBeenCalled();
            expect(read<boolean>('isLicensesLoading')).toBe(true);
            expect(refreshes[refreshes.length - 1]).toBe(before + 1);
        });
    });

    describe('Unassign License', () => {
        it('opens the modal listing every license on the host by alias or key', async () => {
            call('onQuickAction', 'unassign-license');
            await settle();

            expect(query('single-host-unassign-license-modal')).not.toBeNull();
            expect(licensesService.getAll).toHaveBeenCalledWith(
                expect.objectContaining({ filters: { hostLocationId: { _eq: HOST_ID } } }),
            );
            const labels = Array.from(
                host.querySelectorAll('[data-testid="license-picker-label"]'),
            );
            expect(labels.map((el) => el.textContent?.trim())).toEqual(['License # 1', 'KEY-2']);
        });

        it('clears the host from each checked license and shows the success modal', async () => {
            call('onQuickAction', 'unassign-license');
            await settle();

            call('onUnassignLicenses', ['l-1', 'l-2']);
            await settle();

            expect(licensesService.update).toHaveBeenCalledWith('l-1', { hostLocationId: null });
            expect(licensesService.update).toHaveBeenCalledWith('l-2', { hostLocationId: null });
            expect(licensesService.clearCache).toHaveBeenCalled();
            expect(query('single-host-unassign-license-modal')).toBeNull();
            expect(query('single-host-unassign-success-modal')).not.toBeNull();
        });

        it('keeps the modal open with an error when an unassign fails', async () => {
            licensesService.update.mockReturnValue(throwError(() => new Error('boom')));
            call('onQuickAction', 'unassign-license');
            await settle();

            call('onUnassignLicenses', ['l-1']);
            await settle();

            expect(query('single-host-unassign-license-modal')).not.toBeNull();
            expect(query('license-picker-error')?.textContent).toContain('could not be unassigned');
            expect(query('single-host-unassign-success-modal')).toBeNull();
        });

        it('ignores an empty selection', () => {
            call('onUnassignLicenses', []);

            expect(licensesService.update).not.toHaveBeenCalled();
        });
    });

    describe('Content Update', () => {
        const pushResult: PlaylistScreensPushResult = {
            licenseCount: 2,
            skipped: [],
            pushedAt: '2026-11-05T00:00:00Z',
            reqId: 'req-1',
            failedCount: 0,
            timedOut: false,
        };

        it('asks for confirmation naming every license on the host', async () => {
            call('onQuickAction', 'content-update');
            await settle();

            expect(query('single-host-device-action-modal')).not.toBeNull();
            expect(read<string>('deviceActionTitle')).toBe('Push Update?');
            expect(read<string>('deviceActionMessage')).toContain('2 licenses');
            expect(playlistScreens.pushContentUpdate).not.toHaveBeenCalled();
        });

        it('pushes to every host license on confirm and shows the result', async () => {
            playlistScreens.pushContentUpdate.mockReturnValue(of(pushResult));
            call('onQuickAction', 'content-update');
            call('onConfirmDeviceAction');
            await settle();

            expect(playerEvents.connect).toHaveBeenCalled();
            expect(playlistScreens.pushContentUpdate).toHaveBeenCalledWith(['l-1', 'l-2']);
            expect(query('single-host-device-action-modal')).toBeNull();
            expect(read<SingleHostActionResultModal | null>('actionResultModal')?.title).toBe(
                'Push Updates Sent',
            );
        });

        it('targets only the checked rows when some are checked', async () => {
            playlistScreens.pushContentUpdate.mockReturnValue(
                of({ ...pushResult, licenseCount: 1 }),
            );
            call('onSelectionChange', [{ id: 'l-2' } as UIHostLicenseRow]);
            call('onQuickAction', 'content-update');
            expect(read<string>('deviceActionMessage')).toContain('1 license.');

            call('onConfirmDeviceAction');
            await settle();

            expect(playlistScreens.pushContentUpdate).toHaveBeenCalledWith(['l-2']);
            expect(licensesService.getAll).not.toHaveBeenCalled();
        });

        it('closes the confirmation on cancel without pushing', async () => {
            call('onQuickAction', 'content-update');
            call('closeDeviceActionConfirm');
            await settle();

            expect(query('single-host-device-action-modal')).toBeNull();
            expect(playlistScreens.pushContentUpdate).not.toHaveBeenCalled();
        });

        it('keeps the confirmation open while the push is in flight', () => {
            playlistScreens.pushContentUpdate.mockReturnValue(NEVER);
            call('onQuickAction', 'content-update');
            call('onConfirmDeviceAction');
            TestBed.tick();

            call('closeDeviceActionConfirm');
            expect(read<boolean>('isSendingDeviceAction')).toBe(true);
            expect(read<string | null>('pendingDeviceAction')).toBe('content-update');
        });

        it('shows the failure result when the push errors', async () => {
            playlistScreens.pushContentUpdate.mockReturnValue(throwError(() => new Error('boom')));
            call('onQuickAction', 'content-update');
            call('onConfirmDeviceAction');
            await settle();

            expect(read<SingleHostActionResultModal | null>('actionResultModal')?.title).toBe(
                'Content Update Failed',
            );
            expect(read<string | null>('pendingDeviceAction')).toBeNull();
        });
    });

    describe('host with no licenses', () => {
        const NO_LICENSES = 'No licenses assigned to this host yet.';

        const items = (): SingleHostQuickActionItem[] =>
            read<SingleHostQuickActionItem[]>('quickActionItems');

        const disabledLabels = (): string[] =>
            items()
                .filter((item) => item.disabledReason)
                .map((item) => item.label);

        beforeEach(async () => {
            licensePage$.next(toRows(0));
            await settle();
        });

        it('disables every action that needs a license, with a tooltip', () => {
            expect(disabledLabels()).toEqual([
                'Unassign License',
                'Content Update',
                'Screenshot',
                'Reboot Pi',
            ]);
            items()
                .filter((item) => item.disabledReason)
                .forEach((item) => expect(item.disabledReason).toBe(NO_LICENSES));
        });

        it('keeps Reload enabled', () => {
            expect(items().find((item) => item.value === 'reload')?.disabledReason).toBeNull();
        });

        it('renders the disabled items with their tooltip', async () => {
            (host.querySelector('.action-btn--quick button') as HTMLButtonElement).click();
            await settle();

            const item = document.querySelector(
                '[data-testid="single-host-quick-action-item-div"][data-action="content-update"]',
            ) as HTMLElement;
            expect(item.classList).toContain('quick-action-item--disabled');
            expect(item.getAttribute('title')).toBe(NO_LICENSES);
            expect(item.getAttribute('aria-disabled')).toBe('true');
        });

        it('ignores Content Update, Reboot Pi and Unassign License', async () => {
            call('onQuickAction', 'content-update');
            call('onQuickAction', 'reboot');
            call('onQuickAction', 'unassign-license');
            await settle();

            expect(query('single-host-device-action-modal')).toBeNull();
            expect(query('single-host-unassign-license-modal')).toBeNull();
            expect(read<SingleHostActionResultModal | null>('actionResultModal')).toBeNull();
            expect(licensesService.getAll).not.toHaveBeenCalled();
        });

        it('enables the actions again once the host has licenses', async () => {
            licensePage$.next(toRows(1));
            await settle();

            expect(disabledLabels()).toEqual([]);
        });
    });

    describe('license total while searching', () => {
        it('keeps the actions enabled when a search finds nothing', async () => {
            call('onSearch', 'no-such-key');
            licensePage$.next(toRows(0));
            await settle();

            expect(
                read<SingleHostQuickActionItem[]>('quickActionItems').some(
                    (item) => item.disabledReason,
                ),
            ).toBe(false);
        });

        it('counts every license on the host, not just the search results', async () => {
            licensePage$.next(toRows(10, 25));
            call('onSearch', 'KEY-1');
            licensePage$.next(toRows(1));
            await settle();

            call('onQuickAction', 'reboot');

            expect(read<string>('deviceActionMessage')).toContain('25 licenses');
        });
    });

    describe('Reboot', () => {
        it('asks for confirmation before rebooting', async () => {
            call('onQuickAction', 'reboot');
            await settle();

            expect(query('single-host-device-action-modal')).not.toBeNull();
            expect(read<string>('deviceActionTitle')).toBe('Reboot Pi?');
            expect(read<string>('deviceActionConfirmText')).toBe('Reboot');
            expect(deviceControl.trigger).not.toHaveBeenCalled();
        });

        it('sends reboot to the host licenses on confirm and shows the result', async () => {
            const receipt: DeviceControlTriggerResult = {
                ack: { reqId: 'req-1', message: 'ok' },
                skipped: [],
            };
            deviceControl.trigger.mockReturnValue(of(receipt));
            call('onQuickAction', 'reboot');
            call('onConfirmDeviceAction');
            await settle();

            expect(deviceControl.trigger).toHaveBeenCalledWith('reboot', ['l-1', 'l-2']);
            expect(playerEvents.connect).not.toHaveBeenCalled();
            expect(read<SingleHostActionResultModal | null>('actionResultModal')).toEqual({
                type: 'success',
                title: 'Reboot Sent',
                message: 'Reboot sent to 2 licenses.',
            });
            expect(query('single-host-action-result-modal')).not.toBeNull();
        });

        it('shows the failure result when the reboot errors', async () => {
            deviceControl.trigger.mockReturnValue(throwError(() => new Error('boom')));
            call('onQuickAction', 'reboot');
            call('onConfirmDeviceAction');
            await settle();

            expect(read<SingleHostActionResultModal | null>('actionResultModal')?.title).toBe(
                'Reboot Failed',
            );
        });
    });
});
