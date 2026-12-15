import { ComponentFixture, TestBed } from '@angular/core/testing';

import { CreateHostLicensesService, CreateHostStateService, CreateHostStepsService } from '@core';
import { CreateHostPlaceComponent } from './create-host-place.component';

describe('CreateHostPlaceComponent', () => {
    let component: CreateHostPlaceComponent;
    let fixture: ComponentFixture<CreateHostPlaceComponent>;

    beforeEach(async () => {
        await TestBed.configureTestingModule({
            imports: [CreateHostPlaceComponent],
            providers: [CreateHostStateService, CreateHostStepsService, CreateHostLicensesService],
        }).compileComponents();

        fixture = TestBed.createComponent(CreateHostPlaceComponent);
        component = fixture.componentInstance;
        await fixture.whenStable();
    });

    it('should create', () => {
        expect(component).toBeTruthy();
    });
});
