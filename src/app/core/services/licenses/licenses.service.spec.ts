/** Angular Imports */
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';

/** Local Imports */
import { ApiDeviceTelemetry } from './licenses.interfaces';
import { LicensesService } from './licenses.service';

describe('LicensesService', () => {
    let service: LicensesService;
    let httpMock: HttpTestingController;

    beforeEach(() => {
        TestBed.configureTestingModule({
            providers: [
                provideZonelessChangeDetection(),
                provideHttpClient(),
                provideHttpClientTesting(),
            ],
        });
        service = TestBed.inject(LicensesService);
        httpMock = TestBed.inject(HttpTestingController);
    });

    afterEach(() => httpMock.verify());

    it('should be created', () => {
        expect(service).toBeTruthy();
    });

    describe('linkLicenseToDevice', () => {
        it('posts the pairing code to /api/licenses/{licenseId}/link', () => {
            let ack: unknown;
            service
                .linkLicenseToDevice('license-1', { code: 'DJ8BWB' })
                .subscribe((res) => (ack = res));

            const request = httpMock.expectOne('/api/licenses/license-1/link');
            expect(request.request.method).toBe('POST');
            expect(request.request.body).toEqual({ code: 'DJ8BWB' });

            request.flush({ status: 'ok' });
            expect(ack).toEqual({ status: 'ok' });
        });

        it('no longer calls the removed assign-by-code endpoint', () => {
            service.linkLicenseToDevice('license-1', { code: 'DJ8BWB' }).subscribe();

            httpMock.expectNone('/api/licenses/assign-by-code');
            httpMock.expectOne('/api/licenses/license-1/link').flush(null);
        });
    });

    describe('getTelemetry', () => {
        it('posts a getTelemetry event for the license to /api/device-control', () => {
            service.getTelemetry('license-1').subscribe();

            const request = httpMock.expectOne('/api/device-control');
            expect(request.request.method).toBe('POST');
            expect(request.request.body).toEqual({
                eventKey: 'getTelemetry',
                licenseIds: ['license-1'],
            });
            request.flush({ data: {} });
        });

        it('unwraps the reading from the response envelope', () => {
            const reading = {
                serial: 'SN-1',
                piStatus: 'Online',
                lastBootAt: '2026-10-27T01:00:00Z',
                lastDisconnectAt: '2026-10-26T23:00:00Z',
                lastUpdatedAt: '2026-10-27T01:05:00Z',
            } as ApiDeviceTelemetry;
            let result: ApiDeviceTelemetry | undefined;

            service.getTelemetry('license-1').subscribe((value) => (result = value));
            httpMock.expectOne('/api/device-control').flush({ data: reading });

            expect(result).toEqual(reading);
        });
    });
    describe('getContentStats', () => {
        const STATS = { totalAssets: 3, totalDurationSeconds: 30, categories: [] };

        it('[NTV-562 E8] reads the whole license stats with no playlistId', () => {
            let stats: unknown;
            service.getContentStats('license-1').subscribe((value) => (stats = value));

            const request = httpMock.expectOne(
                (req) => req.url === '/api/licenses/license-1/contents/stats',
            );
            expect(request.request.method).toBe('GET');
            expect(request.request.params.has('playlistId')).toBe(false);
            request.flush({ data: STATS });

            expect(stats).toEqual(STATS);
        });

        it('[NTV-562 E8] narrows the stats to the given playlist', () => {
            service.getContentStats('license-1', 'playlist-b').subscribe();

            const request = httpMock.expectOne(
                (req) => req.url === '/api/licenses/license-1/contents/stats',
            );
            expect(request.request.params.get('playlistId')).toBe('playlist-b');
            request.flush({ data: STATS });
        });

        it('[NTV-562 E8] caches the stats per license and playlist', () => {
            service.getContentStats('license-1', 'playlist-b').subscribe();
            httpMock
                .expectOne((req) => req.url === '/api/licenses/license-1/contents/stats')
                .flush({ data: STATS });

            service.getContentStats('license-1', 'playlist-b').subscribe();
            httpMock.expectNone((req) => req.url === '/api/licenses/license-1/contents/stats');

            service.getContentStats('license-1').subscribe();
            httpMock
                .expectOne((req) => req.url === '/api/licenses/license-1/contents/stats')
                .flush({ data: STATS });
        });
    });

    describe('getPlaylistScreensByLicenseId', () => {
        it('[NTV-562 E9] reads the screens once and serves the next call from the cache', () => {
            let first: unknown;
            let second: unknown;
            service.getPlaylistScreensByLicenseId('license-1').subscribe((v) => (first = v));
            httpMock
                .expectOne('/api/licenses/license-1/screens')
                .flush({ data: { screenTemplate: 'Two Zone' } });

            service.getPlaylistScreensByLicenseId('license-1').subscribe((v) => (second = v));
            httpMock.expectNone('/api/licenses/license-1/screens');

            expect(second).toEqual(first);
        });
    });

    describe('triggerGatherTelemetry', () => {
        it('[NTV-521 E4] posts a gatherTelemetry event and unwraps the receipt, cooldown flag included', () => {
            let ack: unknown;
            service.triggerGatherTelemetry('license-1').subscribe((value) => (ack = value));

            const request = httpMock.expectOne('/api/device-control');
            expect(request.request.method).toBe('POST');
            expect(request.request.body).toEqual({
                eventKey: 'gatherTelemetry',
                licenseIds: ['license-1'],
            });
            request.flush({ data: { reqId: 'req-0', message: 'ok', cooledDown: true } });

            expect(ack).toEqual({ reqId: 'req-0', message: 'ok', cooledDown: true });
        });
    });
});
