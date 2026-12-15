import { provideZonelessChangeDetection } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';

import { AddSlotModalComponent } from './add-slot-modal.component';

describe('AddSlotModalComponent', () => {
    let fixture: ComponentFixture<AddSlotModalComponent>;

    /** The component's protected members, for driving the field without a real keyboard. */
    const cmp = (): {
        count: () => number | null;
        confirmLabel: () => string;
        isValid: () => boolean;
        onCountChange: (value: string | number | null) => void;
        onAdd: () => void;
    } => fixture.componentInstance as never;

    const text = (): string => (fixture.nativeElement as HTMLElement).textContent ?? '';

    beforeEach(async () => {
        await TestBed.configureTestingModule({
            imports: [AddSlotModalComponent],
            providers: [provideZonelessChangeDetection()],
        }).compileComponents();

        fixture = TestBed.createComponent(AddSlotModalComponent);
        fixture.componentRef.setInput('isVisible', true);
        await fixture.whenStable();
    });

    it('opens on one slot, with the max in its subtitle', () => {
        expect(cmp().count()).toBe(1);
        expect(cmp().confirmLabel()).toBe('Add 1 Slot');
        expect(text()).toContain('max. 10 slots');
    });

    it('names the count on its button, in the plural past one', () => {
        cmp().onCountChange('3');

        expect(cmp().confirmLabel()).toBe('Add 3 Slots');
    });

    it.each(['0', '11', ''])(
        'refuses %j with an error and a plain "Add Slot" label',
        async (value) => {
            cmp().onCountChange(value);
            await fixture.whenStable();

            expect(cmp().isValid()).toBe(false);
            expect(cmp().confirmLabel()).toBe('Add Slot');
            expect(text()).toContain('Enter 1 to 10 slots.');
        },
    );

    it('ignores anything but whole digits', () => {
        cmp().onCountChange('4');
        cmp().onCountChange('2.5');

        expect(cmp().count()).toBe(4);
    });

    it('emits the count on confirm, and nothing while it is out of range', () => {
        const emitted: number[] = [];
        fixture.componentInstance.add.subscribe((count) => emitted.push(count));

        cmp().onCountChange('11');
        cmp().onAdd();
        cmp().onCountChange('5');
        cmp().onAdd();

        expect(emitted).toEqual([5]);
    });

    it('starts over at one slot each time it reopens', async () => {
        cmp().onCountChange('7');
        fixture.componentRef.setInput('isVisible', false);
        await fixture.whenStable();
        fixture.componentRef.setInput('isVisible', true);
        await fixture.whenStable();

        expect(cmp().count()).toBe(1);
    });
});
