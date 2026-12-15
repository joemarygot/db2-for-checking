import type { MockedObject } from 'vitest';
/** Angular Imports */
import { HttpErrorResponse } from '@angular/common/http';
import {
    Component,
    input,
    NO_ERRORS_SCHEMA,
    output,
    provideZonelessChangeDetection,
} from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap, ParamMap, Router } from '@angular/router';
import { BehaviorSubject, NEVER, of, throwError } from 'rxjs';

/** Core Imports */
import {
    ApiDeviceTelemetry,
    ApiLicense,
    DealerService,
    LicensesService,
    PlayerEventsSocketService,
    SocketService,
    TimezoneService,
} from '@core';
import { CHECK_STATUS_RESULT_MESSAGES, SPEEDTEST_RESULT_MESSAGES } from '../../constants';

/** Local Imports */
import { SingleLicenseComponent } from './single-license.component';

/** A telemetry reading as `POST /api/device-control` (`getTelemetry`) returns it. */
const TELEMETRY: ApiDeviceTelemetry = {
    serial: 'SN-1',
    piStatus: 'Online',
    lastBootAt: '2026-10-27T01:00:00Z',
    lastDisconnectAt: '2026-10-26T23:00:00Z',
    lastUpdatedAt: '2026-10-27T01:05:00Z',
};

/** Stands in for the tab bar, so the page's own template can render without the library. */
@Component({ selector: 'ntv-tabs', template: '' })
class TabsStubComponent {
    readonly tabs = input<unknown[]>([]);
    readonly activeIndex = input<number>(0);
    readonly tabChange = output<number>();
}

/** Stands in for the Details tab. */
@Component({ selector: 'app-details-concept', template: '' })
class DetailsStubComponent {
    readonly licenseId = input<string>('');
    readonly telemetry = input<unknown>(null);
    readonly isRunningSpeedtest = input<boolean>(false);
    readonly speedtestMessage = input<string | null>(null);
    readonly speedtestRequested = output<void>();
}

/** Stands in for the Content tab. */
@Component({ selector: 'app-license-content', template: '' })
class ContentStubComponent {
    readonly licenseId = input<string>('');
}

/** Stands in for the empty state an unpaired license shows. */
@Component({ selector: 'app-unpaired-license-empty-state', template: '' })
class UnpairedStubComponent {
    readonly pairDevice = output<void>();
}

describe('SingleLicenseComponent', () => {
    let fixture: ComponentFixture<SingleLicenseComponent>;
    let licensesService: MockedObject<LicensesService>;
    let playerEvents: MockedObject<PlayerEventsSocketService>;

    /** The page's query params; a test pushes a map to open the page on a tab. */
    let queryParams$: BehaviorSubject<ParamMap>;

    /**
     * Builds the page for `/licenses/license-1`. By default the template is swapped for an empty
     * one: those specs cover what the page fetches on load and hands down. With `renderTemplate`
     * the real template renders, with the tab bar and the tabs replaced by stubs.
     */
    const createPage = async (renderTemplate = false): Promise<void> => {
        await TestBed.configureTestingModule({
            imports: [SingleLicenseComponent],
            providers: [
                provideZonelessChangeDetection(),
                {
                    provide: ActivatedRoute,
                    useValue: {
                        snapshot: { paramMap: convertToParamMap({ id: 'license-1' }) },
                        queryParamMap: queryParams$,
                    },
                },
                { provide: LicensesService, useValue: licensesService },
                { provide: PlayerEventsSocketService, useValue: playerEvents },
                { provide: SocketService, useValue: {} },
                { provide: DealerService, useValue: {} },
                { provide: TimezoneService, useValue: {} },
            ],
        })
            .overrideComponent(
                SingleLicenseComponent,
                renderTemplate
                    ? {
                          set: {
                              imports: [
                                  TabsStubComponent,
                                  DetailsStubComponent,
                                  ContentStubComponent,
                                  UnpairedStubComponent,
                              ],
                              schemas: [NO_ERRORS_SCHEMA],
                          },
                      }
                    : { set: { template: '', imports: [] } },
            )
            .compileComponents();

        fixture = TestBed.createComponent(SingleLicenseComponent);
        await fixture.whenStable();
    };

    beforeEach(() => {
        queryParams$ = new BehaviorSubject<ParamMap>(convertToParamMap({}));
        licensesService = {
            getLicenseById: vi.fn().mockName('LicensesService.getLicenseById'),
            getTelemetry: vi.fn().mockName('LicensesService.getTelemetry'),
            sendDeviceControlCommand: vi.fn().mockName('LicensesService.sendDeviceControlCommand'),
            clearCache: vi.fn().mockName('LicensesService.clearCache'),
            triggerGatherTelemetry: vi.fn().mockName('LicensesService.triggerGatherTelemetry'),
        } as unknown as MockedObject<LicensesService>;
        licensesService.getLicenseById.mockReturnValue(NEVER);
        licensesService.getTelemetry.mockReturnValue(of(TELEMETRY));

        playerEvents = {
            connect: vi.fn().mockName('PlayerEventsSocketService.connect'),
            subscribeToLicense: vi.fn().mockName('PlayerEventsSocketService.subscribeToLicense'),
            waitForOutcome: vi.fn().mockName('PlayerEventsSocketService.waitForOutcome'),
        } as unknown as MockedObject<PlayerEventsSocketService>;
    });

    it('reads the device telemetry for the license in the URL on page load', async () => {
        await createPage();

        expect(licensesService.getTelemetry).toHaveBeenCalledTimes(1);

        expect(licensesService.getTelemetry).toHaveBeenCalledWith('license-1');
    });

    it('hands the reading to the Details tab', async () => {
        await createPage();

        expect(fixture.componentInstance.telemetry()).toEqual(TELEMETRY);
    });

    it('leaves the Details tab on the saved values when the reading fails', async () => {
        licensesService.getTelemetry.mockReturnValue(throwError(() => new Error('offline')));

        await createPage();

        expect(fixture.componentInstance.telemetry()).toBeNull();
    });

    describe('Run Speedtest', () => {
        const FRESH: ApiDeviceTelemetry = {
            ...TELEMETRY,
            speedtest: {
                downloadMbps: 94.2,
                uploadMbps: 41.7,
                pingMs: 12.3,
                reportedAt: '2026-11-23T08:15:02Z',
            },
        };
        const finished = { successCount: 1, failedCount: 0, timedOut: false };

        beforeEach(() => {
            licensesService.triggerGatherTelemetry.mockReturnValue(
                of({ reqId: 'req-1', message: 'ok' }),
            );
            playerEvents.waitForOutcome.mockReturnValue(of(finished));
        });

        it('waits for the device to finish, then hands down the fresh reading', async () => {
            await createPage();
            licensesService.getTelemetry.mockReturnValue(of(FRESH));

            fixture.componentInstance.runSpeedtest();

            expect(licensesService.triggerGatherTelemetry).toHaveBeenCalledWith('license-1');
            expect(playerEvents.waitForOutcome).toHaveBeenCalledWith('req-1', 1);
            expect(fixture.componentInstance.telemetry()).toEqual(FRESH);
            expect(fixture.componentInstance.speedtestMessage()).toBeNull();
            expect(fixture.componentInstance.isRunningSpeedtest()).toBe(false);
        });

        it('shows the last result with a note, without waiting, inside the cooldown', async () => {
            await createPage();
            licensesService.triggerGatherTelemetry.mockReturnValue(
                of({ reqId: 'req-0', message: 'ok', cooledDown: true }),
            );
            licensesService.getTelemetry.mockReturnValue(of(FRESH));

            fixture.componentInstance.runSpeedtest();

            expect(playerEvents.waitForOutcome).not.toHaveBeenCalled();
            expect(fixture.componentInstance.telemetry()).toEqual(FRESH);
            expect(fixture.componentInstance.speedtestMessage()).toBe(
                SPEEDTEST_RESULT_MESSAGES.cooledDown,
            );
        });

        it('keeps the button spinning while the device is still running', async () => {
            await createPage();
            playerEvents.waitForOutcome.mockReturnValue(NEVER);

            fixture.componentInstance.runSpeedtest();

            expect(fixture.componentInstance.isRunningSpeedtest()).toBe(true);
        });

        it('ignores a second click while one is running', async () => {
            await createPage();
            playerEvents.waitForOutcome.mockReturnValue(NEVER);

            fixture.componentInstance.runSpeedtest();
            fixture.componentInstance.runSpeedtest();

            expect(licensesService.triggerGatherTelemetry).toHaveBeenCalledTimes(1);
        });

        it.each([
            ['times out', { successCount: 0, failedCount: 0, timedOut: true }],
            ['reports a failure', { successCount: 0, failedCount: 1, timedOut: false }],
        ])(
            'shows a retry note and keeps the old reading when the device %s',
            async (_name, outcome) => {
                await createPage();
                playerEvents.waitForOutcome.mockReturnValue(of(outcome));
                licensesService.getTelemetry.mockClear();

                fixture.componentInstance.runSpeedtest();

                expect(licensesService.getTelemetry).not.toHaveBeenCalled();
                expect(fixture.componentInstance.telemetry()).toEqual(TELEMETRY);
                expect(fixture.componentInstance.speedtestMessage()).toBe(
                    SPEEDTEST_RESULT_MESSAGES.noReading,
                );
                expect(fixture.componentInstance.isRunningSpeedtest()).toBe(false);
            },
        );

        it.each([
            [400, SPEEDTEST_RESULT_MESSAGES.unsupported],
            [403, SPEEDTEST_RESULT_MESSAGES.forbidden],
            [404, SPEEDTEST_RESULT_MESSAGES.notRegistered],
            [500, SPEEDTEST_RESULT_MESSAGES.failed],
        ])('shows the matching note when the trigger fails with %s', async (status, message) => {
            await createPage();
            licensesService.triggerGatherTelemetry.mockReturnValue(
                throwError(() => new HttpErrorResponse({ status })),
            );

            fixture.componentInstance.runSpeedtest();

            expect(fixture.componentInstance.speedtestMessage()).toBe(message);
            expect(fixture.componentInstance.isRunningSpeedtest()).toBe(false);
        });

        it('[NTV-521 E2] does nothing when there is no license id', async () => {
            await createPage();
            fixture.componentInstance.licenseId.set('');

            fixture.componentInstance.runSpeedtest();

            expect(licensesService.triggerGatherTelemetry).not.toHaveBeenCalled();
            expect(fixture.componentInstance.isRunningSpeedtest()).toBe(false);
        });

        it('[NTV-521 E3] shows the generic note and keeps the old reading when the fresh reading fails to load', async () => {
            await createPage();
            licensesService.getTelemetry.mockReturnValue(
                throwError(() => new HttpErrorResponse({ status: 500 })),
            );

            fixture.componentInstance.runSpeedtest();

            expect(playerEvents.waitForOutcome).toHaveBeenCalledWith('req-1', 1);
            expect(fixture.componentInstance.telemetry()).toEqual(TELEMETRY);
            expect(fixture.componentInstance.speedtestMessage()).toBe(
                SPEEDTEST_RESULT_MESSAGES.failed,
            );
            expect(fixture.componentInstance.isRunningSpeedtest()).toBe(false);
        });

        it('clears the previous note when a new run starts', async () => {
            await createPage();
            fixture.componentInstance.speedtestMessage.set('old note');
            playerEvents.waitForOutcome.mockReturnValue(NEVER);

            fixture.componentInstance.runSpeedtest();

            expect(fixture.componentInstance.speedtestMessage()).toBeNull();
        });
    });

    describe('tabs', () => {
        const host = (): HTMLElement => fixture.nativeElement as HTMLElement;
        const has = (selector: string): boolean => !!host().querySelector(selector);

        /** Builds the page for a license with, or without, a paired device. */
        const createPageFor = async (serialKey: string): Promise<void> => {
            licensesService.getLicenseById.mockReturnValue(
                of({ alias: 'Lobby', deviceInfo: { serialKey } } as unknown as ApiLicense),
            );
            await createPage(true);
        };

        it('shows the tabs, and the Details tab, for a paired license', async () => {
            await createPageFor('SN-1');

            expect(has('ntv-tabs')).toBe(true);
            expect(has('app-details-concept')).toBe(true);
            expect(has('app-unpaired-license-empty-state')).toBe(false);
        });

        it('shows the Content tab once it is picked', async () => {
            await createPageFor('SN-1');

            fixture.componentInstance.onTabChange(1);
            await fixture.whenStable();

            expect(has('app-license-content')).toBe(true);
            expect(has('app-details-concept')).toBe(false);
        });

        it('shows the unpaired empty state inside the Details tab, with the tabs kept, for an unpaired license', async () => {
            await createPageFor('');

            expect(has('app-unpaired-license-empty-state')).toBe(true);
            expect(has('[data-testid="single-license-unpaired"]')).toBe(true);
            expect(has('ntv-tabs')).toBe(true);
            expect(has('app-details-concept')).toBe(false);
        });

        it('keeps the tabs, without their content, while the license is still loading', async () => {
            await createPage(true);

            expect(has('ntv-tabs')).toBe(true);
            expect(has('app-unpaired-license-empty-state')).toBe(false);
            expect(has('app-details-concept')).toBe(false);
        });
    });
    describe('Unlink Device', () => {
        it('unlinks the device, clears the cached license and shows the unlinked state', async () => {
            licensesService.sendDeviceControlCommand.mockReturnValue(
                of({ message: 'License license-1 unlinked successfully' }),
            );
            await createPage();
            fixture.componentInstance['hasSerialKey'].set(true);

            fixture.componentInstance.onActionClick('unlink-license');
            fixture.componentInstance.onConfirmAction();

            expect(licensesService.sendDeviceControlCommand).toHaveBeenCalledWith('unlinkLicense', [
                'license-1',
            ]);
            expect(licensesService.clearCache).toHaveBeenCalledWith('license-1');
            expect(fixture.componentInstance['hasSerialKey']()).toBe(false);
            expect(fixture.componentInstance.completedAction()).toBe('unlink-license');
            expect(fixture.componentInstance.actionFailed()).toBe(false);
        });

        it('reports a failed unlink and keeps the device linked', async () => {
            licensesService.sendDeviceControlCommand.mockReturnValue(
                throwError(() => new Error('forbidden')),
            );
            await createPage();
            fixture.componentInstance['hasSerialKey'].set(true);

            fixture.componentInstance.onActionClick('unlink-license');
            fixture.componentInstance.onConfirmAction();

            expect(fixture.componentInstance.actionFailed()).toBe(true);
            expect(fixture.componentInstance.completedAction()).toBe('unlink-license');
            expect(fixture.componentInstance.pendingAction()).toBeNull();
            expect(fixture.componentInstance['hasSerialKey']()).toBe(true);
        });
    });

    describe('Take Actions', () => {
        const host = (): HTMLElement => fixture.nativeElement as HTMLElement;

        /** Builds the rendered page for a license with, or without, a paired device. */
        const createRenderedPageFor = async (serialKey: string): Promise<void> => {
            licensesService.getLicenseById.mockReturnValue(
                of({ alias: 'Lobby', deviceInfo: { serialKey } } as unknown as ApiLicense),
            );
            await createPage(true);
        };

        /** Labels of the items in the Take Actions dropdown. */
        const actionLabels = (): string[] =>
            Array.from(host().querySelectorAll('[data-testid="popover-item"]')).map(
                (item) => item.textContent?.trim() ?? '',
            );

        /** Builds the page with a paired device, ready to pick an action. */
        const createPairedPage = async (): Promise<void> => {
            await createPage();
            fixture.componentInstance['hasSerialKey'].set(true);
        };

        it('[NTV-462 AC1] shows an enabled Take Actions button for a paired license', async () => {
            await createRenderedPageFor('SN-1');

            const button = host().querySelector('[data-testid="btn-action"]');
            expect(button?.textContent).toContain('Take Actions');
            expect(
                (button?.closest('ntv-button') as unknown as { disabled: boolean }).disabled,
            ).toBe(false);
        });

        it('[NTV-462 AC1] disables the Take Actions button for an unpaired license', async () => {
            await createRenderedPageFor('');

            const button = host().querySelector('[data-testid="btn-action"]');
            expect(
                (button?.closest('ntv-button') as unknown as { disabled: boolean }).disabled,
            ).toBe(true);
        });

        it('[NTV-462 AC2] lists Check Status and Reboot Pi in the Take Actions dropdown', async () => {
            await createRenderedPageFor('SN-1');

            expect(actionLabels()).toContain('Check Status');
            expect(actionLabels()).toContain('Reboot Pi (Device)');
        });

        it('[NTV-462 AC2.1.3] does not list Reboot Player (Software) in the dropdown', async () => {
            await createRenderedPageFor('SN-1');

            expect(actionLabels().some((label) => label.includes('Reboot Player'))).toBe(false);
        });

        it('[NTV-462 AC2.1.1] Check Status fetches the device status and updates the Details data', async () => {
            const fresh: ApiDeviceTelemetry = { ...TELEMETRY, piStatus: 'Offline' };
            licensesService.triggerGatherTelemetry = vi
                .fn()
                .mockReturnValue(of({ reqId: 'req-1', message: 'ok' }));
            playerEvents.waitForOutcome = vi
                .fn()
                .mockReturnValue(of({ successCount: 1, failedCount: 0, timedOut: false }));
            await createPairedPage();
            licensesService.getTelemetry.mockReturnValue(of(fresh));

            fixture.componentInstance.onActionClick('check-status');
            fixture.componentInstance.onConfirmAction();

            expect(licensesService.triggerGatherTelemetry).toHaveBeenCalledWith('license-1');
            expect(playerEvents.waitForOutcome).toHaveBeenCalledWith('req-1', 1);
            expect(fixture.componentInstance.telemetry()).toEqual(fresh);
            expect(fixture.componentInstance.completedAction()).toBe('check-status');
            expect(fixture.componentInstance.actionFailed()).toBe(false);
            expect(fixture.componentInstance.actionSuccessTitle()).toBe('Status Updated');
        });

        it('[NTV-521 E1] Check Status inside the cooldown shows the saved reading with a cooldown note, without waiting', async () => {
            const saved: ApiDeviceTelemetry = { ...TELEMETRY, piStatus: 'Offline' };
            licensesService.triggerGatherTelemetry = vi
                .fn()
                .mockReturnValue(of({ reqId: 'req-0', message: 'ok', cooledDown: true }));
            playerEvents.waitForOutcome = vi.fn();
            await createPairedPage();
            licensesService.getTelemetry.mockReturnValue(of(saved));

            fixture.componentInstance.onActionClick('check-status');
            fixture.componentInstance.onConfirmAction();

            expect(playerEvents.waitForOutcome).not.toHaveBeenCalled();
            expect(fixture.componentInstance.telemetry()).toEqual(saved);
            expect(fixture.componentInstance.completedAction()).toBe('check-status');
            expect(fixture.componentInstance.actionFailed()).toBe(false);
            expect(fixture.componentInstance.actionSuccessMessage()).toBe(
                CHECK_STATUS_RESULT_MESSAGES.cooledDown,
            );
        });

        it('[NTV-462 AC2.1.1] Check Status reports a failure and keeps the old data when no status comes back', async () => {
            licensesService.triggerGatherTelemetry = vi
                .fn()
                .mockReturnValue(of({ reqId: 'req-1', message: 'ok' }));
            playerEvents.waitForOutcome = vi
                .fn()
                .mockReturnValue(of({ successCount: 0, failedCount: 0, timedOut: true }));
            await createPairedPage();

            fixture.componentInstance.onActionClick('check-status');
            fixture.componentInstance.onConfirmAction();

            expect(fixture.componentInstance.telemetry()).toEqual(TELEMETRY);
            expect(fixture.componentInstance.actionFailed()).toBe(true);
            expect(fixture.componentInstance.actionSuccessTitle()).toBe('Command Failed');
            expect(fixture.componentInstance.actionSuccessMessage()).toBe(
                'No status was reported for this device, so nothing was updated.',
            );
        });

        it('[NTV-462 AC2.1.4] Reboot Pi sends the reboot command for this license', async () => {
            licensesService.sendDeviceControlCommand.mockReturnValue(of({ message: 'ok' }));
            await createPairedPage();

            fixture.componentInstance.onActionClick('reboot-pi');
            fixture.componentInstance.onConfirmAction();

            expect(licensesService.sendDeviceControlCommand).toHaveBeenCalledWith('reboot', [
                'license-1',
            ]);
            expect(fixture.componentInstance.completedAction()).toBe('reboot-pi');
            expect(fixture.componentInstance.actionFailed()).toBe(false);
            expect(fixture.componentInstance.actionSuccessTitle()).toBe('Pi Reboot Initiated');
        });

        it('[NTV-462 E1] Reboot Pi success keeps the device linked and the cache intact', async () => {
            licensesService.sendDeviceControlCommand.mockReturnValue(of({ message: 'ok' }));
            await createPairedPage();

            fixture.componentInstance.onActionClick('reboot-pi');
            fixture.componentInstance.onConfirmAction();

            expect(licensesService.clearCache).not.toHaveBeenCalled();
            expect(fixture.componentInstance['hasSerialKey']()).toBe(true);
        });

        it('[NTV-462 E2] shows the unlink confirmation title and warning', async () => {
            await createPairedPage();

            fixture.componentInstance.onActionClick('unlink-license');

            expect(fixture.componentInstance.actionModalTitle()).toBe('Unlink Device');
            expect(fixture.componentInstance.actionModalMessage()).toBe(
                'Are you sure you want to unlink the device from this license? The device will stop pulling content until it is linked again.',
            );
        });

        it('[NTV-462 E3] shows the unlink success title and message', async () => {
            licensesService.sendDeviceControlCommand.mockReturnValue(of({ message: 'ok' }));
            await createPairedPage();

            fixture.componentInstance.onActionClick('unlink-license');
            fixture.componentInstance.onConfirmAction();

            expect(fixture.componentInstance.actionSuccessTitle()).toBe('Device Unlinked');
            expect(fixture.componentInstance.actionSuccessMessage()).toBe(
                'The device has been unlinked from this license.',
            );
        });

        it('[NTV-462 E4] shows "Command Failed" when the unlink fails', async () => {
            licensesService.sendDeviceControlCommand.mockReturnValue(
                throwError(() => new Error('forbidden')),
            );
            await createPairedPage();

            fixture.componentInstance.onActionClick('unlink-license');
            fixture.componentInstance.onConfirmAction();

            expect(fixture.componentInstance.actionSuccessTitle()).toBe('Command Failed');
        });

        it('[NTV-462 E5] ignores an unlink click while no device is paired', async () => {
            await createPage();

            fixture.componentInstance.onActionClick('unlink-license');
            fixture.componentInstance.onConfirmAction();

            expect(fixture.componentInstance.pendingAction()).toBeNull();
            expect(licensesService.sendDeviceControlCommand).not.toHaveBeenCalled();
        });
    });
    describe('tab in the URL', () => {
        let navigate: ReturnType<typeof vi.spyOn>;

        const openWith = async (tab: string | null): Promise<void> => {
            queryParams$.next(convertToParamMap(tab === null ? {} : { tab }));
            await createPage();
            navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
        };

        it('[NTV-562 E11] opens the Content tab from ?tab=content', async () => {
            await openWith('content');

            expect(fixture.componentInstance.activeTab()).toBe(1);
        });

        it('[NTV-562 E11] falls back to Details for an unknown tab', async () => {
            await openWith('nope');

            expect(fixture.componentInstance.activeTab()).toBe(0);
        });

        it('[NTV-562 E11] writes the picked tab to the URL', async () => {
            await openWith(null);

            fixture.componentInstance.onTabChange(2);

            expect(navigate).toHaveBeenCalledWith(
                [],
                expect.objectContaining({
                    queryParams: { tab: 'activity-logs' },
                    queryParamsHandling: 'merge',
                    replaceUrl: true,
                }),
            );
        });

        it('[NTV-562 E11] drops the tab param for Details, the default tab', async () => {
            await openWith('content');

            fixture.componentInstance.onTabChange(0);

            expect(navigate).toHaveBeenLastCalledWith(
                [],
                expect.objectContaining({ queryParams: { tab: null } }),
            );
        });
    });
});
