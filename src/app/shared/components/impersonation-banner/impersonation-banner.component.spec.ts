import { provideZonelessChangeDetection } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { of } from 'rxjs';
import { vi } from 'vitest';

import { ImpersonationService } from '@core/services/impersonation/impersonation.service';
import { ImpersonationStore } from '@core/services/impersonation/impersonation.store';

import { ImpersonationBannerComponent } from './impersonation-banner.component';

describe('ImpersonationBannerComponent', () => {
    let fixture: ComponentFixture<ImpersonationBannerComponent>;
    let component: ImpersonationBannerComponent;
    let store: ImpersonationStore;
    let service: { stop: ReturnType<typeof vi.fn> };

    /** Finds an element by its `data-testid`. */
    const q = <T extends HTMLElement = HTMLElement>(id: string): T | null =>
        document.querySelector(`[data-testid="${id}"]`);

    /** Re-renders the banner. */
    const render = async (): Promise<void> => {
        fixture.detectChanges();
        await fixture.whenStable();
    };

    beforeEach(async () => {
        sessionStorage.clear();
        service = { stop: vi.fn().mockReturnValue(of(undefined)) };

        await TestBed.configureTestingModule({
            imports: [ImpersonationBannerComponent],
            providers: [
                provideZonelessChangeDetection(),
                { provide: ImpersonationService, useValue: service },
            ],
        }).compileComponents();

        store = TestBed.inject(ImpersonationStore);
        store.setContext({
            dealerId: 'dealer-1',
            dealerName: 'Ibanez Lighting Inc.',
            dealerAlias: '001-IBNLI',
            startedAt: Date.now(),
            sessionId: 'session-1',
        });
        store.setElapsed(7);
        store.addAction("Logged in to Ibanez Lighting Inc.'s account");
        store.addAction('Opened Dashboard');

        fixture = TestBed.createComponent(ImpersonationBannerComponent);
        component = fixture.componentInstance;
        await render();
    });

    afterEach(() => {
        fixture.destroy();
        store.clear();
    });

    it('shows the timer, who is signed in on the controls header and the red border', () => {
        expect(q('impersonation-timer')?.textContent?.replace(/\s/g, '')).toBe('00:00:07');
        expect(q('impersonation-controls-toggle')?.getAttribute('title')).toBe(
            'Signed in as Ibanez Lighting Inc. (001-IBNLI)',
        );
        expect(q('impersonation-border')).not.toBeNull();
    });

    it('drags from the timer card but not from the End button', () => {
        const stop = q('impersonation-stop-button');
        stop?.dispatchEvent(new PointerEvent('pointerdown', { bubbles: true, clientX: 5 }));
        window.dispatchEvent(new PointerEvent('pointermove', { clientX: 40, clientY: 40 }));
        expect(component.position()).toBeNull();

        q('impersonation-timer-pill')?.dispatchEvent(
            new PointerEvent('pointerdown', { bubbles: true, clientX: 5, clientY: 5 }),
        );
        window.dispatchEvent(new PointerEvent('pointermove', { clientX: 60, clientY: 60 }));
        window.dispatchEvent(new PointerEvent('pointerup'));
        expect(component.position()).not.toBeNull();
    });

    it('lists recent actions newest first once the controls open', async () => {
        expect(q('impersonation-controls-menu')).toBeNull();
        q('impersonation-controls-toggle')?.click();
        await render();
        const items = Array.from(
            q('impersonation-recent-actions')?.querySelectorAll('li') ?? [],
        ).map((item) => item.textContent ?? '');
        expect(items[0]).toContain('Opened Dashboard');
        expect(items[1]).toContain('Logged in to Ibanez Lighting Inc.');
    });

    it('saves a typed note once, empties the box and lists it under Recent Actions', async () => {
        q('impersonation-controls-toggle')?.click();
        await render();
        component.draftNote.set('Checked offline screens');
        component.saveNote();
        await render();

        expect(store.notes()).toEqual(['Checked offline screens']);
        expect(component.draftNote()).toBe('');
        const items = Array.from(
            q('impersonation-recent-actions')?.querySelectorAll('li') ?? [],
        ).map((item) => item.textContent ?? '');
        expect(items.filter((item) => item.includes('Checked offline screens')).length).toBe(1);
        expect(items[0]).toContain('Added Note “Checked offline screens”');
        expect(q('impersonation-note-action-icon')).not.toBeNull();
    });

    it('ignores a blank note and keeps the box as typed', () => {
        component.draftNote.set('   ');
        component.saveNote();
        expect(store.notes()).toEqual([]);
        expect(store.actions().some((action) => action.kind === 'note')).toBe(false);
    });

    it('saves the note when Enter is pressed and keeps the save button off for a blank box', async () => {
        q('impersonation-controls-toggle')?.click();
        await render();
        expect(q<HTMLButtonElement>('impersonation-note-save')?.disabled).toBe(true);

        const input = q<HTMLInputElement>('impersonation-note-input');
        input!.value = 'Reset the schedule';
        input!.dispatchEvent(new Event('input'));
        await render();
        expect(q<HTMLButtonElement>('impersonation-note-save')?.disabled).toBe(false);

        input!.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter' }));
        await render();
        expect(store.notes()).toEqual(['Reset the schedule']);
    });

    it('opens End Impersonate Session filled with the notes, and ends with what is typed', async () => {
        store.addNote('First note');
        q('impersonation-stop-button')?.click();
        await render();
        expect(component.endNotes()).toBe('First note');

        component.endNotes.set('Final notes');
        component.endSession();
        expect(service.stop).toHaveBeenCalledWith('manual', 'Final notes');
        expect(component.isEndModalOpen()).toBe(false);
    });

    it('keeps the session running when the end modal is cancelled', () => {
        component.openEndModal();
        component.closeEndModal();
        expect(component.isEndModalOpen()).toBe(false);
        expect(service.stop).not.toHaveBeenCalled();
    });
});
