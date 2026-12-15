import { provideZonelessChangeDetection } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';

import { HideTemplateModalComponent } from './hide-template-modal.component';

describe('HideTemplateModalComponent', () => {
    let fixture: ComponentFixture<HideTemplateModalComponent>;
    let cmp: HideTemplateModalComponent;

    const pick = (ids: string[]): void =>
        cmp['selectedDealers'].set(ids.map((id) => ({ label: id, value: id })));

    beforeEach(async () => {
        await TestBed.configureTestingModule({
            imports: [HideTemplateModalComponent],
            providers: [provideZonelessChangeDetection()],
        }).compileComponents();

        fixture = TestBed.createComponent(HideTemplateModalComponent);
        cmp = fixture.componentInstance;
        fixture.componentRef.setInput('templateName', 'Dean Template');
        fixture.componentRef.setInput('hiddenDealerIds', ['dealer-1']);
        fixture.detectChanges();
        await fixture.whenStable();
    });

    it('shows which template is being hidden', () => {
        const name = document.querySelector('[data-testid="hide-template-name"]');
        expect(name?.textContent).toContain('Dean Template');
    });

    it('starts from the dealers the template is already hidden from', () => {
        expect(cmp['selectedDealerIds']()).toEqual(['dealer-1']);
        expect(cmp['selectedDealerNames']()).toEqual(['Acme Media Group']);
    });

    it('emits the picked dealers on Hide', () => {
        const emitted: string[][] = [];
        cmp.hide.subscribe((ids) => emitted.push(ids));

        pick(['dealer-2', 'dealer-3']);
        cmp['onHide']();

        expect(emitted).toEqual([['dealer-2', 'dealer-3']]);
    });

    it('keeps Hide disabled until a dealer is picked', () => {
        const emitted: string[][] = [];
        cmp.hide.subscribe((ids) => emitted.push(ids));

        pick([]);
        cmp['onHide']();

        expect(cmp['canHide']()).toBe(false);
        expect(emitted).toEqual([]);
    });

    it('[E4] falls back to the raw id for a dealer not in the dealer options', () => {
        pick(['unknown-dealer']);

        expect(cmp['selectedDealerNames']()).toEqual(['unknown-dealer']);
    });

    it("[E6] onAction('confirm') emits the picked dealers via onHide", () => {
        const emitted: string[][] = [];
        cmp.hide.subscribe((ids) => emitted.push(ids));
        pick(['dealer-2']);

        cmp['onAction']('confirm');

        expect(emitted).toEqual([['dealer-2']]);
    });

    it("[E7] onAction('cancel') emits closed and does not emit hide", () => {
        const closed = vi.fn();
        const hide = vi.fn();
        cmp.closed.subscribe(closed);
        cmp.hide.subscribe(hide);

        cmp['onAction']('cancel');

        expect(closed).toHaveBeenCalled();
        expect(hide).not.toHaveBeenCalled();
    });
});
