import { TestBed } from '@angular/core/testing';

import { DraftSubject } from './draft-subject.service';

describe('DraftSubjectService', () => {
    let service: DraftSubject;

    beforeEach(() => {
        TestBed.configureTestingModule({});
        service = TestBed.inject(DraftSubject);
    });

    it('should be created', () => {
        expect(service).toBeTruthy();
    });
});
