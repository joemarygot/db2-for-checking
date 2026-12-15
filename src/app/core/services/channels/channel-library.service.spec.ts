import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';

import { ApiChannelContentReport } from './channel-library.interfaces';
import { ChannelLibraryService } from './channel-library.service';

describe('ChannelLibraryService', () => {
    let service: ChannelLibraryService;
    let httpMock: HttpTestingController;

    beforeEach(() => {
        TestBed.configureTestingModule({
            providers: [
                provideZonelessChangeDetection(),
                provideHttpClient(),
                provideHttpClientTesting(),
            ],
        });
        service = TestBed.inject(ChannelLibraryService);
        httpMock = TestBed.inject(HttpTestingController);
    });

    afterEach(() => httpMock.verify());

    describe('getContentReports', () => {
        const window = { startDate: '2025-10-06', endDate: '2025-10-16' };
        const row: ApiChannelContentReport = {
            channelName: 'Beyond the Blue',
            playlistName: 'Morning Lobby Rotation',
            blockName: 'Space Block',
            totalPlay: 0,
            ...window,
        };

        it('asks for the content’s reports over the window, and nothing else', () => {
            service.getContentReports('content-1', window).subscribe();

            const request = httpMock.expectOne(
                (req) => req.url === '/api/channel-library/content-1/reports',
            );
            expect(request.request.method).toBe('GET');
            expect(request.request.params.keys().sort()).toEqual(['endDate', 'startDate']);
            expect(request.request.params.get('startDate')).toBe('2025-10-06');
            expect(request.request.params.get('endDate')).toBe('2025-10-16');
            request.flush([]);
        });

        it('returns a bare array as it is', () => {
            let rows: ApiChannelContentReport[] | undefined;
            service.getContentReports('content-1', window).subscribe((res) => (rows = res));

            httpMock.expectOne((req) => req.url.endsWith('/reports')).flush([row]);

            expect(rows).toEqual([row]);
        });

        it('unwraps a `data` envelope', () => {
            let rows: ApiChannelContentReport[] | undefined;
            service.getContentReports('content-1', window).subscribe((res) => (rows = res));

            httpMock.expectOne((req) => req.url.endsWith('/reports')).flush({ data: [row] });

            expect(rows).toEqual([row]);
        });

        it('[NTV-312 E1] returns an empty array when the endpoint answers with no body', () => {
            let rows: ApiChannelContentReport[] | undefined;
            service.getContentReports('content-1', window).subscribe((res) => (rows = res));

            httpMock.expectOne((req) => req.url.endsWith('/reports')).flush(null);

            expect(rows).toEqual([]);
        });

        it('asks again on every call, with nothing cached', () => {
            service.getContentReports('content-1', window).subscribe();
            httpMock.expectOne((req) => req.url.endsWith('/reports')).flush([]);

            service.getContentReports('content-1', window).subscribe();
            httpMock.expectOne((req) => req.url.endsWith('/reports')).flush([]);
        });
    });
});
