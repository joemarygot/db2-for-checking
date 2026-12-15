import type { MockedObject } from 'vitest';
/** Angular Imports */
import { signal, WritableSignal } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { ActivatedRouteSnapshot, RouterStateSnapshot } from '@angular/router';

/** Local Imports */
import { AuthService } from '@core/services/auth/auth.service';
import { CanComponentDeactivate, canDeactivateGuard } from './can-deactivate.guard';

describe('canDeactivateGuard', () => {
    let isSessionEnded: WritableSignal<boolean>;

    /** A page holding an unsaved draft: it would ask before letting the user leave. */
    const draftPage = (): MockedObject<Required<CanComponentDeactivate>> => {
        const page = {
            canDeactivate: vi.fn().mockName('DraftPage.canDeactivate'),
            discardDraft: vi.fn().mockName('DraftPage.discardDraft'),
        };
        // Stands in for the unsaved-changes modal, answered with Cancel.
        page.canDeactivate.mockResolvedValue(false);
        return page;
    };

    /** Runs the guard for `component`, as the router does when leaving its route. */
    const leave = (component: CanComponentDeactivate) =>
        TestBed.runInInjectionContext(() =>
            canDeactivateGuard(
                component,
                {} as ActivatedRouteSnapshot,
                {} as RouterStateSnapshot,
                { url: '/login' } as RouterStateSnapshot,
            ),
        );

    beforeEach(() => {
        isSessionEnded = signal(false);
        TestBed.configureTestingModule({
            providers: [{ provide: AuthService, useValue: { isSessionEnded } }],
        });
    });

    describe('while signed in', () => {
        it("defers to the page's own unsaved-changes check", async () => {
            const page = draftPage();

            const result = await leave(page);

            expect(page.canDeactivate).toHaveBeenCalled();
            expect(result).toBe(false);
            expect(page.discardDraft).not.toHaveBeenCalled();
        });

        it('lets the user go from a page with nothing to guard', () => {
            expect(leave({} as CanComponentDeactivate)).toBe(true);
        });
    });

    describe('once the session has ended (timed out, or ended in another tab)', () => {
        beforeEach(() => isSessionEnded.set(true));

        it('lets the redirect to Login through without the unsaved-changes popup', () => {
            const page = draftPage();

            const result = leave(page);

            expect(result).toBe(true);
            expect(
                page.canDeactivate,
                'the popup whose Cancel kept the user on the page',
            ).not.toHaveBeenCalled();
        });

        it('discards the draft so it does not carry over to the next sign-in', () => {
            const page = draftPage();

            leave(page);

            expect(page.discardDraft).toHaveBeenCalledTimes(1);
        });

        it('lets a page with no draft hook go too', () => {
            const page = { canDeactivate: vi.fn().mockReturnValue(false) };

            expect(leave(page)).toBe(true);
            expect(page.canDeactivate).not.toHaveBeenCalled();
        });
    });
});
