import { ComponentFixture, TestBed } from '@angular/core/testing';

import { CreateHostStateService, CreateHostStepsService } from '@core';
import { CreateHostStepComponent } from './create-host-step.component';

describe('CreateHostStepComponent', () => {
    let component: CreateHostStepComponent;
    let fixture: ComponentFixture<CreateHostStepComponent>;

    beforeEach(async () => {
        await TestBed.configureTestingModule({
            imports: [CreateHostStepComponent],
            providers: [CreateHostStateService, CreateHostStepsService],
        }).compileComponents();

        fixture = TestBed.createComponent(CreateHostStepComponent);
        component = fixture.componentInstance;
        await fixture.whenStable();
    });

    it('should create', () => {
        expect(component).toBeTruthy();
    });
});
