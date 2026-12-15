/** Visual severity of a toast notification. */
export type ToastSeverity = 'info' | 'success' | 'warning' | 'error';

/**
 * Single toast notification entry held in the queue.
 */
export interface Toast {
    /** Stable identifier used by templates for `track`. */
    id: string;

    /** Visual severity controlling color and icon. */
    severity: ToastSeverity;

    /**
     * Colour override. The toast is painted as this severity while keeping its own icon, e.g. a
     * `success` toast with `tone: 'error'` is red but still shows the check.
     */
    tone?: ToastSeverity;

    /** Plain-text message body. */
    message: string;

    /** Optional bold title shown above the message. */
    title?: string;

    /**
     * Auto-dismiss timeout in milliseconds. `0` disables auto-dismiss; the user
     * must close the toast manually. Defaults to `5000` when omitted.
     */
    durationMs?: number;

    /** Whether the toast reports work in progress, drawing a spinner in front of the message. */
    loading?: boolean;

    /** Optional inline action (e.g. "undo") rendered beside the close button. */
    action?: ToastAction;
}

/** Inline action rendered in a toast. Clicking it runs the handler and dismisses the toast. */
export interface ToastAction {
    /** Button label. */
    label: string;

    /** Runs when the action is clicked. */
    handler: () => void;
}
