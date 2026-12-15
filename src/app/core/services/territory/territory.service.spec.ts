import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';

import { TerritoryService } from './territory.service';

describe('TerritoryService', () => {
    let service: TerritoryService;
    let http: HttpTestingController;

    beforeEach(() => {
        TestBed.configureTestingModule({
            providers: [
                provideZonelessChangeDetection(),
                provideHttpClient(),
                provideHttpClientTesting(),
            ],
        });
        service = TestBed.inject(TerritoryService);
        http = TestBed.inject(HttpTestingController);
    });

    afterEach(() => http.verify());

    it('filters by owner with plain equality, not the _eq operator', () => {
        service.getByOwnerId('dealer-1').subscribe();

        const req = http.expectOne((r) => r.url === '/api/territories');
        expect(req.request.method).toBe('GET');
        expect(JSON.parse(req.request.params.get('filters')!)).toEqual({ ownerId: 'dealer-1' });
        expect(req.request.params.get('limit')).toBe('1');
        req.flush({ data: [], meta: {} });
    });

    it('returns the first territory of the dealer', () => {
        let result: unknown;
        service.getByOwnerId('dealer-1').subscribe((territory) => (result = territory));

        http.expectOne((r) => r.url === '/api/territories').flush({
            data: [{ territoryId: 't-1', territoryName: 'Bisayuh' }],
            meta: {},
        });

        expect(result).toEqual({ territoryId: 't-1', territoryName: 'Bisayuh' });
    });

    it('returns null when the dealer has no territory', () => {
        let result: unknown = 'unset';
        service.getByOwnerId('dealer-1').subscribe((territory) => (result = territory));

        http.expectOne((r) => r.url === '/api/territories').flush({ data: [], meta: {} });

        expect(result).toBeNull();
    });

    it('creates a territory and unwraps the response', () => {
        let result: unknown;
        service
            .create({ territoryName: 'Italian Mafia', ownerId: 'dealer-1', statusId: 1 })
            .subscribe((territory) => (result = territory));

        const req = http.expectOne('/api/territories');
        expect(req.request.method).toBe('POST');
        expect(req.request.body).toEqual({
            territoryName: 'Italian Mafia',
            ownerId: 'dealer-1',
            statusId: 1,
        });
        req.flush({ data: { territoryId: 't-9' }, meta: {} });

        expect(result).toEqual({ territoryId: 't-9' });
    });

    it('fetches a territory shape by territory id with a plain-equality filter', () => {
        let result: unknown = 'unset';
        service.getBoundaryByTerritoryId('t-1').subscribe((boundary) => (result = boundary));

        const req = http.expectOne((r) => r.url === '/api/territory-geo-boundaries');
        expect(req.request.method).toBe('GET');
        expect(JSON.parse(req.request.params.get('filters')!)).toEqual({ territoryId: 't-1' });
        req.flush({ data: [], meta: {} });

        expect(result).toBeNull();
    });

    it('saves a territory shape', () => {
        service
            .createBoundary({ territoryId: 't-1', boundaryGeo: '{"type":"Polygon"}' })
            .subscribe();

        const req = http.expectOne('/api/territory-geo-boundaries');
        expect(req.request.method).toBe('POST');
        expect(req.request.body).toEqual({ territoryId: 't-1', boundaryGeo: '{"type":"Polygon"}' });
        req.flush({ data: { boundaryId: 'b-1' }, meta: {} });
    });

    it('sends no filters param when none are given', () => {
        service.getAll().subscribe();

        const req = http.expectOne((r) => r.url === '/api/territories');
        expect(req.request.params.has('filters')).toBe(false);
        req.flush({ data: [], meta: {} });
    });
});
