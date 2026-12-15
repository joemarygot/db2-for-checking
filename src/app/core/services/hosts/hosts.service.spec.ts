import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { BaseQueryParams } from '@shared';
import { QueryFilter } from '@shared/interfaces/filter-operator.interface';
import { Logger } from '@shared/utils';
import { Subject } from 'rxjs';

import { PaginatedResponse } from '../interfaces';
import { ApiHostLocation } from './hosts.interfaces';
import { HostsService } from './hosts.service';

/** Resolves after the given number of milliseconds, to wait out the stream's real debounce. */
const sleep = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms));

describe('HostsService', () => {
    let service: HostsService;
    let httpMock: HttpTestingController;

    beforeEach(() => {
        TestBed.configureTestingModule({
            providers: [
                provideZonelessChangeDetection(),
                provideHttpClient(),
                provideHttpClientTesting(),
            ],
        });
        service = TestBed.inject(HostsService);
        httpMock = TestBed.inject(HttpTestingController);
    });

    afterEach(() => httpMock.verify());

    it('should be created', () => {
        expect(service).toBeTruthy();
    });

    describe('getDealerHostsStream', () => {
        const EMPTY_PAGE = {
            data: [],
            meta: { pagination: { totalCount: 0, page: 1, limit: 10 } },
        };

        /** Builds a fresh config backed by Subjects, so a test can push exactly the inputs it cares about. */
        function buildConfig() {
            const dealerId$ = new Subject<string | null>();
            const searchTerm$ = new Subject<string>();
            const refreshTrigger$ = new Subject<number>();
            const filters$ = new Subject<QueryFilter>();
            const page$ = new Subject<number>();
            const limit$ = new Subject<number>();
            const sort$ = new Subject<Pick<BaseQueryParams, 'sortBy' | 'sortOrder'>>();

            const config = {
                dealerId$,
                searchTerm$,
                refreshTrigger$,
                filters$,
                page$,
                limit$,
                sort$,
                searchFields: ['hostLocationName', 'addressLine1'] as const,
                fields: ['hostLocationId', 'hostLocationName'] as const,
            };

            /** Emits the non-debounced streams exactly once, so later tests only push what they mean to change. */
            const seedNonSearchStreams = (dealerId: string | null = 'dealer-1'): void => {
                dealerId$.next(dealerId);
                refreshTrigger$.next(0);
                filters$.next({});
                page$.next(1);
                limit$.next(10);
                sort$.next({ sortBy: 'createdAt', sortOrder: 'desc' });
            };

            return { config, seedNonSearchStreams, dealerId$, searchTerm$ };
        }

        it('[NTV-517 AC1.2] sends only the given dealer id as the dealerId query param', async () => {
            const { config, seedNonSearchStreams, searchTerm$ } = buildConfig();
            service.getDealerHostsStream(config).subscribe();

            seedNonSearchStreams('dealer-42');
            searchTerm$.next('');
            await sleep(350);

            const request = httpMock.expectOne(
                (req) => req.url === '/api/hosts' && req.params.get('dealerId') === 'dealer-42',
            );
            request.flush(EMPTY_PAGE);
        });

        it('[NTV-517 AC5.3] sends joined searchFields only when a search term is present', async () => {
            const { config, seedNonSearchStreams, searchTerm$ } = buildConfig();
            service.getDealerHostsStream(config).subscribe();

            seedNonSearchStreams();
            searchTerm$.next('Front');
            await sleep(350);

            const request = httpMock.expectOne(
                (req) => req.url === '/api/hosts' && req.params.get('search') === 'Front',
            );
            expect(request.request.params.get('searchFields')).toBe(
                'hostLocationName,addressLine1',
            );
            request.flush(EMPTY_PAGE);
        });

        it('[NTV-517 AC5.3] sends no search or searchFields params when the search term is empty', async () => {
            const { config, seedNonSearchStreams, searchTerm$ } = buildConfig();
            service.getDealerHostsStream(config).subscribe();

            seedNonSearchStreams();
            searchTerm$.next('');
            await sleep(350);

            const request = httpMock.expectOne((req) => req.url === '/api/hosts');
            expect(request.request.params.has('search')).toBe(false);
            expect(request.request.params.has('searchFields')).toBe(false);
            request.flush(EMPTY_PAGE);
        });

        it('maps the response into a PaginatedResponse using the pagination metadata', async () => {
            const { config, seedNonSearchStreams, searchTerm$ } = buildConfig();
            let result: PaginatedResponse<ApiHostLocation> | undefined;
            service.getDealerHostsStream(config).subscribe((res) => (result = res));

            seedNonSearchStreams();
            searchTerm$.next('');
            await sleep(350);

            const hosts = [{ hostLocationId: 'h-1' } as ApiHostLocation];
            httpMock
                .expectOne((req) => req.url === '/api/hosts')
                .flush({
                    data: hosts,
                    meta: { pagination: { totalCount: 5, page: 2, limit: 10 } },
                });

            expect(result).toEqual({ data: hosts, total: 5, page: 2, pageSize: 10 });
        });

        it('[NTV-517 E1] emits nothing and sends no request when the dealer id is null', async () => {
            const { config, seedNonSearchStreams, searchTerm$ } = buildConfig();
            let emitted = false;
            service.getDealerHostsStream(config).subscribe(() => (emitted = true));

            seedNonSearchStreams(null);
            searchTerm$.next('');
            await sleep(350);

            httpMock.expectNone((req) => req.url === '/api/hosts');
            expect(emitted).toBe(false);
        });

        it('[NTV-517 E2] falls back to an empty page without logging when the request errors', async () => {
            const errorSpy = vi.spyOn(Logger, 'error').mockImplementation(() => {});
            const { config, seedNonSearchStreams, searchTerm$ } = buildConfig();
            let result: PaginatedResponse<ApiHostLocation> | undefined;
            service.getDealerHostsStream(config).subscribe((res) => (result = res));

            seedNonSearchStreams();
            searchTerm$.next('');
            await sleep(350);

            httpMock
                .expectOne((req) => req.url === '/api/hosts')
                .flush('server error', { status: 500, statusText: 'Server Error' });

            expect(result).toEqual({ data: [], total: 0, page: 1, pageSize: 0 });
            expect(errorSpy).not.toHaveBeenCalled();
            errorSpy.mockRestore();
        });

        it('[NTV-517 E3] debounces rapid search changes into a single request', async () => {
            const { config, seedNonSearchStreams, searchTerm$ } = buildConfig();
            service.getDealerHostsStream(config).subscribe();

            seedNonSearchStreams();
            searchTerm$.next('F');
            await sleep(100);
            searchTerm$.next('Fr');
            await sleep(100);
            searchTerm$.next('Fro');

            httpMock.expectNone((req) => req.url === '/api/hosts');

            await sleep(350);

            const request = httpMock.expectOne(
                (req) => req.url === '/api/hosts' && req.params.get('search') === 'Fro',
            );
            request.flush(EMPTY_PAGE);
        });

        it('[NTV-517 E4] does not refetch when the debounced search term repeats', async () => {
            const { config, seedNonSearchStreams, searchTerm$ } = buildConfig();
            service.getDealerHostsStream(config).subscribe();

            seedNonSearchStreams();
            searchTerm$.next('Front');
            await sleep(350);
            httpMock.expectOne((req) => req.url === '/api/hosts').flush(EMPTY_PAGE);

            searchTerm$.next('Front');
            await sleep(350);

            httpMock.expectNone((req) => req.url === '/api/hosts');
        });
    });

    describe('getAll', () => {
        const EMPTY_PAGE = {
            data: [],
            meta: { pagination: { totalCount: 0, page: 1, limit: 15 } },
        };

        it('should send the license, age and dealer selection as API params', () => {
            service
                .getAll(
                    { page: 2, limit: 25, search: 'cafe', searchFields: 'hostLocationName' },
                    {
                        totalLicenses: 'licenses_6_10',
                        monthAsHost: 'months_10_plus',
                        dealerIds: ['dealer-a', 'dealer-b'],
                    },
                )
                .subscribe();

            const req = httpMock.expectOne((r) => r.url === '/api/hosts');
            expect(req.request.method).toBe('GET');
            expect(req.request.params.get('totalLicenses')).toBe('licenses_6_10');
            expect(req.request.params.get('monthAsHost')).toBe('months_10_plus');
            expect(req.request.params.get('dealerIds')).toBe('dealer-a,dealer-b');
            expect(req.request.params.get('page')).toBe('2');
            expect(req.request.params.get('limit')).toBe('25');
            expect(req.request.params.get('search')).toBe('cafe');
            req.flush(EMPTY_PAGE);
        });

        it('should omit every filter param that is not selected', () => {
            service
                .getAll(
                    { page: 1, limit: 15 },
                    { totalLicenses: null, monthAsHost: 'months_0_3', dealerIds: [] },
                )
                .subscribe();

            const req = httpMock.expectOne((r) => r.url === '/api/hosts');
            expect(req.request.params.get('monthAsHost')).toBe('months_0_3');
            expect(req.request.params.has('totalLicenses')).toBe(false);
            expect(req.request.params.has('dealerIds')).toBe(false);
            req.flush(EMPTY_PAGE);
        });

        it('[NTV-644 AC1] sends no filter params when no filter is given', () => {
            service.getAll({ page: 1, limit: 10 }).subscribe();

            const req = httpMock.expectOne((r) => r.url === '/api/hosts');
            expect(req.request.params.has('totalLicenses')).toBe(false);
            expect(req.request.params.has('monthAsHost')).toBe(false);
            expect(req.request.params.has('dealerIds')).toBe(false);
            req.flush(EMPTY_PAGE);
        });

        it('[NTV-644 AC6] joins several dealer ids into one dealerIds param', () => {
            service
                .getAll(
                    { page: 1 },
                    { totalLicenses: null, monthAsHost: null, dealerIds: ['d-1', 'd-2', 'd-3'] },
                )
                .subscribe();

            const req = httpMock.expectOne((r) => r.url === '/api/hosts');
            expect(req.request.params.get('dealerIds')).toBe('d-1,d-2,d-3');
            req.flush(EMPTY_PAGE);
        });

        it('[NTV-644 E7] defaults limit to 15 when none is given', () => {
            service.getAll({ page: 1 }).subscribe();

            const req = httpMock.expectOne((r) => r.url === '/api/hosts');
            expect(req.request.params.get('limit')).toBe('15');
            req.flush(EMPTY_PAGE);
        });

        it('[NTV-644 E8] sends a new request for a different filter and reuses the cache for the same one', () => {
            const sixToTen = {
                totalLicenses: 'licenses_6_10' as const,
                monthAsHost: null,
                dealerIds: [],
            };
            const elevenPlus = { ...sixToTen, totalLicenses: 'licenses_11_plus' as const };

            service.getAll({ page: 1 }, sixToTen).subscribe();
            httpMock.expectOne((r) => r.url === '/api/hosts').flush(EMPTY_PAGE);

            service.getAll({ page: 1 }, elevenPlus).subscribe();
            const second = httpMock.expectOne((r) => r.url === '/api/hosts');
            expect(second.request.params.get('totalLicenses')).toBe('licenses_11_plus');
            second.flush(EMPTY_PAGE);

            service.getAll({ page: 1 }, sixToTen).subscribe();
            httpMock.expectNone((r) => r.url === '/api/hosts');
        });
    });

    describe('getHostContentsStream', () => {
        /** Builds a fresh config backed by Subjects, so a test can push exactly the inputs it cares about. */
        function buildConfig() {
            const hostId$ = new Subject<string>();
            const searchTerm$ = new Subject<string>();
            const mediaType$ = new Subject<'image' | 'video' | null>();
            const page$ = new Subject<number>();

            const config = {
                hostId$,
                searchTerm$,
                mediaType$,
                page$,
                limit: 20,
                searchFields: ['title', 'fileName'] as const,
            };

            return { config, hostId$, searchTerm$, mediaType$, page$ };
        }

        it('[E1] sends the media type and search params only when set', async () => {
            const { config, hostId$, searchTerm$, mediaType$, page$ } = buildConfig();
            service.getHostContentsStream(config).subscribe();

            hostId$.next('host-1');
            searchTerm$.next('');
            mediaType$.next(null);
            page$.next(1);
            await sleep(0);

            const first = httpMock.expectOne((req) => req.url === '/api/hosts/host-1/contents');
            expect(first.request.params.has('mediaType')).toBe(false);
            expect(first.request.params.has('search')).toBe(false);
            expect(first.request.params.has('searchFields')).toBe(false);
            first.flush({ data: [], meta: { pagination: { totalCount: 0, page: 1, limit: 20 } } });

            searchTerm$.next('banner');
            mediaType$.next('video');
            await sleep(0);

            const second = httpMock.expectOne((req) => req.url === '/api/hosts/host-1/contents');
            expect(second.request.params.get('mediaType')).toBe('video');
            expect(second.request.params.get('search')).toBe('banner');
            expect(second.request.params.get('searchFields')).toBe('title,fileName');
            second.flush({ data: [], meta: { pagination: { totalCount: 0, page: 1, limit: 20 } } });
        });

        it('[E2] maps the response into a PaginatedResponse using the pagination metadata', async () => {
            const { config, hostId$, searchTerm$, mediaType$, page$ } = buildConfig();
            let result: PaginatedResponse<unknown> | undefined;
            service.getHostContentsStream(config).subscribe((res) => (result = res));

            hostId$.next('host-1');
            searchTerm$.next('');
            mediaType$.next(null);
            page$.next(1);
            await sleep(0);

            const contents = [{ contentId: 'content-1' }];
            httpMock
                .expectOne((req) => req.url === '/api/hosts/host-1/contents')
                .flush({
                    data: contents,
                    meta: { pagination: { totalCount: 25, page: 1, limit: 20 } },
                });

            expect(result).toEqual({ data: contents, total: 25, page: 1, pageSize: 20 });
        });

        it('[E3] falls back to an empty page on request error', async () => {
            const { config, hostId$, searchTerm$, mediaType$, page$ } = buildConfig();
            let result: PaginatedResponse<unknown> | undefined;
            service.getHostContentsStream(config).subscribe((res) => (result = res));

            hostId$.next('host-1');
            searchTerm$.next('');
            mediaType$.next(null);
            page$.next(1);
            await sleep(0);

            httpMock
                .expectOne((req) => req.url === '/api/hosts/host-1/contents')
                .flush('server error', { status: 500, statusText: 'Server Error' });

            expect(result).toEqual({ data: [], total: 0, page: 1, pageSize: 20 });
        });
    });
});
