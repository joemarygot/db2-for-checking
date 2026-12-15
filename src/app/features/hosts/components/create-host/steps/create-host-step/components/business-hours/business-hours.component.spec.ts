import { ComponentFixture, TestBed } from '@angular/core/testing';

import { CreateHostStateService } from '@core';
import { BusinessHoursComponent } from './business-hours.component';

describe('BusinessHoursComponent', () => {
    let component: BusinessHoursComponent;
    let fixture: ComponentFixture<BusinessHoursComponent>;

    beforeEach(async () => {
        await TestBed.configureTestingModule({
            imports: [BusinessHoursComponent],
            providers: [CreateHostStateService],
        }).compileComponents();

        fixture = TestBed.createComponent(BusinessHoursComponent);
        component = fixture.componentInstance;
        await fixture.whenStable();
    });

    it('should create', () => {
        expect(component).toBeTruthy();
    });
});
