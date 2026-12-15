import { provideZonelessChangeDetection } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';

import { LicenseFilterComponent } from './license-filter.component';

describe('LicenseFilterComponent', () => {
    let component: LicenseFilterComponent;
    let fixture: ComponentFixture<LicenseFilterComponent>;

    beforeEach(async () => {
        await TestBed.configureTestingModule({
            imports: [LicenseFilterComponent],
            providers: [provideZonelessChangeDetection()],
        }).compileComponents();

        fixture = TestBed.createComponent(LicenseFilterComponent);
        component = fixture.componentInstance;
        fixture.detectChanges();
    });

    it('reset() clears every ticked option', () => {
        const instance = component as any;
        instance.filterCheckedMap.set({ online: true, offline: true });

        component.reset();

        expect(instance.filterCheckedMap()).toEqual({});
    });

    it('reset() does not report a selection change of its own', () => {
        const emitted = vi.fn();
        component.selectionChange.subscribe(emitted);

        component.reset();

        expect(emitted).not.toHaveBeenCalled();
    });
});
