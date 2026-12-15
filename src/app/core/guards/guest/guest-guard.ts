/** Angular Imports */
import { isPlatformServer } from '@angular/common';
import { inject, PLATFORM_ID } from '@angular/core';
import { CanMatchFn, Router } from '@angular/router';
import { map } from 'rxjs';

/** Local Imports */
import { AuthService } from '@core/services/auth/auth.service';

/**
 * Route guard that allows access only to unauthenticated users.
 *
 * @param route - The activated route snapshot
 * @param segments - The URL segments
 * @returns {boolean | UrlTree | Observable<boolean | UrlTree>} True if user is NOT authenticated, otherwise redirects to root
 *
 * @remarks
 * This is a functional guard (Angular 15+) used with `canMatch`.
 * Prevents authenticated users from accessing public pages like login.
 * Redirects authenticated users to dashboard.
 */
export const guestGuard: CanMatchFn = (route, segments) => {
    /**
     * Authentication service instance
     * @type {AuthService}
     */
    const authService: AuthService = inject(AuthService);

    /**
     * Router service for navigation
     * @type {Router}
     */
    const router: Router = inject(Router);

    const platformId = inject(PLATFORM_ID);

    // On the server, we don't know the auth state. Return false so we fall back
    // to the CheckingSessionComponent and avoid a flash of the login page for auth'd users.
    if (isPlatformServer(platformId)) {
        return false;
    }

    const isAuthenticated = authService.checkAuthStatus();

    if (isAuthenticated) {
        return router.createUrlTree(['/dashboard']);
    }

    return authService.verifyAuthWithBackend().pipe(
        map((isAuth) => {
            if (isAuth) {
                return router.createUrlTree(['/dashboard']);
            }
            return true;
        }),
    );
};
