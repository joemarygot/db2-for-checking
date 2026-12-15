import type { MockedObject } from 'vitest';
/** Angular Imports */
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';

/** Third Party Imports */
import { firstValueFrom, of } from 'rxjs';

/** Local Imports */
import { DeviceControlService } from '../../device-control/device-control.service';
import { PlayerEventsSocketService } from '../../player-events/player-events-socket.service';
import { PlaylistScreensService } from './playlist-screens.service';

describe('PlaylistScreensService', () => {
    let service: PlaylistScreensService;
    let deviceControl: MockedObject<DeviceControlService>;
    let playerEvents: MockedObject<PlayerEventsSocketService>;

    beforeEach(() => {
        deviceControl = {
            trigger: vi.fn().mockName('DeviceControlService.trigger'),
        } as unknown as MockedObject<DeviceControlService>;
        playerEvents = {
            subscribeToLicense: vi.fn().mockName('PlayerEventsSocketService.subscribeToLicense'),
            waitForOutcome: vi.fn().mockName('PlayerEventsSocketService.waitForOutcome'),
        } as unknown as MockedObject<PlayerEventsSocketService>;

        TestBed.configureTestingModule({
            providers: [
                provideZonelessChangeDetection(),
                provideHttpClient(),
                provideHttpClientTesting(),
                { provide: DeviceControlService, useValue: deviceControl },
                { provide: PlayerEventsSocketService, useValue: playerEvents },
            ],
        });
        service = TestBed.inject(PlaylistScreensService);
    });

    describe('pushContentUpdate', () => {
        it('resolves without dispatching when there are no licenses', async () => {
            const result = await firstValueFrom(service.pushContentUpdate([]));

            expect(deviceControl.trigger).not.toHaveBeenCalled();
            expect(result.licenseCount).toBe(0);
        });

        it('sends updateContent and waits on the dispatched licenses only', async () => {
            deviceControl.trigger.mockReturnValue(
                of({
                    ack: { reqId: 'req-1', message: 'ok' },
                    skipped: [{ licenseId: 'l-2', reason: 'unsupported' }],
                }),
            );
            playerEvents.waitForOutcome.mockReturnValue(
                of({ successCount: 1, failedCount: 0, timedOut: false }),
            );

            const result = await firstValueFrom(service.pushContentUpdate(['l-1', 'l-2']));

            expect(playerEvents.subscribeToLicense).toHaveBeenCalledWith('l-1');
            expect(playerEvents.subscribeToLicense).toHaveBeenCalledWith('l-2');
            expect(deviceControl.trigger).toHaveBeenCalledWith('updateContent', ['l-1', 'l-2'], {
                forceFull: false,
            });
            expect(playerEvents.waitForOutcome).toHaveBeenCalledWith('req-1', 1);
            expect(result.licenseCount).toBe(1);
            expect(result.reqId).toBe('req-1');
        });

        it('does not bump the playlist push version', async () => {
            deviceControl.trigger.mockReturnValue(of({ skipped: [] }));

            await firstValueFrom(service.pushContentUpdate(['l-1']));

            expect(service.pushVersion()).toBe(0);
        });
    });

    describe('pushUpdates', () => {
        it('pushes to the given licenses and bumps the push version', async () => {
            deviceControl.trigger.mockReturnValue(of({ skipped: [] }));

            await firstValueFrom(
                service.pushUpdates({ playlistId: 'p-1', licenseIds: ['l-1'], licenseCount: 1 }),
            );

            expect(deviceControl.trigger).toHaveBeenCalledWith('updateContent', ['l-1'], {
                forceFull: false,
            });
            expect(service.pushVersion()).toBe(1);
        });
    });

    describe('startPushUpdates', () => {
        it('dispatches updateContent and returns without waiting on the devices', async () => {
            deviceControl.trigger.mockReturnValue(
                of({
                    ack: { reqId: 'req-1', message: 'ok' },
                    skipped: [{ licenseId: 'l-2', reason: 'unsupported' }],
                }),
            );

            const result = await firstValueFrom(
                service.startPushUpdates({
                    playlistId: 'p-1',
                    licenseIds: ['l-1', 'l-2'],
                    licenseCount: 2,
                }),
            );

            expect(playerEvents.subscribeToLicense).toHaveBeenCalledWith('l-1');
            expect(deviceControl.trigger).toHaveBeenCalledWith('updateContent', ['l-1', 'l-2'], {
                forceFull: false,
            });
            expect(playerEvents.waitForOutcome).not.toHaveBeenCalled();
            expect(result.licenseCount).toBe(1);
            expect(result.reqId).toBe('req-1');
            expect(service.pushVersion()).toBe(1);
        });

        it('dispatches nothing when there are no licenses', async () => {
            const result = await firstValueFrom(
                service.startPushUpdates({ playlistId: 'p-1', licenseIds: [], licenseCount: 0 }),
            );

            expect(deviceControl.trigger).not.toHaveBeenCalled();
            expect(result.licenseCount).toBe(0);
        });
    });

    describe('push status', () => {
        const status = { playlistId: 'p-1', lastPushedAt: null, hosts: [] };

        it('reads the latest push of a playlist', async () => {
            const http = TestBed.inject(HttpTestingController);

            const pending = firstValueFrom(service.getPushStatus('p-1'));
            const request = http.expectOne('/api/playlists/p-1/push-status');
            expect(request.request.method).toBe('GET');
            request.flush({ data: status });

            expect(await pending).toEqual(status);
            http.verify();
        });

        it('retries the given licenses', async () => {
            const http = TestBed.inject(HttpTestingController);

            const pending = firstValueFrom(service.retryPush('p-1', { licenseIds: ['l-1'] }));
            const request = http.expectOne('/api/playlists/p-1/push-status/retry');
            expect(request.request.method).toBe('POST');
            expect(request.request.body).toEqual({ licenseIds: ['l-1'] });
            request.flush({ data: status });

            expect(await pending).toEqual(status);
            http.verify();
        });
    });
});
