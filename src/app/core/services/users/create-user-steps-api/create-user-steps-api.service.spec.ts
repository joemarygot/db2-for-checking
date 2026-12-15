import { TestBed } from '@angular/core/testing';

import { CreateUserStepsApiService } from './create-user-steps-api.service';

describe('CreateUserStepsApiService', () => {
    let service: CreateUserStepsApiService;

    beforeEach(() => {
        TestBed.configureTestingModule({});
        service = TestBed.inject(CreateUserStepsApiService);
    });

    it('should be created', () => {
        expect(service).toBeTruthy();
    });
});
