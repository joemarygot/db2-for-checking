import { provideZonelessChangeDetection } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { vi } from 'vitest';

import { ImpersonateModalComponent } from './impersonate-modal.component';

/** Dealer shown in the confirmation. */
const DEALER = {
    dealerId: 'dealer-1',
    businessName: 'Ibanez Lighting Inc.',
    status: 'Active',
    dealerAlias: '001-IBNLI',
    address: 'Tuscaloosa, AL',
    activeHosts: 40,
    licenses: 97,
};

describe('ImpersonateModalComponent', () => {
    let component: ImpersonateModalComponent;
    let fixture: ComponentFixture<ImpersonateModalComponent>;

    /** Finds an element by its `data-testid`. */
    const q = <T extends HTMLElement = HTMLElement>(id: string): T | null =>
        document.querySelector(`[data-testid="${id}"]`);

    /** Finds the native button inside a pantry button's `data-testid` host. */
    const btn = (id: string): HTMLButtonElement | null =>
        document.querySelector(`[data-testid="${id}"] button`);

    beforeEach(async () => {
        await TestBed.configureTestingModule({
            imports: [ImpersonateModalComponent],
            providers: [provideZonelessChangeDetection()],
        }).compileComponents();

        fixture = TestBed.createComponent(ImpersonateModalComponent);
        component = fixture.componentInstance;
        fixture.componentRef.setInput('dealer', DEALER);
        fixture.componentRef.setInput('isVisible', true);
        fixture.detectChanges();
        await fixture.whenStable();
    });

    afterEach(() => fixture.destroy());

    it('asks "Impersonate Account?" and warns that the session is logged', () => {
        expect(q('confirmation-modal-title')?.textContent?.trim()).toBe('Impersonate Account?');
        expect(q('confirmation-modal-icon')).not.toBeNull();
        expect(q('confirmation-modal-message')?.textContent).toContain(
            "You are about to access this user's account",
        );
        expect(q('confirmation-modal-message')?.textContent).toContain(
            'This session will be logged',
        );
    });

    it('keeps Impersonate off until the acknowledgement is ticked', async () => {
        expect(btn('confirmation-modal-confirm')?.disabled).toBe(true);
        component.acknowledged.set(true);
        fixture.detectChanges();
        await fixture.whenStable();
        expect(btn('confirmation-modal-confirm')?.disabled).toBe(false);
    });

    it('emits the dealer on Impersonate and nothing on Cancel', async () => {
        const confirm = vi.fn();
        const cancel = vi.fn();
        component.confirm.subscribe(confirm);
        component.cancel.subscribe(cancel);

        component.acknowledged.set(true);
        fixture.detectChanges();
        await fixture.whenStable();
        btn('confirmation-modal-confirm')?.click();
        btn('confirmation-modal-cancel')?.click();

        expect(confirm).toHaveBeenCalledWith(DEALER);
        expect(cancel).toHaveBeenCalledTimes(1);
    });

    it('clears the acknowledgement each time it opens', async () => {
        component.acknowledged.set(true);
        fixture.componentRef.setInput('isVisible', false);
        fixture.detectChanges();
        fixture.componentRef.setInput('isVisible', true);
        fixture.detectChanges();
        await fixture.whenStable();
        expect(component.acknowledged()).toBe(false);
    });
});
