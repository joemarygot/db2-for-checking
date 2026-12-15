import { TestBed } from '@angular/core/testing';

import { CreateUserStepsService } from './create-user-steps.service';

describe('CreateUserStepsService', () => {
    let service: CreateUserStepsService;

    beforeEach(() => {
        TestBed.configureTestingModule({});
        service = TestBed.inject(CreateUserStepsService);
    });

    it('should be created', () => {
        expect(service).toBeTruthy();
    });
});
