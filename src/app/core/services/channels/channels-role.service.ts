/** Angular Imports */
import { computed, inject, Injectable } from '@angular/core';

/** Core Imports */
import { AuthUser } from '@core/services/auth/auth.interface';
import { AuthService } from '@core/services/auth/auth.service';

/**
 * @description Role gating for the `/channels` page and its shared gallery.
 *
 * @remarks
 * The source repo derived these five values from a cookie-driven auth service
 * (`isReady`, `isDealerScoped`, `effectiveRoleName`, `getUserId`). This app's
 * {@link AuthService} is Auth0-based and exposes traits instead, so this adapter
 * re-derives the same surface from `authService.userTraits` — which is already
 * impersonation-aware, so an impersonated Dealer session correctly reads as
 * dealer-scoped.
 *
 * Two behaviours are carried over from the source deliberately:
 *
 * 1. {@link isDealerScoped} **fails closed** — an unknown or empty role reads as
 *    dealer-scoped, so a privileged control is never briefly shown to a user who
 *    should not see it.
 * 2. {@link isReady} gates every consumer, so nothing renders off an unresolved
 *    role in the first place. Callers should keep the `&& isReady()` conjunct.
 *
 * @example
 * ```ts
 * public showFullChannelsUi = computed(
 *     () => this._roleService.isReady() && !this._roleService.isDealerScoped(),
 * );
 * ```
 */
@Injectable({ providedIn: 'root' })
export class ChannelsRoleService {
    /** Injected auth service supplying the reactive user traits */
    private readonly _authService = inject(AuthService);

    /** Current user traits, or `null` before they resolve (and during SSR) */
    private readonly _traits = computed(() => this._authService.userTraits() as AuthUser | null);

    /**
     * Whether the role is known.
     *
     * @remarks
     * Traits are read synchronously from session/local storage on the client, so this
     * flips as soon as a signed-in session is present. It stays `false` during SSR.
     */
    public readonly isReady = computed<boolean>(() => this._traits() !== null);

    /** The signed-in user's role name, trimmed; `null` when unknown. */
    public readonly effectiveRoleName = computed<string | null>(
        () => this._traits()?.data?.roleName?.trim() || null,
    );

    /**
     * Whether the session is scoped to a dealer's own channels.
     *
     * @remarks
     * Defaults to `true` for an unknown role — fail closed, matching the source.
     */
    public readonly isDealerScoped = computed<boolean>(() => {
        const role = this.effectiveRoleName()?.toLowerCase();
        if (!role) return true;
        return role === 'dealer' || role === 'dealer admin';
    });

    /** Whether the session is a Super Admin, ignoring case and spacing. */
    public readonly isSuperAdmin = computed<boolean>(() => {
        const role = this.effectiveRoleName()?.toLowerCase().replace(/\s+/g, '');
        return role === 'superadmin';
    });

    /**
     * Returns the signed-in user's id.
     *
     * @returns The user id, or `null` when traits have not resolved.
     */
    public getUserId(): string | null {
        return this._traits()?.data?.userId?.trim() || null;
    }
}
