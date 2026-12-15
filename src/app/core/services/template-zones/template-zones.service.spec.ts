import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';

import { ApiTemplateZone } from './template-zones.interface';
import { TemplateZonesService } from './template-zones.service';

/** A template zone as `GET /api/template-zones/{id}` returns it. */
const ZONE: ApiTemplateZone = {
    templateZoneId: '7d23a4f1-9b3c-48ef-b12d-007e8f765c90',
    templateId: 'template-1',
    name: 'Main',
    description: 'Primary content display area',
    xPos: 0,
    yPos: 0,
    height: 720,
    width: 1280,
    background: '#000000',
    order: 1,
    isMainZone: true,
    createdAt: '2026-03-03T12:00:00.000Z',
    createdBy: 'user-1',
    updatedAt: '2026-03-03T13:00:00.000Z',
    updatedBy: 'user-1',
    deletedAt: null,
    deletedBy: null,
};

describe('TemplateZonesService', () => {
    let service: TemplateZonesService;
    let httpMock: HttpTestingController;

    beforeEach(() => {
        TestBed.configureTestingModule({
            providers: [provideHttpClient(), provideHttpClientTesting()],
        });
        service = TestBed.inject(TemplateZonesService);
        httpMock = TestBed.inject(HttpTestingController);
    });

    afterEach(() => httpMock.verify());

    it('should be created', () => {
        expect(service).toBeTruthy();
    });

    describe('getAll', () => {
        /** Matches the template zones collection endpoint, whatever the query string. */
        const expectListRequest = () =>
            httpMock.expectOne((req) => req.url === '/api/template-zones');

        it('returns the zones from a bare array response', () => {
            let zones: ApiTemplateZone[] = [];
            service.getAll().subscribe((res) => (zones = res));

            expectListRequest().flush([ZONE]);

            expect(zones).toEqual([ZONE]);
        });

        it('unwraps the zones from a paginated `data` response', () => {
            let zones: ApiTemplateZone[] = [];
            service.getAll().subscribe((res) => (zones = res));

            expectListRequest().flush({ data: [ZONE], meta: {} });

            expect(zones).toEqual([ZONE]);
        });

        it('falls back to an empty list when the response carries no data', () => {
            let zones: ApiTemplateZone[] | undefined;
            service.getAll().subscribe((res) => (zones = res));

            expectListRequest().flush({});

            expect(zones).toEqual([]);
        });

        it('sends the filters as a JSON query param', () => {
            const filters = { templateId: { _eq: 'template-1' } };
            service.getAll({ filters }).subscribe();

            const req = expectListRequest();
            expect(req.request.params.get('filters')).toBe(JSON.stringify(filters));
            req.flush([]);
        });

        it('replays a cached read instead of refetching', () => {
            service.getAll().subscribe();
            expectListRequest().flush([ZONE]);

            let zones: ApiTemplateZone[] = [];
            service.getAll().subscribe((res) => (zones = res));

            httpMock.expectNone((req) => req.url === '/api/template-zones');
            expect(zones).toEqual([ZONE]);
        });

        it('caches per query, so a different filter fetches again', () => {
            service.getAll().subscribe();
            expectListRequest().flush([]);

            service.getAll({ filters: { templateId: { _eq: 'template-1' } } }).subscribe();
            expectListRequest().flush([ZONE]);
        });
    });

    describe('getTemplateById', () => {
        it('fetches the zone from its own route and returns it unwrapped', () => {
            let zone: ApiTemplateZone | undefined;
            service.getTemplateById(ZONE.templateZoneId).subscribe((res) => (zone = res));

            httpMock.expectOne(`/api/template-zones/${ZONE.templateZoneId}`).flush(ZONE);

            expect(zone).toEqual(ZONE);
        });

        it('replays a cached zone for the same id instead of refetching', () => {
            service.getTemplateById(ZONE.templateZoneId).subscribe();
            httpMock.expectOne(`/api/template-zones/${ZONE.templateZoneId}`).flush(ZONE);

            let zone: ApiTemplateZone | undefined;
            service.getTemplateById(ZONE.templateZoneId).subscribe((res) => (zone = res));

            expect(zone).toEqual(ZONE);
        });

        it('refetches after clearCache', () => {
            service.getTemplateById(ZONE.templateZoneId).subscribe();
            httpMock.expectOne(`/api/template-zones/${ZONE.templateZoneId}`).flush(ZONE);

            service.clearCache();
            service.getTemplateById(ZONE.templateZoneId).subscribe();

            httpMock.expectOne(`/api/template-zones/${ZONE.templateZoneId}`).flush(ZONE);
        });
    });
});
