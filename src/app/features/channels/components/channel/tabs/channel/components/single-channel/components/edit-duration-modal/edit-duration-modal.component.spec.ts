/** Angular Imports */
import { provideZonelessChangeDetection } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';

/** Local Imports */
import { EditDurationModalComponent } from './edit-duration-modal.component';

describe('EditDurationModalComponent', () => {
    let fixture: ComponentFixture<EditDurationModalComponent>;
    let component: EditDurationModalComponent;

    beforeEach(async () => {
        await TestBed.configureTestingModule({
            imports: [EditDurationModalComponent],
            providers: [provideZonelessChangeDetection()],
        }).compileComponents();

        fixture = TestBed.createComponent(EditDurationModalComponent);
        fixture.componentRef.setInput('isVisible', false);
        component = fixture.componentInstance;
        fixture.detectChanges();
    });

    describe('typed duration', () => {
        /** Types a raw value into the duration field, the way the input hands it over. */
        const type = (value: unknown): void => component.durationControl.setValue(value as number);

        it('[E11] rounds a fractional duration to whole seconds', () => {
            type(12.6);
            expect(component.typedDuration()).toBe(13);

            type(12.4);
            expect(component.typedDuration()).toBe(12);
        });

        it('[E11] reads a numeric string as its number', () => {
            type('30');

            expect(component.typedDuration()).toBe(30);
        });

        it('[E11] falls back to 0 for an empty, null or non-numeric value', () => {
            type('');
            expect(component.typedDuration()).toBe(0);

            type(null);
            expect(component.typedDuration()).toBe(0);

            type('abc');
            expect(component.typedDuration()).toBe(0);
        });
    });
});
