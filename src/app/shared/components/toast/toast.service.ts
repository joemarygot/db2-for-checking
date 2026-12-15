/** Angular Imports */
import { Injectable, signal } from '@angular/core';

/** Local Imports */
import { Toast, ToastSeverity } from './toast.interfaces';

/** Default auto-dismiss duration when none is specified by the caller. */
const DEFAULT_DURATION_MS = 5000;

/**
 * Lightweight signal-based toast queue.
 *
 * @description
 * The codebase did not previously have a notification service — confirmation
 * modals were used for everything. This service is introduced for ephemeral
 * non-blocking messages (e.g. "5 minutes of impersonation left").
 *
 * @example
 * ```ts
 * private readonly toast = inject(ToastService);
 * this.toast.warning('Only 5 minutes left');
 * ```
 */
@Injectable({ providedIn: 'root' })
export class ToastService {
    private readonly _toasts = signal<Toast[]>([]);

    /** Read-only signal of active toasts. Consumed by the toast component. */
    public readonly toasts = this._toasts.asReadonly();

    /**
     * Enqueues a generic toast and schedules its auto-dismiss.
     *
     * @param toast - Toast payload (id may be omitted; one will be generated).
     * @returns The id of the enqueued toast.
     */
    public show(toast: Omit<Toast, 'id'> & { id?: string }): string {
        const id = toast.id ?? this.makeId();
        const duration = toast.durationMs ?? DEFAULT_DURATION_MS;
        const entry: Toast = { ...toast, id, durationMs: duration };
        this._toasts.update((curr) => [...curr, entry]);

        if (duration > 0) {
            setTimeout(() => this.dismiss(id), duration);
        }
        return id;
    }

    /**
     * Shortcut for an info-severity toast.
     *
     * @param message - Plain-text message body.
     * @param title - Optional title shown above the message.
     */
    public info(message: string, title?: string): string {
        return this.show({ message, title, severity: 'info' });
    }

    /**
     * Shortcut for an info toast that reports work in progress, with a spinner.
     *
     * @param message - Plain-text message body.
     * @param title - Optional title shown above the message.
     */
    public loading(message: string, title?: string): string {
        return this.show({ message, title, severity: 'info', loading: true });
    }

    /**
     * Shortcut for a success-severity toast.
     *
     * @param message - Plain-text message body.
     * @param title - Optional title shown above the message.
     */
    public success(message: string, title?: string): string {
        return this.show({ message, title, severity: 'success' });
    }

    /**
     * Shortcut for a success toast painted red, confirming a destructive action such as a delete
     * or an archive: the check icon of a success, the colour of a removal.
     *
     * @param message - Plain-text message body.
     * @param title - Optional title shown above the message.
     */
    public destructive(message: string, title?: string): string {
        return this.show({ message, title, severity: 'success', tone: 'error' });
    }

    /**
     * Shortcut for a warning-severity toast.
     *
     * @param message - Plain-text message body.
     * @param title - Optional title shown above the message.
     */
    public warning(message: string, title?: string): string {
        return this.show({ message, title, severity: 'warning' });
    }

    /**
     * Shortcut for an error-severity toast.
     *
     * @param message - Plain-text message body.
     * @param title - Optional title shown above the message.
     */
    public error(message: string, title?: string): string {
        return this.show({ message, title, severity: 'error' });
    }

    /**
     * Removes a single toast by id.
     *
     * @param id - Identifier returned from {@link show}.
     */
    public dismiss(id: string): void {
        this._toasts.update((curr) => curr.filter((t) => t.id !== id));
    }

    /** Removes all toasts immediately. */
    public clear(): void {
        this._toasts.set([]);
    }

    /**
     * Generates a sufficiently unique id for a toast entry.
     *
     * @returns Random kebab-style id.
     */
    private makeId(): string {
        return `toast-${Math.random().toString(36).slice(2, 10)}-${Date.now()}`;
    }

    /**
     * Type guard used by templates / consumers to assert severity narrowing.
     *
     * @param toast - Toast entry to test.
     * @param severity - Severity to match.
     * @returns True when the toast has the given severity.
     */
    public isSeverity(toast: Toast, severity: ToastSeverity): boolean {
        return toast.severity === severity;
    }
}
