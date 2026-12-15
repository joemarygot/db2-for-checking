/** Angular Imports */
import { isPlatformBrowser } from '@angular/common';
import { Injectable, PLATFORM_ID, computed, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { Observable, forkJoin, map, of, timer } from 'rxjs';

/** Core Imports */
import { MOCK_AUTH_USERS, MockRoleKey } from '@core/mocks/auth.mock';
import { mockDealerAccount } from '@core/mocks/people.mock';
import { ImpersonationContext } from '@core/services/impersonation/impersonation.interfaces';
import { ImpersonationStore } from '@core/services/impersonation/impersonation.store';
import { AUTH_LOADER_MIN_DISPLAY_MS } from '@shared/constants';
import { AuthUser } from './auth.interface';

/** Storage key holding the signed-in mock user. */
const USER_TRAITS_KEY = 'ntv_user_traits';

/**
 * Mock authentication service for the UI-only build.
 *
 * Signing in picks a preset mock user and stores it in `sessionStorage` and `localStorage`.
 * There is no backend or identity provider; the public API matches the real service so guards
 * and components keep working unchanged.
 */
@Injectable({
    providedIn: 'root',
})
export class AuthService {
    /** Platform ID to check if running in browser. */
    private readonly platformId = inject(PLATFORM_ID);

    /** Router instance for navigation. */
    private readonly router = inject(Router);

    /** Store exposing the active dealer-impersonation session. */
    private readonly impersonationStore = inject(ImpersonationStore);

    /** Internal signal raised when another tab logs out. */
    private readonly _showLogoutNoticeModal = signal<boolean>(false);

    /** Whether the cross-tab logout notice modal should be shown. */
    public readonly showLogoutNoticeModal = this._showLogoutNoticeModal.asReadonly();

    /** Internal signal raised once this tab learns its session is gone. */
    private readonly _isSessionEnded = signal<boolean>(false);

    /** Whether the session has ended; lets route guards allow the redirect to `/login`. */
    public readonly isSessionEnded = this._isSessionEnded.asReadonly();

    /** Internal signal raised for the duration of an interactive sign-out. */
    private readonly _isSigningOut = signal<boolean>(false);

    /** Whether a sign-out is in flight. */
    public readonly isSigningOut = this._isSigningOut.asReadonly();

    /** BroadcastChannel used to signal logout across tabs. */
    private _logoutChannel: BroadcastChannel | null = null;

    /** Wires up cross-tab session synchronization in the browser. */
    constructor() {
        if (isPlatformBrowser(this.platformId)) {
            window.addEventListener('storage', (event) => {
                if (event.key === USER_TRAITS_KEY && !event.newValue) {
                    this.raiseLogoutNotice();
                }
            });

            if (typeof BroadcastChannel !== 'undefined') {
                this._logoutChannel = new BroadcastChannel('ntv-auth');
                this._logoutChannel.addEventListener('message', (event) => {
                    if (event.origin === window.location.origin && event.data?.type === 'logout') {
                        this.raiseLogoutNotice();
                    }
                });
            }
        }
    }

    /** Tells every other tab on this origin that the user logged out. */
    public broadcastLogout(): void {
        this._logoutChannel?.postMessage({ type: 'logout' });
    }

    /** Raises the logout notice here and in every other tab. */
    public notifySessionExpired(): void {
        this.raiseLogoutNotice();
        this.broadcastLogout();
    }

    /** Marks the session ended and opens the logout notice modal. */
    private raiseLogoutNotice(): void {
        this._isSessionEnded.set(true);
        this._showLogoutNoticeModal.set(true);
    }

    /** Dismisses the logout notice, clears local auth and goes to `/login`. */
    public dismissLogoutNotice(): void {
        this._isSessionEnded.set(true);
        this._showLogoutNoticeModal.set(false);
        this.clearAuthentication();
        this.router.navigate(['/login']);
    }

    /** Internal signal tracking whether a user is signed in. */
    private readonly _isAuthenticated = signal<boolean>(false);

    /** Whether a user is signed in. */
    public readonly isAuthenticated = this._isAuthenticated.asReadonly();

    /** Internal signal holding the signed-in user traits. */
    private readonly _userTraits = signal<unknown>(this.readStoredTraits());

    /** Signed-in user traits with the dealer-impersonation overlay applied. */
    public readonly userTraits = computed<unknown>(() => {
        const real = this._userTraits();
        const ctx = this.impersonationStore.context();
        if (!ctx) {
            return real;
        }
        return this.applyImpersonationOverride(real, ctx);
    });

    /**
     * Reads the stored user traits.
     *
     * @returns The parsed traits, or null when absent or invalid.
     */
    private readStoredTraits(): unknown {
        if (!isPlatformBrowser(this.platformId)) return null;
        const data =
            sessionStorage.getItem(USER_TRAITS_KEY) ?? localStorage.getItem(USER_TRAITS_KEY);
        if (!data) return null;
        try {
            return JSON.parse(data);
        } catch {
            return null;
        }
    }

    /** Internal signal holding the signed-in user. */
    private readonly _user = signal<AuthUser | null>(null);

    /** Signed-in user. */
    public readonly user = this._user.asReadonly();

    /** Whether the user traits have been loaded. */
    public readonly isRoleReady = computed<boolean>(() => this.userTraits() !== null);

    /** Role name of the effective user, honoring impersonation. */
    public readonly effectiveRoleName = computed<string | null>(
        () => (this.userTraits() as AuthUser | null)?.data?.roleName?.trim() || null,
    );

    /** Whether the effective role is scoped to a single dealer. */
    public readonly isDealerScoped = computed<boolean>(() => {
        const role = this.effectiveRoleName()?.toLowerCase();
        if (!role) return true;
        return role === 'dealer' || role === 'dealer admin';
    });

    /** Whether the effective role is Super Admin. */
    public readonly isSuperAdmin = computed<boolean>(
        () => this.effectiveRoleName()?.toLowerCase().replace(/\s+/g, '') === 'superadmin',
    );

    /**
     * Gets the effective user id.
     *
     * @returns The user id, or null.
     */
    public getUserId(): string | null {
        return (this.userTraits() as AuthUser | null)?.data?.userId?.trim() || null;
    }

    /**
     * Signs in as a preset mock user and navigates to the dashboard.
     *
     * @param roleKey - Mock role to sign in as.
     */
    public login(roleKey: MockRoleKey = 'superAdmin'): void {
        this.setAuthenticated(MOCK_AUTH_USERS[roleKey]);
        this.router.navigate(['/dashboard']);
    }

    /**
     * Reads auth state from storage and syncs the signals.
     *
     * @returns True when a user is signed in.
     */
    public checkAuthStatus(): boolean {
        if (!isPlatformBrowser(this.platformId)) {
            return false;
        }
        const userTraits =
            sessionStorage.getItem(USER_TRAITS_KEY) ?? localStorage.getItem(USER_TRAITS_KEY);
        if (userTraits && !sessionStorage.getItem(USER_TRAITS_KEY)) {
            sessionStorage.setItem(USER_TRAITS_KEY, userTraits);
        }
        const isAuth = !!userTraits;

        if (isAuth && userTraits) {
            try {
                this._user.set(JSON.parse(userTraits) as AuthUser);
            } catch {
                this._user.set(null);
            }
        } else {
            this._user.set(null);
        }

        this._isAuthenticated.set(isAuth);
        return isAuth;
    }

    /**
     * Stores the user traits and marks the session authenticated.
     *
     * @param userTraits - The signed-in user payload.
     */
    public setAuthenticated(userTraits: AuthUser): void {
        if (!isPlatformBrowser(this.platformId)) {
            return;
        }
        const serialized = JSON.stringify(userTraits);
        sessionStorage.setItem(USER_TRAITS_KEY, serialized);
        localStorage.setItem(USER_TRAITS_KEY, serialized);
        this._userTraits.set(userTraits);
        this._user.set(userTraits);
        this._isAuthenticated.set(true);
        this._isSessionEnded.set(false);
    }

    /** Clears stored traits and resets the auth signals. */
    public clearAuthentication(): void {
        if (!isPlatformBrowser(this.platformId)) {
            return;
        }
        sessionStorage.removeItem(USER_TRAITS_KEY);
        this._user.set(null);
        localStorage.removeItem(USER_TRAITS_KEY);
        this._userTraits.set(null);
        this._isAuthenticated.set(false);
    }

    /**
     * Gets the stored user traits with the impersonation overlay applied.
     *
     * @returns The traits, or null when signed out.
     */
    public getUserTraits<T = AuthUser>(): T | null {
        if (!isPlatformBrowser(this.platformId)) {
            return null;
        }
        const data =
            sessionStorage.getItem(USER_TRAITS_KEY) ?? localStorage.getItem(USER_TRAITS_KEY);
        if (!data) {
            return null;
        }
        let real: T;
        try {
            real = JSON.parse(data) as T;
        } catch {
            return null;
        }
        const ctx = this.impersonationStore.context();
        if (!ctx) {
            return real;
        }
        return this.applyImpersonationOverride(real as unknown, ctx) as T;
    }

    /**
     * Overlays Dealer role fields on the real traits during impersonation.
     *
     * @param real - The real user traits.
     * @param ctx - The active impersonation context.
     * @returns The overlaid traits.
     */
    private applyImpersonationOverride(real: unknown, ctx: ImpersonationContext): unknown {
        if (!real || typeof real !== 'object') {
            return real;
        }
        const source = real as { data?: Record<string, unknown> } & Record<string, unknown>;
        const data = source.data && typeof source.data === 'object' ? source.data : {};
        const account = mockDealerAccount(ctx.dealerId);
        return {
            ...source,
            data: {
                ...data,
                ...(account
                    ? {
                          userId: ctx.dealerId,
                          firstName: account.firstName,
                          lastName: account.lastName,
                          userName: account.alias,
                          emailAddress:
                              `${account.firstName}.${account.lastName}@example.com`.toLowerCase(),
                      }
                    : {}),
                roleName: 'Dealer',
                roleCode: 'dealer',
                clientTypeName: 'dealer',
            },
        };
    }

    /**
     * Clears the local session.
     *
     * @returns Stream emitting true.
     */
    public serverLogout(): Observable<boolean> {
        this.clearAuthentication();
        return of(true);
    }

    /**
     * Signs out after the minimum loader time and navigates to `/login`.
     *
     * @returns Stream emitting true when sign-out completes.
     */
    public logout(): Observable<boolean> {
        if (!isPlatformBrowser(this.platformId)) {
            return of(false);
        }

        this._isSigningOut.set(true);
        this.clearAuthentication();
        this.broadcastLogout();

        return forkJoin([of(true), timer(AUTH_LOADER_MIN_DISPLAY_MS)]).pipe(
            map(([succeeded]) => {
                this._isSigningOut.set(false);
                this.router.navigate(['/login']);
                return succeeded;
            }),
        );
    }

    /**
     * Mock of the resend-verification-email call.
     *
     * @returns Stream emitting null.
     */
    public resendEmailVerification<T = string>(): Observable<T | null> {
        return of(null);
    }

    /**
     * Mock of the email-verification cooldown lookup.
     *
     * @returns Stream emitting a zero TTL.
     */
    public getEmailVerificationExpiry<T = string>(): Observable<T | null> {
        return of({ data: { ttl: 0 } } as T);
    }

    /**
     * Mock of the change-password cooldown lookup.
     *
     * @returns Stream emitting a zero TTL.
     */
    public getChangePasswordExpiry<T = string>(): Observable<T | null> {
        return of({ data: { ttl: 0 } } as T);
    }

    /**
     * Gets the change-password cooldown.
     *
     * @returns Stream emitting the remaining TTL in seconds.
     */
    public getChangePasswordCooldownTtl(): Observable<{ ttl: number }> {
        return of({ ttl: 0 });
    }

    /**
     * Mock of the session-status probe.
     *
     * @returns Stream emitting whether a session exists.
     */
    public getSessionStatus(): Observable<{ hasSession: boolean }> {
        return of({ hasSession: this.checkAuthStatus() });
    }

    /**
     * Mock of the change-password request.
     *
     * @returns Stream emitting null.
     */
    public changePassword<T = unknown>(): Observable<T | null> {
        return of(null);
    }

    /**
     * Mock of sending a change-password email for the current user.
     *
     * @returns Stream emitting the cooldown TTL.
     */
    public initiateChangePasswordEmailWithCooldown(): Observable<{ ttl: number }> {
        return of({ ttl: 0 });
    }

    /**
     * Mock of sending a password-reset email for another user.
     *
     * @param _userId - Target user id.
     * @returns Stream emitting the cooldown TTL.
     */
    public initiatePasswordResetEmailForUserWithCooldown(
        _userId: string,
    ): Observable<{ ttl: number }> {
        return of({ ttl: 0 });
    }

    /**
     * Mock of the token refresh call.
     *
     * @returns Stream emitting null.
     */
    public refreshAccessToken<T = unknown>(): Observable<T | null> {
        return of(null);
    }

    /**
     * Gets the signed-in user payload.
     *
     * @returns Stream emitting the stored traits, or null.
     */
    public getCurrentUser<T = unknown>(): Observable<T | null> {
        return of(this.getUserTraits<unknown>() as T | null);
    }

    /**
     * Checks whether a mock session exists.
     *
     * @returns Stream emitting true when signed in.
     */
    public verifyAuthWithBackend(): Observable<boolean> {
        return of(this.checkAuthStatus());
    }
}
