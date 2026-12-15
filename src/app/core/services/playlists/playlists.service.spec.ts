/** Angular Imports */
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';

/** Local Imports */
import { PlaylistsService } from './playlists.service';

describe('PlaylistsService', () => {
    let service: PlaylistsService;
    let httpMock: HttpTestingController;

    beforeEach(() => {
        TestBed.configureTestingModule({
            providers: [provideHttpClient(), provideHttpClientTesting()],
        });
        service = TestBed.inject(PlaylistsService);
        httpMock = TestBed.inject(HttpTestingController);
    });

    afterEach(() => httpMock.verify());

    it('should be created', () => {
        expect(service).toBeTruthy();
    });

    describe('assignLicensesToPlaylist', () => {
        it('[NTV-693 E10] posts the license ids to the playlist license endpoint', () => {
            let response: unknown;
            service
                .assignLicensesToPlaylist('playlist-1', { licenseIds: ['license-a', 'license-b'] })
                .subscribe((value) => (response = value));

            const req = httpMock.expectOne('/api/playlists/playlist-1/license');
            expect(req.request.method).toBe('POST');
            expect(req.request.body).toEqual({ licenseIds: ['license-a', 'license-b'] });
            req.flush({ data: { message: 'Licenses assigned' } });

            expect(response).toEqual({ data: { message: 'Licenses assigned' } });
        });
    });
    describe('getPlaylistContents cache', () => {
        const url = '/api/playlists/playlist-1/contents';
        const read = (): void => {
            service.getPlaylistContents('playlist-1', { page: 1, limit: 20 }).subscribe();
        };

        it('[NTV-562 E10] serves a repeat read of the same page from the cache', () => {
            read();
            httpMock.expectOne((req) => req.url === url).flush({ data: {} });

            read();
            httpMock.expectNone((req) => req.url === url);
        });

        it('[NTV-562 E10] reads the contents again after a successful write', () => {
            read();
            httpMock.expectOne((req) => req.url === url).flush({ data: {} });

            service.deletePlaylistContent('pc-1').subscribe();
            httpMock.expectOne((req) => req.method === 'DELETE').flush({ message: 'deleted' });

            read();
            httpMock.expectOne((req) => req.url === url).flush({ data: {} });
        });

        it('[NTV-562 E10] keeps the cache when a write fails', () => {
            read();
            httpMock.expectOne((req) => req.url === url).flush({ data: {} });

            service.deletePlaylistContent('pc-1').subscribe({ error: () => undefined });
            httpMock
                .expectOne((req) => req.method === 'DELETE')
                .flush('nope', { status: 500, statusText: 'Server Error' });

            read();
            httpMock.expectNone((req) => req.url === url);
        });
    });
});
