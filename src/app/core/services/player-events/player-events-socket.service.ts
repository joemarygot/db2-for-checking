/** Angular Imports */
import { isPlatformBrowser } from '@angular/common';
import { inject, Injectable, OnDestroy, PLATFORM_ID } from '@angular/core';
import { BehaviorSubject, filter, map, Observable, race, Subject, take, tap, timer } from 'rxjs';

/** Core Imports */
import { EnvironmentService } from '@core/services/environment/environment.service';

/** Local Imports */
import {
    PlayerEventMessage,
    PlayerEventOutcome,
    PlayerEventsConnectionState,
    PlayerEventsSubscribeMessage,
    PlayerEventTerminalStatus,
} from './player-events.interface';

/**
 * Live progress/outcome events for device-control actions (reboot, updateContent, etc).
 * Opens its own connection to the same WS gateway as {@link SocketService} (`environment.wsUrl`).
 * Triggering an action over `/device-control` only confirms dispatch; the real outcome streams in as
 * `pending` -> maybe intermediate statuses -> exactly one of `done`/`failed`, keyed by `reqId`.
 */
@Injectable({
    providedIn: 'root',
})
export class PlayerEventsSocketService implements OnDestroy {
    /** Platform token, so the socket only opens in the browser (never during SSR) */
    private readonly _platformId = inject(PLATFORM_ID);

    /** Runtime config, for the WS gateway URL (`wsUrl`) */
    private readonly _env = inject(EnvironmentService);

    /** The open (or opening) WebSocket, or `null` while disconnected */
    private socket: WebSocket | null = null;

    /** Every parsed device-control event, before any `reqId` filtering */
    private readonly eventSubject = new Subject<PlayerEventMessage>();

    /** Current connection state; replays the latest state to new subscribers */
    private readonly connectionStateSubject = new BehaviorSubject<PlayerEventsConnectionState>(
        'disconnected',
    );

    /** Licenses currently being watched; re-subscribed on every (re)connect */
    private readonly watchedLicenseIds = new Set<string>();

    /**
     * License subscriptions requested while the socket was not connected yet. They wait here and
     * are sent as soon as the connection opens, so no subscription is lost.
     */
    private messageQueue: PlayerEventsSubscribeMessage[] = [];

    /** Pending reconnect timer, or `null` when no reconnect is scheduled */
    private reconnectTimeout: ReturnType<typeof setTimeout> | null = null;

    /** Reconnects tried since the last successful connection; reset to `0` on open */
    private reconnectAttempts: number = 0;

    /** Most reconnects tried after an unexpected close before giving up */
    private readonly MAX_RECONNECT_ATTEMPTS: number = 5;

    /** Base reconnect delay in ms, doubled on each attempt (3s, 6s, 12s, 24s, 48s) */
    private readonly RECONNECT_DELAY: number = 3000;

    /** Every event parsed off the socket, regardless of `reqId` — filter by `reqId` at the call site */
    public events$: Observable<PlayerEventMessage> = this.eventSubject.asObservable();

    /** Socket connection state; emits the current state immediately on subscribe */
    public connectionState$: Observable<PlayerEventsConnectionState> =
        this.connectionStateSubject.asObservable();

    /**
     * @public
     * @description Connects to the player-events WS gateway. Safe to call repeatedly — a no-op
     * while already open or connecting.
     */
    public connect(): void {
        if (!isPlatformBrowser(this._platformId)) return;

        const wsUrl: string = this._env.config.wsUrl;
        if (!wsUrl) return;

        if (
            this.socket &&
            (this.socket.readyState === WebSocket.OPEN ||
                this.socket.readyState === WebSocket.CONNECTING)
        )
            return;

        this.connectionStateSubject.next('connecting');

        try {
            this.socket = new WebSocket(wsUrl);

            this.socket.onopen = () => {
                this.connectionStateSubject.next('connected');
                this.reconnectAttempts = 0;

                // Registry is per-connection (8h TTL) — re-arm every watched license.
                for (const licenseId of this.watchedLicenseIds) this.sendSubscribe(licenseId);
                this.flushMessageQueue();
            };

            this.socket.onmessage = (event: MessageEvent) => this.handleMessage(event);

            this.socket.onerror = () => {
                this.connectionStateSubject.next('error');
            };

            this.socket.onclose = (event: CloseEvent) => {
                this.connectionStateSubject.next('disconnected');
                if (event.code !== 1000 && this.reconnectAttempts < this.MAX_RECONNECT_ATTEMPTS)
                    this.scheduleReconnect();
            };
        } catch {
            this.connectionStateSubject.next('error');
        }
    }

    /**
     * @public
     * @description Disconnects from the WS gateway and cancels any scheduled reconnect.
     */
    public disconnect(): void {
        this.clearReconnectTimeout();

        if (this.socket) {
            this.socket.close(1000, 'Client initiated disconnect');
            this.socket = null;
        }

        this.connectionStateSubject.next('disconnected');
    }

    /**
     * @public
     * @description Registers a license for live events on the current (or next) connection.
     * Connects automatically if not already connected; re-sent on every reconnect while watched.
     * @param licenseId - UUID of the license to watch
     */
    public subscribeToLicense(licenseId: string): void {
        if (!licenseId || this.watchedLicenseIds.has(licenseId)) {
            if (licenseId) this.watchedLicenseIds.add(licenseId);
            return;
        }

        this.watchedLicenseIds.add(licenseId);
        this.sendSubscribe(licenseId);
    }

    /**
     * @public
     * @description Stops watching a license. Does not affect events already in flight — only
     * prevents a future reconnect from re-arming the subscription.
     * @param licenseId - UUID of the license to stop watching
     */
    public unsubscribeFromLicense(licenseId: string): void {
        this.watchedLicenseIds.delete(licenseId);
    }

    /**
     * @public
     * @description Waits for a triggered action to reach a terminal state (`done`/`failed`) on
     * every targeted device, matched by `reqId` and deduped by `piSerial`. Falls back to
     * whatever partial tally was collected if {@link timeoutMs} elapses first — a device that
     * never reports back (offline, dropped command) must not hang the caller forever.
     * @param reqId - `reqId` returned when the action was triggered
     * @param expectedCount - Number of distinct devices expected to report back
     * @param timeoutMs - Maximum time to wait before resolving with a partial tally
     * @returns Observable emitting exactly once, with the final (or partial, on timeout) tally
     */
    public waitForOutcome(
        reqId: string,
        expectedCount: number,
        timeoutMs: number = 90000,
    ): Observable<PlayerEventOutcome> {
        const seen: Map<string, PlayerEventTerminalStatus> = new Map<
            string,
            PlayerEventTerminalStatus
        >();

        const tally = (): Omit<PlayerEventOutcome, 'timedOut'> => {
            const successCount: number = [...seen.values()].filter(
                (status) => status === 'done',
            ).length;
            return { successCount, failedCount: seen.size - successCount };
        };

        const progress$: Observable<PlayerEventOutcome> = this.events$.pipe(
            filter(
                (e) =>
                    e.metadata.reqId === reqId &&
                    (e.metadata.status === 'done' || e.metadata.status === 'failed'),
            ),
            tap((e) => seen.set(e.piSerial, e.metadata.status as PlayerEventTerminalStatus)),
            filter(() => seen.size >= expectedCount),
            map(() => ({ ...tally(), timedOut: false })),
            take(1),
        );

        const timeoutFallback$: Observable<PlayerEventOutcome> = timer(timeoutMs).pipe(
            map(() => ({ ...tally(), timedOut: true })),
        );

        return race(progress$, timeoutFallback$);
    }

    /**
     * @public
     * @description Closes the socket and completes both streams when the service is destroyed.
     */
    public ngOnDestroy(): void {
        this.disconnect();
        this.eventSubject.complete();
        this.connectionStateSubject.complete();
    }

    /**
     * @private
     * @description Sends (or queues) the `view-page`/`dashboard` subscribe message for one license.
     * @param licenseId - UUID of the license to subscribe
     */
    private sendSubscribe(licenseId: string): void {
        const message: PlayerEventsSubscribeMessage = {
            action: 'view-page',
            page: 'dashboard',
            uuid: licenseId,
        };

        if (this.socket && this.socket.readyState === WebSocket.OPEN) {
            this.socket.send(JSON.stringify(message));
        } else {
            this.messageQueue.push(message);
            this.connect();
        }
    }

    /**
     * @private
     * @description Parses an incoming frame and emits it if it matches the device-control event
     * shape. Silently ignores anything else (parse errors, unrelated frames).
     * @param event - The raw socket message
     */
    private handleMessage(event: MessageEvent): void {
        try {
            const data: Partial<PlayerEventMessage> = JSON.parse(event.data);
            if (!data?.eventKey || !data?.metadata?.reqId || !data?.metadata?.status) return;
            this.eventSubject.next(data as PlayerEventMessage);
        } catch {
            // Swallow parse errors
        }
    }

    /**
     * @private
     * @description Sends every queued subscribe message in order. Stops and keeps the rest
     * queued if the socket closes partway through.
     */
    private flushMessageQueue(): void {
        while (this.messageQueue.length > 0) {
            const message: PlayerEventsSubscribeMessage | undefined = this.messageQueue.shift();
            if (!message) continue;
            if (this.socket && this.socket.readyState === WebSocket.OPEN) {
                this.socket.send(JSON.stringify(message));
            } else {
                this.messageQueue.unshift(message);
                break;
            }
        }
    }

    /**
     * @private
     * @description Schedules the next reconnect, doubling {@link RECONNECT_DELAY} on each
     * attempt. Replaces any reconnect already scheduled.
     */
    private scheduleReconnect(): void {
        this.clearReconnectTimeout();
        this.reconnectAttempts++;
        const delay: number = this.RECONNECT_DELAY * Math.pow(2, this.reconnectAttempts - 1);
        this.reconnectTimeout = setTimeout(() => this.connect(), delay);
    }

    /**
     * @private
     * @description Cancels the scheduled reconnect, if any.
     */
    private clearReconnectTimeout(): void {
        if (this.reconnectTimeout) {
            clearTimeout(this.reconnectTimeout);
            this.reconnectTimeout = null;
        }
    }
}
