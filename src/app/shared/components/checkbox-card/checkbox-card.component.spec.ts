import { provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { CheckboxCardComponent } from './checkbox-card.component';

describe('CheckboxCardComponent', () => {
    it('toggles when the card is clicked', () => {
        TestBed.configureTestingModule({
            imports: [CheckboxCardComponent],
            providers: [provideZonelessChangeDetection()],
        });
        const fixture = TestBed.createComponent(CheckboxCardComponent);
        fixture.componentRef.setInput('label', 'Replace the current checklist');
        fixture.detectChanges();
        const card = fixture.nativeElement.querySelector(
            '[data-testid="checkbox-card"]',
        ) as HTMLElement;

        card.click();
        fixture.detectChanges();

        expect(fixture.componentInstance.checked()).toBe(true);
        expect(card.classList.contains('checkbox-card--selected')).toBe(true);
    });
});
