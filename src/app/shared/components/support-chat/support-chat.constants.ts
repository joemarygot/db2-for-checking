/**
 * Flush-left topic rows offered on the first-run screen. Tapping one sends it
 * as the user's message, exactly as if it had been typed.
 */
export const SUPPORT_CHAT_TOPICS: string[] = [
    'How many licenses are there?',
    'Which licenses are offline right now?',
    'How many hosts and dealers do we have?',
    'How many screens are active?',
    'What installations are scheduled this week?',
];

/**
 * Rendered when the send itself fails.
 *
 * @remarks
 * {@link ChatbotService} already converts transport errors into a fallback reply,
 * so this only shows if the observable errors outright — a defensive last resort.
 */
export const SUPPORT_CHAT_ERROR_REPLY =
    'Sorry — something went wrong sending that. Please try again.';

/**
 * Rows a result table shows before the "Show all rows" toggle is used.
 *
 * @remarks
 * Keeps a long answer from filling the 640px panel on arrival. The rest of the
 * rows are still in memory, and the CSV export always writes all of them.
 */
export const SUPPORT_CHAT_ROW_PREVIEW_LIMIT = 5;

/**
 * sessionStorage key holding the rendered thread.
 *
 * @remarks
 * Scoped to the tab, matching `ImpersonationStore`: closing and reopening the
 * panel — or refreshing the page — resumes the same conversation, while closing
 * the tab drops it rather than leaving query results on a shared machine.
 */
export const SUPPORT_CHAT_STORAGE_KEY = 'ntv_support_chat_thread';
