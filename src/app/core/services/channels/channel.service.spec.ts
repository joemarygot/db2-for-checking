/** Angular Imports */
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';

/** Local Imports */
import { ChannelService } from './channel.service';

describe('ChannelService', () => {
    let service: ChannelService;
    let httpMock: HttpTestingController;

    beforeEach(() => {
        TestBed.configureTestingModule({
            providers: [
                provideZonelessChangeDetection(),
                provideHttpClient(),
                provideHttpClientTesting(),
            ],
        });
        service = TestBed.inject(ChannelService);
        httpMock = TestBed.inject(HttpTestingController);
    });

    afterEach(() => httpMock.verify());

    describe('updateChannelContentDuration', () => {
        it('[E1] sends PATCH /api/channel-contents/:channelId/:contentId with the new duration', () => {
            let done = false;
            service
                .updateChannelContentDuration('channel-1', 'content-9', 15)
                .subscribe({ complete: () => (done = true) });

            const req = httpMock.expectOne('/api/channel-contents/channel-1/content-9');
            expect(req.request.method).toBe('PATCH');
            expect(req.request.body).toEqual({ duration: 15 });

            req.flush(null);
            expect(done).toBe(true);
        });
    });

    describe('read cache', () => {
        it('replays a channel detail instead of requesting it again', () => {
            service.getChannelById('channel-1').subscribe();
            httpMock
                .expectOne('/api/channels/channel-1')
                .flush({ data: { channelId: 'channel-1' } });

            let replayed: unknown;
            service.getChannelById('channel-1').subscribe((res) => (replayed = res));

            httpMock.expectNone('/api/channels/channel-1');
            expect(replayed).toEqual({ data: { channelId: 'channel-1' } });
        });

        it('keeps separate entries per channel contents query', () => {
            service.getChannelContents('channel-1', { page: 1 }).subscribe();
            service.getChannelContents('channel-1', { page: 2 }).subscribe();

            const reqs = httpMock.match((r) => r.url === '/api/channels/channel-1/contents');
            expect(reqs.length).toBe(2);
            reqs.forEach((r) => r.flush({ data: [] }));
        });

        it('refetches after a mutation clears the channel', () => {
            service.getChannelById('channel-1').subscribe();
            httpMock.expectOne('/api/channels/channel-1').flush({ data: {} });

            service.reorderChannelContents('channel-1', ['a', 'b']).subscribe();
            httpMock.expectOne('/api/channel-contents/channel-1/reorder').flush(null);

            service.getChannelById('channel-1').subscribe();
            httpMock.expectOne('/api/channels/channel-1').flush({ data: {} });
        });

        it('leaves other channels cached when one is cleared', () => {
            service.getChannelById('channel-1').subscribe();
            httpMock.expectOne('/api/channels/channel-1').flush({ data: {} });
            service.getChannelById('channel-2').subscribe();
            httpMock.expectOne('/api/channels/channel-2').flush({ data: {} });

            service.clearCache('channel-1');

            service.getChannelById('channel-2').subscribe();
            httpMock.expectNone('/api/channels/channel-2');
        });

        /** Caches the detail and first contents page of a channel. */
        const primeChannel = (id: string): void => {
            service.getChannelById(id).subscribe();
            httpMock.expectOne(`/api/channels/${id}`).flush({ data: {} });
            service.getChannelContents(id, { page: 1 }).subscribe();
            httpMock.expectOne((r) => r.url === `/api/channels/${id}/contents`).flush({ data: [] });
        };

        it('[NTV-407 E12] clears every channel when no id is given', () => {
            primeChannel('channel-1');
            primeChannel('channel-2');

            service.clearCache();

            service.getChannelById('channel-1').subscribe();
            httpMock.expectOne('/api/channels/channel-1').flush({ data: {} });
            service.getChannelById('channel-2').subscribe();
            httpMock.expectOne('/api/channels/channel-2').flush({ data: {} });
        });

        it("[NTV-407 E13] drops a channel's cached contents pages when it is cleared", () => {
            primeChannel('channel-1');

            service.clearCache('channel-1');

            service.getChannelContents('channel-1', { page: 1 }).subscribe();
            httpMock
                .expectOne((r) => r.url === '/api/channels/channel-1/contents')
                .flush({ data: [] });
        });

        it('[NTV-407 E14] keeps a channel whose id only starts with the cleared id', () => {
            primeChannel('channel-10');

            service.clearCache('channel-1');

            service.getChannelById('channel-10').subscribe();
            service.getChannelContents('channel-10', { page: 1 }).subscribe();
            httpMock.expectNone('/api/channels/channel-10');
            httpMock.expectNone((r) => r.url === '/api/channels/channel-10/contents');
        });

        it('[NTV-407 E15] shares one entry between no options and empty options', () => {
            service.getChannelContents('channel-1').subscribe();
            httpMock
                .expectOne((r) => r.url === '/api/channels/channel-1/contents')
                .flush({ data: [] });

            service.getChannelContents('channel-1', {}).subscribe();
            httpMock.expectNone((r) => r.url === '/api/channels/channel-1/contents');
        });

        it('[NTV-407 E16] retries a channel detail whose fetch failed', () => {
            let failed = false;
            service.getChannelById('channel-1').subscribe({ error: () => (failed = true) });
            httpMock
                .expectOne('/api/channels/channel-1')
                .flush('boom', { status: 500, statusText: 'Server Error' });
            expect(failed).toBe(true);

            service.getChannelById('channel-1').subscribe();
            httpMock.expectOne('/api/channels/channel-1').flush({ data: {} });
        });

        const mutations: {
            name: string;
            run: () => void;
            method: string;
            url: string;
        }[] = [
            {
                name: 'deleteChannelContent',
                run: () => service.deleteChannelContent('channel-1', 'c-1').subscribe(),
                method: 'DELETE',
                url: '/api/channel-contents/channel-1/c-1',
            },
            {
                name: 'updateChannelContentDuration',
                run: () => service.updateChannelContentDuration('channel-1', 'c-1', 10).subscribe(),
                method: 'PATCH',
                url: '/api/channel-contents/channel-1/c-1',
            },
            {
                name: 'editChannel',
                run: () =>
                    service
                        .editChannel(
                            'channel-1',
                            {} as Parameters<ChannelService['editChannel']>[1],
                        )
                        .subscribe(),
                method: 'PATCH',
                url: '/api/channels/channel-1',
            },
            {
                name: 'deleteChannel',
                run: () => service.deleteChannel('channel-1').subscribe(),
                method: 'DELETE',
                url: '/api/channels/channel-1',
            },
            {
                name: 'bulkDeleteChannelContents',
                run: () => service.bulkDeleteChannelContents('channel-1', ['c-1']).subscribe(),
                method: 'POST',
                url: '/api/channels/channel-1/contents/bulk-delete',
            },
            {
                name: 'deleteChannelForUser',
                run: () => service.deleteChannelForUser('channel-1', 'user-1').subscribe(),
                method: 'DELETE',
                url: '/api/channels/channel-1/users/user-1',
            },
        ];

        it.each(mutations)(
            '[NTV-407 E17] refetches the channel after $name succeeds',
            ({ run, method, url }) => {
                primeChannel('channel-1');

                run();
                httpMock.expectOne({ method, url }).flush(null);

                service.getChannelById('channel-1').subscribe();
                httpMock.expectOne({ method: 'GET', url: '/api/channels/channel-1' }).flush({
                    data: {},
                });
                service.getChannelContents('channel-1', { page: 1 }).subscribe();
                httpMock
                    .expectOne((r) => r.url === '/api/channels/channel-1/contents')
                    .flush({ data: [] });
            },
        );

        it('[NTV-407 E18] keeps the cache when a mutation fails', () => {
            primeChannel('channel-1');

            service.deleteChannel('channel-1').subscribe({ error: () => undefined });
            httpMock
                .expectOne({ method: 'DELETE', url: '/api/channels/channel-1' })
                .flush('boom', { status: 500, statusText: 'Server Error' });

            service.getChannelById('channel-1').subscribe();
            httpMock.expectNone('/api/channels/channel-1');
        });
    });
});
