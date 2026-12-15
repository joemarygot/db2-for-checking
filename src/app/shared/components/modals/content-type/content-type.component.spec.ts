import { ComponentFixture, TestBed } from '@angular/core/testing';
import {
    CONTENT_TYPE_OPTIONS,
    CONTENT_TYPE_SLOT_OPTION,
    ContentTypeComponent,
} from './content-type.component';

describe('ContentTypeComponent', () => {
    let component: ContentTypeComponent;
    let fixture: ComponentFixture<ContentTypeComponent>;

    beforeEach(async () => {
        await TestBed.configureTestingModule({
            imports: [ContentTypeComponent],
        }).compileComponents();

        fixture = TestBed.createComponent(ContentTypeComponent);
        component = fixture.componentInstance;
        fixture.componentRef.setInput('isVisible', true);
        await fixture.whenStable();
    });

    it('should create', () => {
        expect(component).toBeTruthy();
    });

    it('should open with nothing picked and the submit disabled', () => {
        expect(component.selection()).toBeNull();
        expect(component.canSubmit()).toBe(false);
    });

    it('should seed the selection from the selected input when reopened', async () => {
        fixture.componentRef.setInput('isVisible', false);
        fixture.componentRef.setInput('selected', 'block');
        await fixture.whenStable();

        fixture.componentRef.setInput('isVisible', true);
        await fixture.whenStable();

        expect(component.selection()).toBe('block');
    });

    it('should record a picked card and emit the selection', () => {
        const emitted: string[] = [];
        component.selectionChange.subscribe((value) => emitted.push(value));

        component.onSelect({ value: 'single', label: 'Single Content', illustration: 'single' });

        expect(component.selection()).toBe('single');
        expect(component.canSubmit()).toBe(true);
        expect(emitted).toEqual(['single']);
    });

    it('should ignore a disabled card', () => {
        component.onSelect({
            value: 'block',
            label: 'Block',
            illustration: 'block',
            disabled: true,
        });

        expect(component.selection()).toBeNull();
    });

    it('should emit the pending selection on submit only once a card is picked', () => {
        const emitted: string[] = [];
        component.confirm.subscribe((value) => emitted.push(value));

        component.onSubmit();
        expect(emitted).toEqual([]);

        component.onSelect({ value: 'block', label: 'Block', illustration: 'block' });
        component.onSubmit();
        expect(emitted).toEqual(['block']);
    });

    it('should widen the dialog once a third card joins', async () => {
        expect(component.modalWidth()).toBe('500px');

        fixture.componentRef.setInput('options', [
            ...CONTENT_TYPE_OPTIONS,
            CONTENT_TYPE_SLOT_OPTION,
        ]);
        await fixture.whenStable();

        expect(component.modalWidth()).toBe('740px');
    });

    it('should submit the slot card like any other', async () => {
        fixture.componentRef.setInput('options', [
            ...CONTENT_TYPE_OPTIONS,
            CONTENT_TYPE_SLOT_OPTION,
        ]);
        await fixture.whenStable();
        const emitted: string[] = [];
        component.confirm.subscribe((value) => emitted.push(value));

        component.onSelect(CONTENT_TYPE_SLOT_OPTION);
        component.onSubmit();

        expect(emitted).toEqual(['slot']);
    });
});
