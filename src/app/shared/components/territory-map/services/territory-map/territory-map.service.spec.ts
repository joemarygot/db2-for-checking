import { TestBed } from '@angular/core/testing';

import { TerritoryMapService } from './territory-map.service';

describe('TerritoryMapService', () => {
    let service: TerritoryMapService;

    beforeEach(() => {
        TestBed.configureTestingModule({});
        service = TestBed.inject(TerritoryMapService);
    });

    it('should be created', () => {
        expect(service).toBeTruthy();
    });
});
