import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';

import { CityService } from './city.service';

/** Minimal `/api/cities-state-data` page carrying a single row. */
const citiesPageResponse = (hasNextPage = false) => ({
    data: [
        {
            id: 1,
            city: 'Abbeville',
            state: 'South Carolina',
            abbreviation: 'SC',
            region: 'SE',
            country: 'US',
            isManuallyAdded: false,
            createdAt: '',
            createdBy: null,
            updatedAt: null,
            updatedBy: null,
            deletedAt: null,
            deletedBy: null,
            statusId: 1,
        },
    ],
    meta: {
        timestamp: '',
        statusCode: 200,
        pagination: {
            totalCount: 1,
            page: 1,
            limit: 30,
            totalPages: 1,
            hasNextPage,
            hasPreviousPage: false,
        },
    },
});

describe('CityService', () => {
    let service: CityService;
    let httpMock: HttpTestingController;

    beforeEach(() => {
        TestBed.configureTestingModule({
            providers: [provideHttpClient(), provideHttpClientTesting()],
        });
        service = TestBed.inject(CityService);
        httpMock = TestBed.inject(HttpTestingController);
    });

    afterEach(() => httpMock.verify());

    it('should be created', () => {
        expect(service).toBeTruthy();
    });

    describe('getCitiesPage', () => {
        /** Matches any request to the dataset endpoint, whatever the query string. */
        const expectOnePageRequest = () =>
            httpMock.expectOne((req) => req.url === '/api/cities-state-data');

        const matchPageRequests = () =>
            httpMock.match((req) => req.url === '/api/cities-state-data');

        it('replays the unfiltered first page instead of refetching', () => {
            service.getCitiesPage(1, 30).subscribe();
            expectOnePageRequest().flush(citiesPageResponse());

            // Reopening the edit modal must not hit the network again.
            let cities: unknown[] = [];
            service.getCitiesPage(1, 30).subscribe((res) => (cities = res.cities));

            expect(matchPageRequests().length).toBe(0);
            expect(cities.length).toBe(1);
        });

        it('caches per page size', () => {
            service.getCitiesPage(1, 30).subscribe();
            expectOnePageRequest().flush(citiesPageResponse());

            service.getCitiesPage(1, 50).subscribe();

            expect(matchPageRequests().length).toBe(1);
        });

        it('does not cache a search', () => {
            service.getCitiesPage(1, 30, 'austin').subscribe();
            expectOnePageRequest().flush(citiesPageResponse());

            service.getCitiesPage(1, 30, 'austin').subscribe();

            expect(matchPageRequests().length).toBe(1);
        });

        it('does not cache pages past the first', () => {
            service.getCitiesPage(2, 30).subscribe();
            expectOnePageRequest().flush(citiesPageResponse());

            service.getCitiesPage(2, 30).subscribe();

            expect(matchPageRequests().length).toBe(1);
        });

        it('retries after a failed first page rather than replaying an empty list', () => {
            service.getCitiesPage(1, 30).subscribe();
            expectOnePageRequest().flush('boom', { status: 500, statusText: 'Server Error' });

            let cities: unknown[] = [];
            service.getCitiesPage(1, 30).subscribe((res) => (cities = res.cities));
            expectOnePageRequest().flush(citiesPageResponse());

            expect(cities.length).toBe(1);
        });

        it('carries the hasNextPage flag through the cache', () => {
            let hasNextPage = false;
            service.getCitiesPage(1, 30).subscribe((res) => (hasNextPage = res.hasNextPage));
            expectOnePageRequest().flush(citiesPageResponse(true));
            expect(hasNextPage).toBe(true);

            hasNextPage = false;
            service.getCitiesPage(1, 30).subscribe((res) => (hasNextPage = res.hasNextPage));

            expect(hasNextPage).toBe(true);
        });
    });
});
