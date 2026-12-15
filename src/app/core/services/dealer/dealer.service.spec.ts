import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';

import { DealerService } from './dealer.service';

describe('DealerService', () => {
    let service: DealerService;
    let httpMock: HttpTestingController;

    beforeEach(() => {
        TestBed.configureTestingModule({
            providers: [provideHttpClient(), provideHttpClientTesting()],
        });
        service = TestBed.inject(DealerService);
        httpMock = TestBed.inject(HttpTestingController);
    });

    afterEach(() => httpMock.verify());

    it('should be created', () => {
        expect(service).toBeTruthy();
    });

    describe('getDealerByUserId', () => {
        const userId = 'u-1';
        const url = `/api/users/${userId}`;
        const response = { data: { userId, firstName: 'John' } };

        /** Subscribes and returns the emitted payload, or null if nothing arrived. */
        const read = (): unknown => {
            let received: unknown = null;
            service.getDealerByUserId(userId).subscribe((res) => (received = res));
            return received;
        };

        it('replays the cached record instead of refetching', () => {
            read();
            httpMock.expectOne(url).flush(response);

            // A second open of the edit modal must not hit the network again.
            expect(read()).toEqual(response as never);
            httpMock.expectNone(url);
        });

        it('refetches after a mutation clears the cache', () => {
            read();
            httpMock.expectOne(url).flush(response);

            service.clearCache();

            read();
            httpMock.expectOne(url).flush(response);
        });

        it('caches per user id', () => {
            read();
            httpMock.expectOne(url).flush(response);

            service.getDealerByUserId('u-2').subscribe();
            httpMock.expectOne('/api/users/u-2').flush({ data: { userId: 'u-2' } });
        });

        it('does not cache a failed request', () => {
            service.getDealerByUserId(userId).subscribe({ error: () => undefined });
            httpMock.expectOne(url).flush('boom', { status: 500, statusText: 'Server Error' });

            service.getDealerByUserId(userId).subscribe({ error: () => undefined });
            httpMock.expectOne(url).flush('boom', { status: 500, statusText: 'Server Error' });
        });
    });

    describe('getDealerLicenses', () => {
        const dealerId = 'd-1';
        const url = `/api/dealers/${dealerId}/licenses`;
        const envelope = {
            data: [{ licenseId: 'l-1' }],
            meta: { pagination: { totalCount: 42 } },
        };

        /** Subscribes with the given sort and returns the request the service issued. */
        const sortBy = (field: string, order: 'asc' | 'desc') => {
            service
                .getDealerLicenses(dealerId, {
                    page: 1,
                    limit: 15,
                    sortBy: field,
                    sortOrder: order,
                })
                .subscribe();
            return httpMock.expectOne((req) => req.url === url);
        };

        it('sends the sort through as query params', () => {
            const req = sortBy('alias', 'desc');

            expect(req.request.params.get('sortBy')).toBe('alias');
            expect(req.request.params.get('sortOrder')).toBe('desc');
            req.flush(envelope);
        });

        it('refetches when a sort the user already visited is picked again', () => {
            // The header toggles a column back and forth; every one of those clicks is a
            // request. Cached, the third would replay the first and never reach the API.
            sortBy('alias', 'desc').flush(envelope);
            sortBy('alias', 'asc').flush(envelope);

            const repeat = sortBy('alias', 'desc');
            expect(repeat.request.params.get('sortOrder')).toBe('desc');
            repeat.flush(envelope);
        });

        it('refetches the same page so an edited row is never replayed stale', () => {
            sortBy('alias', 'desc').flush(envelope);

            const refetch = sortBy('alias', 'desc');
            expect(refetch.cancelled).toBe(false);
            refetch.flush(envelope);
        });

        it('normalizes a bare array response into the paginated envelope', () => {
            let received: {
                data: unknown[];
                meta: {
                    pagination: {
                        totalCount: number;
                    };
                };
            } | null = null;
            service.getDealerLicenses(dealerId).subscribe((res) => (received = res as never));
            httpMock.expectOne((req) => req.url === url).flush([{ licenseId: 'l-1' }]);

            expect(received!.data.length).toBe(1);
            expect(received!.meta.pagination.totalCount).toBe(1);
        });
    });

    describe('getDealerChangePasswordCooldownTtl', () => {
        const userId = 'u-1';
        const url = `/api/dealers/${userId}/change-password-expiry`;

        /** Subscribes, flushes the given body, and returns the normalized ttl. */
        const readTtl = (body: object): number => {
            let ttl = -1;
            service.getDealerChangePasswordCooldownTtl(userId).subscribe((res) => (ttl = res.ttl));
            httpMock.expectOne(url).flush(body);
            return ttl;
        };

        it('reads the flat `{ ttl }` shape the endpoint documents', () => {
            expect(readTtl({ ttl: 288 })).toBe(288);
        });

        it('reads a `{ data: { ttl } }` envelope', () => {
            expect(readTtl({ data: { ttl: 288 } })).toBe(288);
        });

        it('collapses the Redis "no expiry" ttl to zero', () => {
            expect(readTtl({ ttl: -1 })).toBe(0);
        });

        it('collapses the Redis "missing key" ttl to zero', () => {
            expect(readTtl({ ttl: -2 })).toBe(0);
        });

        it('treats an absent ttl as no cooldown', () => {
            expect(readTtl({})).toBe(0);
        });

        it('reports no cooldown when the lookup fails', () => {
            let ttl = -1;
            service.getDealerChangePasswordCooldownTtl(userId).subscribe((res) => (ttl = res.ttl));
            httpMock.expectOne(url).flush('boom', { status: 500, statusText: 'Server Error' });

            expect(ttl).toBe(0);
        });

        it('refetches every time so the countdown is never replayed stale', () => {
            service.getDealerChangePasswordCooldownTtl(userId).subscribe();
            httpMock.expectOne(url).flush({ ttl: 288 });

            service.getDealerChangePasswordCooldownTtl(userId).subscribe();
            httpMock.expectOne(url).flush({ ttl: 120 });
        });
    });

    describe('changeDealerPasswordWithCooldown', () => {
        const userId = 'u-1';
        const sendUrl = `/api/dealers/${userId}/change-password`;
        const expiryUrl = `/api/dealers/${userId}/change-password-expiry`;

        it('sends the email, then reads the cooldown back from the server', () => {
            let ttl = -1;
            service.changeDealerPasswordWithCooldown(userId).subscribe((res) => (ttl = res.ttl));

            const send = httpMock.expectOne(sendUrl);
            expect(send.request.method).toBe('POST');
            send.flush({});

            httpMock.expectOne(expiryUrl).flush({ ttl: 300 });

            expect(ttl).toBe(300);
        });

        it('propagates a send failure without asking for the cooldown', () => {
            let status = 0;
            service.changeDealerPasswordWithCooldown(userId).subscribe({
                error: (err: { status: number }) => (status = err.status),
            });

            httpMock
                .expectOne(sendUrl)
                .flush({ errors: ['boom'] }, { status: 502, statusText: 'Bad Gateway' });

            expect(status).toBe(502);
            httpMock.expectNone(expiryUrl);
        });
    });

    describe('exportDealerLicenses', () => {
        const url = '/api/dealers/dealer-1/licenses/export';

        /** Matches the dealer's licenses export endpoint, whatever its query string. */
        const expectExportRequest = () => httpMock.expectOne((req) => req.url === url);

        it('asks the dealer licenses export endpoint for the given columns, as a file', () => {
            service.exportDealerLicenses('dealer-1', { columns: 'alias,hostName' }).subscribe();

            const req = expectExportRequest();
            expect(req.request.method).toBe('GET');
            expect(req.request.responseType).toBe('blob');
            expect(req.request.params.get('columns')).toBe('alias,hostName');
            req.flush(new Blob());
        });

        it('carries the search and sort the licenses table is showing', () => {
            service
                .exportDealerLicenses('dealer-1', {
                    columns: 'alias',
                    search: 'lobby',
                    searchFields: 'alias,licenseKey',
                    sortBy: 'createdAt',
                    sortOrder: 'desc',
                })
                .subscribe();

            const req = expectExportRequest();
            expect(req.request.params.get('search')).toBe('lobby');
            expect(req.request.params.get('searchFields')).toBe('alias,licenseKey');
            expect(req.request.params.get('sortBy')).toBe('createdAt');
            expect(req.request.params.get('sortOrder')).toBe('desc');
            req.flush(new Blob());
        });

        it('sends the file name when one is given', () => {
            service
                .exportDealerLicenses('dealer-1', {
                    columns: 'alias',
                    fileName: 'Dealer_License_10-29-2026',
                })
                .subscribe();

            const req = expectExportRequest();
            expect(req.request.params.get('fileName')).toBe('Dealer_License_10-29-2026');
            req.flush(new Blob());
        });

        it('asks again every time, rather than replaying an earlier file', () => {
            service.exportDealerLicenses('dealer-1', { columns: 'alias' }).subscribe();
            expectExportRequest().flush(new Blob());

            service.exportDealerLicenses('dealer-1', { columns: 'alias' }).subscribe();
            expectExportRequest().flush(new Blob());
        });

        it('emits the full response, so the filename header can be read', () => {
            let status = 0;
            service
                .exportDealerLicenses('dealer-1', { columns: 'alias' })
                .subscribe((response) => (status = response.status));

            expectExportRequest().flush(new Blob(), { status: 200, statusText: 'OK' });

            expect(status).toBe(200);
        });
    });

    describe('exportDealers', () => {
        /** Matches the export endpoint, whatever its query string. */
        const expectExportRequest = () =>
            httpMock.expectOne((req) => req.url === '/api/dealers/export');

        it('asks the export endpoint for the given columns, as a file', () => {
            service.exportDealers({ columns: 'alias,status' }).subscribe();

            const req = expectExportRequest();
            expect(req.request.method).toBe('GET');
            expect(req.request.responseType).toBe('blob');
            expect(req.request.params.get('columns')).toBe('alias,status');
            req.flush(new Blob());
        });

        it('sends only the columns, so nothing can narrow the export', () => {
            service.exportDealers({ columns: 'alias,status' }).subscribe();

            const req = expectExportRequest();
            expect(req.request.params.keys()).toEqual(['columns']);
            req.flush(new Blob());
        });

        it('sends the file name when one is given', () => {
            service.exportDealers({ columns: 'alias', fileName: 'Dealer Data' }).subscribe();

            const req = expectExportRequest();
            expect(req.request.params.get('fileName')).toBe('Dealer Data');
            req.flush(new Blob());
        });

        it('emits the full response, so the filename header can be read', () => {
            let filename = null as string | null;
            service
                .exportDealers({ columns: 'alias' })
                .subscribe((res) => (filename = res.headers.get('Content-Disposition')));

            expectExportRequest().flush(new Blob(['x']), {
                headers: { 'Content-Disposition': 'attachment; filename="Dealer Data.csv"' },
            });

            expect(filename).toBe('attachment; filename="Dealer Data.csv"');
        });

        it('fetches again on every call instead of replaying a cached file', () => {
            service.exportDealers({ columns: 'alias' }).subscribe();
            expectExportRequest().flush(new Blob());

            service.exportDealers({ columns: 'alias' }).subscribe();
            expectExportRequest().flush(new Blob());
        });
    });
});
