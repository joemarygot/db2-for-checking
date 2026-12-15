import { TestBed } from '@angular/core/testing';

import { CreatePlaylistStepsService } from './steps.service';

describe('CreatePlaylistStepsService', () => {
    let service: CreatePlaylistStepsService;

    beforeEach(() => {
        TestBed.configureTestingModule({});
        service = TestBed.inject(CreatePlaylistStepsService);
    });

    it('should be created', () => {
        expect(service).toBeTruthy();
    });
});
