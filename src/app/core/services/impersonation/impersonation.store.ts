/** Angular Imports */
import { isPlatformBrowser } from '@angular/common';
import { Injectable, PLATFORM_ID, computed, inject, signal } from '@angular/core';

/** Local Imports */
import { ImpersonationAction, ImpersonationContext } from './impersonation.interfaces';

/** sessionStorage key used to persist the active impersonation context across reloads. */
const SESSION_STORAGE_KEY = 'ntv_impersonation';

/**
 * Reactive store for the currently active dealer impersonation session.
 *
 * @description
 * Holds the impersonation context as a signal so banner, guards and feature pages
 * can react. Persisted to `sessionStorage` so that a tab refresh resumes the same
 * session (the recording itself does not survive a reload — see `ImpersonationService`).
 */
@Injectable({ providedIn: 'root' })
export class ImpersonationStore {
    private readonly platformId = inject(PLATFORM_ID);
    private readonly isBrowser = isPlatformBrowser(this.platformId);

    /** Internal writable context signal. */
    private readonly _context = signal<ImpersonationContext | null>(this.hydrate());

    /** Internal writable elapsed-seconds signal, ticked by the service. */
    private readonly _elapsedSeconds = signal<number>(this.computeInitialElapsed());

    /** Internal writable seconds-remaining signal, ticked by the service. */
    private readonly _secondsRemaining = signal<number>(0);

    /** Internal flag for whether MediaRecorder is currently capturing. */
    private readonly _isRecording = signal<boolean>(false);

    /** Internal list of the session notes typed so far, oldest first. */
    private readonly _notes = signal<string[]>([]);

    /** Internal list of the steps recorded so far, newest first. */
    private readonly _actions = signal<ImpersonationAction[]>([]);

    /** Read-only session notes typed so far, oldest first. */
    public readonly notes = this._notes.asReadonly();

    /** Read-only steps recorded so far, newest first. */
    public readonly actions = this._actions.asReadonly();

    /** Read-only impersonation context (null when inactive). */
    public readonly context = this._context.asReadonly();

    /** Read-only true when a session is active. */
    public readonly isActive = computed(() => this._context() !== null);

    /** Read-only elapsed seconds, ticks via service interval. */
    public readonly elapsedSeconds = this._elapsedSeconds.asReadonly();

    /** Read-only seconds remaining until auto-stop, ticks via service interval. */
    public readonly secondsRemaining = this._secondsRemaining.asReadonly();

    /** Read-only true while MediaRecorder is actively capturing. */
    public readonly isRecording = this._isRecording.asReadonly();

    /** Computed `HH:MM:SS` string for the banner timer. */
    public readonly elapsedDisplay = computed(() => this.formatHms(this._elapsedSeconds()));

    /** Computed `MM:SS` string for the remaining countdown. */
    public readonly remainingDisplay = computed(() => this.formatMs(this._secondsRemaining()));

    /**
     * Sets the active impersonation context and persists it to sessionStorage.
     *
     * @param ctx - Context to activate, or null to clear.
     */
    public setContext(ctx: ImpersonationContext | null): void {
        this._context.set(ctx);
        if (!this.isBrowser) {
            return;
        }
        if (ctx === null) {
            sessionStorage.removeItem(SESSION_STORAGE_KEY);
        } else {
            sessionStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(ctx));
        }
    }

    /**
     * Updates the elapsed counter (called each tick by the service).
     *
     * @param seconds - Total elapsed seconds since `startedAt`.
     */
    public setElapsed(seconds: number): void {
        this._elapsedSeconds.set(seconds);
    }

    /**
     * Updates the remaining counter (called each tick by the service).
     *
     * @param seconds - Seconds remaining until the 30-min hard cap.
     */
    public setRemaining(seconds: number): void {
        this._secondsRemaining.set(seconds);
    }

    /**
     * Toggles the recording-active flag (called by the service when MediaRecorder
     * starts/stops).
     *
     * @param value - Whether MediaRecorder is currently capturing.
     */
    public setRecording(value: boolean): void {
        this._isRecording.set(value);
    }

    /**
     * Adds a session note and lists it under Recent Actions.
     *
     * @param note - The note; blank notes are ignored.
     * @returns Whether the note was added.
     */
    public addNote(note: string): boolean {
        const text = note.trim();
        if (!text) return false;
        this._notes.update((notes) => [...notes, text]);
        this.addAction(`Added Note “${text}”`, 'note');
        return true;
    }

    /**
     * Records a step of the session, shown first under Recent Actions.
     *
     * @param description - What happened, e.g. `Opened Dashboard`.
     * @param kind - `note` for a session note the admin typed.
     */
    public addAction(description: string, kind?: 'note'): void {
        this._actions.update((actions) => [
            { occurredAt: new Date().toISOString(), description, ...(kind ? { kind } : {}) },
            ...actions,
        ]);
    }

    /**
     * Clears all in-memory state and removes the sessionStorage entry.
     */
    public clear(): void {
        this._context.set(null);
        this._elapsedSeconds.set(0);
        this._secondsRemaining.set(0);
        this._isRecording.set(false);
        this._notes.set([]);
        this._actions.set([]);
        if (this.isBrowser) {
            sessionStorage.removeItem(SESSION_STORAGE_KEY);
        }
    }

    /**
     * Reads any previously persisted context from sessionStorage at construction time.
     *
     * @returns Parsed context, or null if absent or malformed.
     */
    private hydrate(): ImpersonationContext | null {
        if (!this.isBrowser) {
            return null;
        }
        const raw = sessionStorage.getItem(SESSION_STORAGE_KEY);
        if (!raw) {
            return null;
        }
        try {
            return JSON.parse(raw) as ImpersonationContext;
        } catch {
            sessionStorage.removeItem(SESSION_STORAGE_KEY);
            return null;
        }
    }

    /**
     * If a context was hydrated from sessionStorage, compute initial elapsed seconds
     * so the timer in the banner does not reset to zero after a reload.
     *
     * @returns Initial elapsed seconds, or 0 if no hydrated session.
     */
    private computeInitialElapsed(): number {
        const ctx = this.hydrate();
        if (!ctx) {
            return 0;
        }
        return Math.max(0, Math.floor((Date.now() - ctx.startedAt) / 1000));
    }

    /**
     * Formats total seconds as `HH:MM:SS`.
     *
     * @param totalSeconds - Total seconds to format.
     * @returns Two-digit padded hours:minutes:seconds string.
     */
    private formatHms(totalSeconds: number): string {
        const safe = Math.max(0, totalSeconds);
        const h = Math.floor(safe / 3600);
        const m = Math.floor((safe % 3600) / 60);
        const s = safe % 60;
        return `${this.pad(h)}:${this.pad(m)}:${this.pad(s)}`;
    }

    /**
     * Formats total seconds as `MM:SS`.
     *
     * @param totalSeconds - Total seconds to format.
     * @returns Two-digit padded minutes:seconds string.
     */
    private formatMs(totalSeconds: number): string {
        const safe = Math.max(0, totalSeconds);
        const m = Math.floor(safe / 60);
        const s = safe % 60;
        return `${this.pad(m)}:${this.pad(s)}`;
    }

    /**
     * Zero-pads a number to two digits.
     *
     * @param n - Number to pad.
     * @returns Two-character padded string.
     */
    private pad(n: number): string {
        return n.toString().padStart(2, '0');
    }
}
