import { ComponentFixture, TestBed } from '@angular/core/testing';

import { ConfirmationModalComponent } from './confirmation-modal.component';

describe('ConfirmationModalComponent', () => {
    let component: ConfirmationModalComponent;
    let fixture: ComponentFixture<ConfirmationModalComponent>;

    beforeEach(async () => {
        await TestBed.configureTestingModule({
            imports: [ConfirmationModalComponent],
        }).compileComponents();

        fixture = TestBed.createComponent(ConfirmationModalComponent);
        // `isVisible` is `input.required` and the constructor effect reads it, so it has to be
        // set before the first change detection or the effect throws NG0950.
        fixture.componentRef.setInput('isVisible', false);
        component = fixture.componentInstance;
        fixture.detectChanges();
    });

    it('should create', () => {
        expect(component).toBeTruthy();
    });

    describe('action buttons', () => {
        /** Opens the modal on a type that renders both actions. */
        const openWithBothActions = async (): Promise<void> => {
            fixture.componentRef.setInput('isVisible', true);
            fixture.componentRef.setInput('type', 'warning');
            fixture.componentRef.setInput('showCancelButton', true);
            fixture.componentRef.setInput('confirmText', 'Discard Changes');
            fixture.componentRef.setInput('cancelText', 'Keep Editing');
            fixture.detectChanges();
            await fixture.whenStable();
        };

        const buttons = (): HTMLElement[] =>
            Array.from(fixture.nativeElement.querySelectorAll('.confirmation-modal__button'));

        /**
         * The pantry stamps `btn--<variant>` onto the inner native button, alongside its size and
         * alignment classes — so this asks about one variant rather than reading "the" btn class.
         */
        const hasVariant = (host: HTMLElement, variant: string): boolean =>
            host.querySelector('button')?.classList.contains(`btn--${variant}`) ?? false;

        it('renders cancel before confirm', async () => {
            await openWithBothActions();

            const labels = buttons().map((b) => b.textContent?.trim());
            expect(labels).toEqual(['Keep Editing', 'Discard Changes']);
        });

        it('gives the cancel button the neutral fill by default', async () => {
            await openWithBothActions();

            expect(hasVariant(buttons()[0], 'accent')).toBe(false);
            expect(hasVariant(buttons()[0], 'custom-color')).toBe(true);
        });

        it('gives confirm the gradient while a cancel sits beside it', async () => {
            await openWithBothActions();

            expect(hasVariant(buttons()[1], 'primary')).toBe(true);
            expect(hasVariant(buttons()[1], 'accent')).toBe(false);
            expect(hasVariant(buttons()[1], 'custom-color')).toBe(false);
        });

        it('keeps the same pairing when emphasizeConfirm is set', async () => {
            await openWithBothActions();
            fixture.componentRef.setInput('emphasizeConfirm', true);
            fixture.detectChanges();
            await fixture.whenStable();

            expect(hasVariant(buttons()[1], 'custom-color')).toBe(false);
            expect(hasVariant(buttons()[0], 'custom-color')).toBe(true);
        });

        /**
         * The gradient fill and the neutral grey are both `variant: 'primary'` — the pantry only
         * tells them apart by `btn--custom-color`, which the grey carries and the gradient does not.
         */
        it('gives the emphasised action the gradient when gradientAction is set', async () => {
            await openWithBothActions();
            fixture.componentRef.setInput('emphasizeConfirm', true);
            fixture.componentRef.setInput('gradientAction', true);
            fixture.detectChanges();
            await fixture.whenStable();

            expect(hasVariant(buttons()[1], 'primary')).toBe(true);
            expect(hasVariant(buttons()[1], 'accent')).toBe(false);
            expect(hasVariant(buttons()[1], 'custom-color')).toBe(false);
            expect(hasVariant(buttons()[0], 'custom-color')).toBe(true);
        });

        it('gives confirm the danger variant for a delete modal', async () => {
            await openWithBothActions();
            fixture.componentRef.setInput('type', 'delete');
            fixture.detectChanges();
            await fixture.whenStable();

            expect(hasVariant(buttons()[1], 'danger')).toBe(true);
            expect(hasVariant(buttons()[0], 'custom-color')).toBe(true);
        });

        it('gives confirm the danger variant when dangerConfirm is set', async () => {
            await openWithBothActions();
            fixture.componentRef.setInput('type', 'warning');
            fixture.componentRef.setInput('showCancelButton', true);
            fixture.componentRef.setInput('dangerConfirm', true);
            fixture.detectChanges();
            await fixture.whenStable();

            expect(hasVariant(buttons()[1], 'danger')).toBe(true);
            expect(hasVariant(buttons()[0], 'custom-color')).toBe(true);
        });

        it('omits cancel for an acknowledgement-only modal', async () => {
            fixture.componentRef.setInput('isVisible', true);
            fixture.componentRef.setInput('type', 'success');
            fixture.detectChanges();
            await fixture.whenStable();

            expect(buttons().length).toBe(1);
        });

        it('gives confirm the gradient when it is the only action', async () => {
            fixture.componentRef.setInput('isVisible', true);
            fixture.componentRef.setInput('type', 'success');
            fixture.componentRef.setInput('confirmText', 'Ok');
            fixture.detectChanges();
            await fixture.whenStable();

            expect(hasVariant(buttons()[0], 'primary')).toBe(true);
            expect(hasVariant(buttons()[0], 'accent')).toBe(false);
            expect(hasVariant(buttons()[0], 'custom-color')).toBe(false);
        });
    });
});
