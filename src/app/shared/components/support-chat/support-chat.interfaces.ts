/** Core Imports */
import { ChatbotRow } from '@core/services/chatbot/chatbot.interfaces';

/**
 * Author of a chat message.
 */
export type ChatRole = 'user' | 'bot';

/**
 * Panel colour scheme.
 */
export type ChatTheme = 'light' | 'dark';

/**
 * A single rendered entry in the conversation thread.
 */
export interface ChatMessage {
    /** Stable identifier used for `track` and for per-message actions. */
    id: string;
    /** Who authored the message. */
    role: ChatRole;
    /** Message body. */
    text: string;
    /** Quick-reply suggestions rendered beneath a bot reply. */
    chips: string[];
    /** Result rows behind the answer — rendered as a table and written to the CSV export. */
    rows: ChatbotRow[];
    /** Column keys driving the table header, the cell order and the CSV header. */
    columns: string[];
    /** Whether the rows get a table; a lone value already reads inside `text`. */
    isTabular: boolean;
    /** Machine label for what was asked, used to name the exported file. */
    summary: string;
}
