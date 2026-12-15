import { ComponentFixture, TestBed } from '@angular/core/testing';

import { CreateHostStateService, CreateHostStepsService } from '@core';
import { SetInstallationComponent } from './set-installation.component';

describe('SetInstallationComponent', () => {
    let component: SetInstallationComponent;
    let fixture: ComponentFixture<SetInstallationComponent>;

    beforeEach(async () => {
        await TestBed.configureTestingModule({
            imports: [SetInstallationComponent],
            providers: [CreateHostStateService, CreateHostStepsService],
        }).compileComponents();

        fixture = TestBed.createComponent(SetInstallationComponent);
        component = fixture.componentInstance;
        await fixture.whenStable();
    });

    it('should create', () => {
        expect(component).toBeTruthy();
    });
});
