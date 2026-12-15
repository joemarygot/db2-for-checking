import { ComponentFixture, TestBed } from '@angular/core/testing';

import { CreateHostStateService, CreateHostStepsService } from '@core';
import { ReviewInformationComponent } from './review-information.component';

describe('ReviewInformationComponent', () => {
    let component: ReviewInformationComponent;
    let fixture: ComponentFixture<ReviewInformationComponent>;

    beforeEach(async () => {
        await TestBed.configureTestingModule({
            imports: [ReviewInformationComponent],
            providers: [CreateHostStateService, CreateHostStepsService],
        }).compileComponents();

        fixture = TestBed.createComponent(ReviewInformationComponent);
        component = fixture.componentInstance;
        await fixture.whenStable();
    });

    it('should create', () => {
        expect(component).toBeTruthy();
    });
});
