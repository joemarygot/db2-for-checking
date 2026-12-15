/** Angular Imports */
import { inject } from '@angular/core';
import { CanDeactivateFn } from '@angular/router';

/** Local Imports */
import { AuthService } from '@core/services/auth/auth.service';

/**
 * Contract for a component that wants a chance to block/confirm navigation away from it.
 *
 * @remarks
 * Implemented by wizard-style components (e.g. create-channel, create-collection) that keep
 * draft state in a singleton service and need to warn about unsaved changes, or block
 * navigation while a submission is in flight, before the router destroys them.
 */
export interface CanComponentDeactivate {
    canDeactivate(): boolean | Promise<boolean>;

    /**
     * Throws the draft away without asking, for when the user must leave regardless — the
     * session has ended. Keeps a draft from carrying over to whoever signs in next.
     */
    discardDraft?(): void;
}

/**
 * Generic functional route guard that defers to the activated component's own
 * `canDeactivate()` method.
 *
 * @param component - The component instance currently activated on the route being left.
 * @returns Whatever the component's own `canDeactivate()` resolves to, or `true` when the
 * component doesn't implement the contract (nothing to guard).
 *
 * @remarks
 * Without this wired into a route's `canDeactivate` array, a component's own
 * `canDeactivate()` method is dead code: the router never calls it, so neither the
 * unsaved-changes confirmation nor any draft-state reset on confirm ever runs.
 *
 * Once the session has ended (expired, or ended in another tab) the guard always lets the
 * user go, discarding the draft instead of asking: the unsaved-changes modal's Cancel would
 * otherwise keep a logged-out user on the page.
 */
export const canDeactivateGuard: CanDeactivateFn<CanComponentDeactivate> = (component) => {
    if (inject(AuthService).isSessionEnded()) {
        component.discardDraft?.();
        return true;
    }

    return component.canDeactivate ? component.canDeactivate() : true;
};
