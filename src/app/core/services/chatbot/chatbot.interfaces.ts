/**
 * Request body posted to the n8n chat webhook.
 *
 * @remarks
 * No action verb — the workflow reads just these two fields.
 */
export interface ChatbotRequest {
    /** The user's message. */
    message: string;
    /** Conversation key — n8n groups memory by this value. */
    sessionId: string;
}

/**
 * Branch the workflow took when answering.
 *
 * @remarks
 * `database` means the question was translated to SQL and run; `out_of_scope`
 * means the workflow declined and answered conversationally instead.
 */
export type ChatbotResponseType = 'database' | 'out_of_scope';

/**
 * Branch the widget renders — the workflow's own, plus a local `error` branch
 * used when the webhook could not be reached or its body could not be read.
 */
export type ChatbotReplyType = ChatbotResponseType | 'error';

/**
 * A single value in a result row.
 */
export type ChatbotCell = string | number | boolean | null;

/**
 * One row of a `database` answer, keyed by the column names the SQL selected.
 */
export type ChatbotRow = Record<string, ChatbotCell>;

/**
 * Raw reply from the n8n chat webhook.
 *
 * @remarks
 * Not our backend, so there is no `ApiSingleResponse` envelope. The workflow
 * answers with a one-element array carrying this object; the service unwraps it.
 * Every key is present on both branches — the unused ones come back `null`,
 * `0` or `''` rather than being omitted.
 */
export interface ApiChatbotResponse {
    /** True when the SQL ran; false on the `out_of_scope` branch. */
    success: boolean;
    /** Which branch answered. */
    type: ChatbotResponseType;
    /** Number of rows in {@link data}. */
    count: number;
    /** Short machine label for what was asked, e.g. `total_users`. */
    query_summary: string;
    /** Result rows; empty on the `out_of_scope` branch. */
    data: ChatbotRow[];
    /** Conversational text; carries the answer on the `out_of_scope` branch. */
    message: string | null;
    /** Why the workflow declined; `null` when it answered from the database. */
    reason: string | null;
    /** SQL the workflow ran; empty string on the `out_of_scope` branch. */
    query: string;
}

/**
 * Mapped reply handed to the UI.
 */
export interface ChatbotReply {
    /** The answer to render in the thread. */
    text: string;
    /** Which branch produced {@link text}. */
    type: ChatbotReplyType;
    /** Result rows behind the answer; also what the CSV export writes. */
    rows: ChatbotRow[];
    /** Column keys in render order, taken from the first row. */
    columns: string[];
    /** Whether the rows are worth a table — a lone value already reads in {@link text}. */
    isTabular: boolean;
    /** Machine label for what was asked, used to name the exported file. */
    summary: string;
    /** SQL behind a `database` answer; kept for debugging, not rendered. */
    query: string;
    /** True when the webhook failed and `text` is the offline fallback. */
    isFallback: boolean;
}
