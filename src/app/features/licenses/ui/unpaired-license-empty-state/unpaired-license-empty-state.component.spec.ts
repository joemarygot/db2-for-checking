import { ComponentFixture, TestBed } from '@angular/core/testing';

import { UnpairedLicenseEmptyStateComponent } from './unpaired-license-empty-state.component';

describe('UnpairedLicenseEmptyStateComponent', () => {
    let component: UnpairedLicenseEmptyStateComponent;
    let fixture: ComponentFixture<UnpairedLicenseEmptyStateComponent>;

    beforeEach(async () => {
        await TestBed.configureTestingModule({
            imports: [UnpairedLicenseEmptyStateComponent],
        }).compileComponents();

        fixture = TestBed.createComponent(UnpairedLicenseEmptyStateComponent);
        component = fixture.componentInstance;
        await fixture.whenStable();
    });

    it('should create', () => {
        expect(component).toBeTruthy();
    });
});
