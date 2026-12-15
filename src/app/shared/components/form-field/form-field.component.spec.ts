import { provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { FormFieldComponent } from './form-field.component';

describe('FormFieldComponent', () => {
    function mount(inputs: Record<string, unknown>) {
        TestBed.configureTestingModule({
            imports: [FormFieldComponent],
            providers: [provideZonelessChangeDetection()],
        });
        const fixture = TestBed.createComponent(FormFieldComponent);
        Object.entries(inputs).forEach(([key, value]) => fixture.componentRef.setInput(key, value));
        fixture.detectChanges();
        return fixture.nativeElement as HTMLElement;
    }

    it('shows the label', () => {
        expect(mount({ label: 'State' }).textContent).toContain('State');
    });

    it('shows the error in place of the hint', () => {
        const el = mount({ label: 'State', hint: 'Pick one', error: 'Required' });
        expect(el.querySelector('[data-testid="form-field-error"]')).not.toBeNull();
        expect(el.querySelector('[data-testid="form-field-hint"]')).toBeNull();
    });

    it('shows the hint when there is no error', () => {
        const el = mount({ label: 'State', hint: 'Pick one' });
        expect(el.querySelector('[data-testid="form-field-hint"]')?.textContent).toContain(
            'Pick one',
        );
    });
});
