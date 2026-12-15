/** Angular Imports */
import { isPlatformBrowser } from '@angular/common';
import { Injectable, PLATFORM_ID, inject } from '@angular/core';
import { NavigationEnd, Router } from '@angular/router';
import { Observable, Subscription, catchError, filter, from, of, switchMap, tap } from 'rxjs';

/** Core Imports */
import { AuthService } from '@core/services/auth/auth.service';
import { DealerAdminTabsService } from '@core/services/dealer/dealer-admin-tabs.service';
import { DealerService } from '@core/services/dealer/dealer.service';

/** Shared Imports */
import { ToastService } from '@shared/components/toast/toast.service';

/** Local Imports */
import { ImpersonationContext, ImpersonationEndReason } from './impersonation.interfaces';
import { ImpersonationStore } from './impersonation.store';
import { ScreenRecorder } from './screen-recorder.util';

/** Hard cap on the duration of a single impersonation session (seconds). */
const IMPERSONATION_MAX_SECONDS = 1800;

/** Threshold (seconds remaining) at which a 5-minute warning toast is shown. */
const IMPERSONATION_WARN_5MIN_AT = 300;

/** Threshold (seconds remaining) at which a 1-minute warning toast is shown. */
const IMPERSONATION_WARN_1MIN_AT = 60;

/**
 * Names the page a navigation landed on, for Recent Actions.
 *
 * @param event - The finished navigation.
 * @returns The page name, e.g. `Dashboard` or `Media Library`.
 */
function pageName(event: NavigationEnd): string {
    const segment = event.urlAfterRedirects.split(/[/?#]/).find(Boolean) ?? 'dashboard';
    return segment
        .split('-')
        .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
        .join(' ');
}

/**
 * Input payload accepted by {@link ImpersonationService.start}.
 */
export interface StartImpersonationInput {
    /** Backend identifier of the dealer to impersonate. */
    dealerId: string;

    /** Display name shown in the banner. */
    dealerName: string;

    /** Optional alias shown in the banner. */
    dealerAlias?: string;
}

/**
 * Orchestrates the dealer impersonation flow:
 *
 * - Records an audit row on start/stop.
 * - Initiates screen capture and assembles the resulting `.webm` blob.
 * - Drives the elapsed / remaining-second signals exposed by `ImpersonationStore`.
 * - Shows toast warnings at 5 and 1 minute remaining.
 * - Auto-stops at the 30-minute hard cap.
 * - Installs a `beforeunload` listener so admins are warned before reloading.
 */
@Injectable({ providedIn: 'root' })
export class ImpersonationService {
    private readonly platformId = inject(PLATFORM_ID);
    private readonly isBrowser = isPlatformBrowser(this.platformId);

    private readonly store = inject(ImpersonationStore);
    private readonly toast = inject(ToastService);
    private readonly dealerService = inject(DealerService);
    private readonly adminTabsService = inject(DealerAdminTabsService);
    private readonly authService = inject(AuthService);
    private readonly router = inject(Router);

    /** Records each page opened during the session under Recent Actions. */
    private navigationSub: Subscription | null = null;

    /** Active recorder instance, lifetime equals the impersonation session. */
    private recorder: ScreenRecorder | null = null;

    /** Interval handle for the per-second tick that updates the store counters. */
    private tickHandle: number | null = null;

    /** Tracks whether we have already shown the 5-minute warning this session. */
    private warned5min = false;

    /** Tracks whether we have already shown the 1-minute warning this session. */
    private warned1min = false;

    /** Bound `beforeunload` handler so it can be removed on stop. */
    private readonly beforeUnloadHandler = (event: BeforeUnloadEvent): void => {
        if (!this.store.isActive()) {
            return;
        }
        // Browsers ignore custom text but require both `preventDefault` and a
        // truthy `returnValue` to trigger the native confirm.
        event.preventDefault();
        event.returnValue = '';
    };

    /**
     * Begins an impersonation session for the supplied dealer.
     *
     * @description
     * Order of operations:
     *   1. POST audit row (stubbed for now).
     *   2. Prompt for screen capture and start MediaRecorder.
     *   3. Activate store + install timers + beforeunload.
     *
     * If screen capture is denied or unavailable, the session still starts without
     * a recording and an info toast says so (prototype behavior).
     *
     * @param input - Dealer info to impersonate.
     * @returns Observable that completes once the session is fully active.
     */
    public start(input: StartImpersonationInput): Observable<void> {
        if (this.store.isActive()) {
            this.toast.warning('An impersonation session is already active.');
            return of(void 0);
        }

        return this.dealerService
            .startImpersonateSession(input.dealerId)
            .pipe(
                switchMap(({ sessionId }) =>
                    from(this.beginRecordingAndActivate(input, sessionId)),
                ),
            );
    }

    /**
     * Wraps recorder startup and store activation so a thrown rejection
     * (e.g. user denied screen-share) propagates cleanly to the caller.
     *
     * @param input - Dealer info to impersonate.
     * @param sessionId - Identifier from the audit endpoint.
     * @returns Resolves when recorder is running and store is active.
     */
    private async beginRecordingAndActivate(
        input: StartImpersonationInput,
        sessionId: string,
    ): Promise<void> {
        const recorder = new ScreenRecorder();
        try {
            await recorder.start();
            this.recorder = recorder;
            this.store.setRecording(true);
        } catch {
            this.recorder = null;
            this.toast.info(
                'Screen sharing was not allowed, so this session is not being recorded.',
                'Continuing without recording',
            );
        }

        const ctx: ImpersonationContext = {
            dealerId: input.dealerId,
            dealerName: input.dealerName,
            dealerAlias: input.dealerAlias,
            startedAt: Date.now(),
            sessionId,
        };
        this.store.setContext(ctx);
        this.store.setElapsed(0);
        this.store.setRemaining(IMPERSONATION_MAX_SECONDS);
        this.warned5min = false;
        this.warned1min = false;

        if (this.isBrowser) {
            window.addEventListener('beforeunload', this.beforeUnloadHandler);
        }

        this.store.addAction(`Logged in to ${input.dealerName}'s account`);
        this.trackNavigation();
        this.startTicking();

        // Switch to the dashboard so the dealer-perspective shell renders.
        // Router guards re-evaluate against the now-active impersonation overlay,
        // so admin-only routes start redirecting back to /dashboard automatically.
        this.router.navigateByUrl('/dashboard');
    }

    /**
     * Ends the active impersonation session.
     *
     * @description
     * - Stops the recorder and assembles the final blob.
     * - Uploads the blob (stubbed; triggers a local download in stub mode).
     * - PATCHes the audit row with `endedAt` + reason.
     * - Clears the store + tears down timers + removes `beforeunload`.
     *
     * Safe to call when not active — resolves to a no-op.
     *
     * @param reason - Why the session ended.
     * @param note - Session notes written in the End Impersonate Session modal.
     * @returns Observable that completes when teardown is done.
     */
    public stop(reason: ImpersonationEndReason = 'manual', note?: string): Observable<void> {
        const ctx = this.store.context();
        if (!ctx) {
            return of(void 0);
        }

        const endedAt = new Date();
        const sessionNote = (note ?? this.store.notes().join('\n')).trim();
        const actions = [...this.store.actions()].reverse();
        const user = this.authService.user()?.data;
        const impersonatorName = user ? `${user.firstName} ${user.lastName}`.trim() : 'Admin';

        this.stopTicking();
        this.navigationSub?.unsubscribe();
        this.navigationSub = null;
        if (this.isBrowser) {
            window.removeEventListener('beforeunload', this.beforeUnloadHandler);
        }

        const recorder = this.recorder;
        this.recorder = null;
        this.store.setRecording(false);

        const stopBlob$: Observable<Blob> = recorder
            ? from(recorder.stop())
            : of(new Blob([], { type: 'video/webm' }));

        return stopBlob$.pipe(
            switchMap((blob) =>
                this.dealerService
                    .uploadImpersonateRecording(ctx.dealerId, ctx.sessionId, blob)
                    .pipe(catchError(() => of({ recordingId: '', url: '' }))),
            ),
            switchMap(() =>
                this.dealerService
                    .endImpersonateSession(ctx.dealerId, ctx.sessionId, {
                        endedAt: endedAt.toISOString(),
                        reason,
                    })
                    .pipe(catchError(() => of(void 0))),
            ),
            switchMap(() =>
                this.adminTabsService
                    .createImpersonationLog(ctx.dealerId, {
                        impersonatorName,
                        note: sessionNote,
                        activity: 'Logout',
                        startedAt: new Date(ctx.startedAt).toISOString(),
                        endedAt: endedAt.toISOString(),
                        durationSeconds: Math.max(
                            0,
                            Math.round((endedAt.getTime() - ctx.startedAt) / 1000),
                        ),
                        recordingUrl: null,
                        actions: [
                            ...actions,
                            {
                                occurredAt: endedAt.toISOString(),
                                description: 'Ended impersonation session',
                            },
                        ],
                    })
                    .pipe(catchError(() => of(null))),
            ),
            tap(() => {
                this.store.clear();
                if (reason === 'timeout') {
                    this.toast.info('Impersonation session ended after 30 minutes.');
                } else {
                    this.toast.success(
                        'Logged in the Impersonate Log.',
                        'Impersonation session ended',
                    );
                }
                this.router.navigate(['/dealers', ctx.dealerId], {
                    queryParams: { tab: 'impersonate-log' },
                });
            }),
            switchMap(() => of(void 0)),
        );
    }

    /** Records each page opened while the session runs, e.g. `Opened Dashboard`. */
    private trackNavigation(): void {
        this.navigationSub?.unsubscribe();
        this.navigationSub = this.router.events
            .pipe(filter((event): event is NavigationEnd => event instanceof NavigationEnd))
            .subscribe((event) => {
                if (this.store.isActive()) this.store.addAction(`Opened ${pageName(event)}`);
            });
    }

    /**
     * Starts the per-second interval that updates store counters and triggers
     * the warning toasts.
     */
    private startTicking(): void {
        if (!this.isBrowser) {
            return;
        }
        this.stopTicking();
        this.tickHandle = window.setInterval(() => this.tick(), 1000);
    }

    /**
     * Cancels the per-second interval if one is running.
     */
    private stopTicking(): void {
        if (this.tickHandle !== null && this.isBrowser) {
            window.clearInterval(this.tickHandle);
        }
        this.tickHandle = null;
    }

    /**
     * Per-second update: recomputes elapsed / remaining from `startedAt`, raises
     * warnings, and triggers auto-stop at the 30-minute cap.
     */
    private tick(): void {
        const ctx = this.store.context();
        if (!ctx) {
            this.stopTicking();
            return;
        }
        const elapsed = Math.floor((Date.now() - ctx.startedAt) / 1000);
        const remaining = Math.max(0, IMPERSONATION_MAX_SECONDS - elapsed);

        this.store.setElapsed(elapsed);
        this.store.setRemaining(remaining);

        if (!this.warned5min && remaining <= IMPERSONATION_WARN_5MIN_AT && remaining > 0) {
            this.warned5min = true;
            this.toast.warning('Only 5 minutes left in your impersonation session.', 'Heads up');
        }

        if (!this.warned1min && remaining <= IMPERSONATION_WARN_1MIN_AT && remaining > 0) {
            this.warned1min = true;
            this.toast.warning('1 minute left — session will end automatically.', 'Wrapping up');
        }

        if (remaining === 0) {
            this.stop('timeout').subscribe();
        }
    }
}
