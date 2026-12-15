import { TestBed } from '@angular/core/testing';

import { AddContentStepsService } from './add-content-steps.service';

describe('AddContentStepsService', () => {
    let service: AddContentStepsService;

    beforeEach(() => {
        TestBed.configureTestingModule({});
        service = TestBed.inject(AddContentStepsService);
    });

    it('should be created', () => {
        expect(service).toBeTruthy();
    });
});
