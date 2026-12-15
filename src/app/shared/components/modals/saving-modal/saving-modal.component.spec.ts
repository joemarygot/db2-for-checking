import { ComponentFixture, TestBed } from '@angular/core/testing';

import { SavingModalComponent } from './saving-modal.component';

describe('SavingModalComponent', () => {
    let component: SavingModalComponent;
    let fixture: ComponentFixture<SavingModalComponent>;

    beforeEach(async () => {
        await TestBed.configureTestingModule({
            imports: [SavingModalComponent],
        }).compileComponents();

        fixture = TestBed.createComponent(SavingModalComponent);
        component = fixture.componentInstance;
        fixture.detectChanges();
    });

    it('should create', () => {
        expect(component).toBeTruthy();
    });

    describe('icon variant', () => {
        beforeEach(() => {
            fixture.componentRef.setInput('isVisible', true);
            fixture.detectChanges();
        });

        it('shows the loading animation when no icon is given', () => {
            const el: HTMLElement = fixture.nativeElement;

            expect(el.querySelector('[data-testid="saving-modal-animation"]')).not.toBeNull();
            expect(el.querySelector('[data-testid="saving-modal-icon"]')).toBeNull();
        });

        it('shows the sprite icon instead of the animation when one is given', () => {
            fixture.componentRef.setInput('icon', 'screenshot');
            fixture.detectChanges();
            const el: HTMLElement = fixture.nativeElement;

            expect(el.querySelector('[data-testid="saving-modal-icon"]')).not.toBeNull();
            expect(el.querySelector('[data-testid="saving-modal-animation"]')).toBeNull();
            expect(el.querySelector('use')?.getAttribute('href')).toContain('#screenshot');
        });

        it('[NTV-566 E6] applies the icon card and title classes only when an icon is given', () => {
            const el: HTMLElement = fixture.nativeElement;
            const card = (): Element | null => el.querySelector('[data-testid="saving-modal"]');
            const title = (): Element | null => el.querySelector('.saving-modal__title');

            expect(card()?.classList.contains('saving-modal--icon')).toBe(false);
            expect(title()?.classList.contains('saving-modal__title--icon')).toBe(false);

            fixture.componentRef.setInput('icon', 'power');
            fixture.detectChanges();

            expect(card()?.classList.contains('saving-modal--icon')).toBe(true);
            expect(title()?.classList.contains('saving-modal__title--icon')).toBe(true);
        });
    });
});
