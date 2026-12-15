/** Angular Imports */
import { isPlatformBrowser } from '@angular/common';
import { HttpClient } from '@angular/common/http';
import { inject, Injectable, PLATFORM_ID } from '@angular/core';
import { catchError, map, Observable, of } from 'rxjs';

/** Shared Imports */
import { Logger } from '@shared/utils';

/** Local Imports */
import { ApiChatbotResponse, ChatbotReply, ChatbotRequest, ChatbotRow } from './chatbot.interfaces';
import { capitalizeChatbotLabel, formatChatbotCell, humanizeChatbotLabel } from './chatbot.util';

/**
 * THIRD-PARTY API — n8n chat webhook (`https://n8n.n-compass.online`).
 *
 * @remarks
 * Not routed through our BFF proxy; called directly, the same way
 * `TimezoneService` calls TimezoneDB. The webhook must have CORS enabled for the
 * dashboard origin. Move this behind an `/api/chatbot` proxy route in `server.ts`
 * once the endpoint is promoted out of "for now" status.
 */
const N8N_CHAT_WEBHOOK_URL: string =
    'https://n8n.n-compass.online/webhook/2b6019bf-36ed-4112-885b-399e3dc314ac/chat';

/**
 * sessionStorage key holding the conversation key.
 *
 * @remarks
 * Persisted so a reload keeps talking to the same workflow memory instead of
 * silently starting a new conversation behind a thread the user still sees.
 */
const CHATBOT_SESSION_STORAGE_KEY = 'ntv_chatbot_session';

/**
 * Reply shown when the webhook can't be reached at all.
 */
const CHATBOT_TRANSPORT_FALLBACK_REPLY =
    "Sorry, I couldn't reach support just now. Please try again in a moment.";

/**
 * Reply shown when the webhook answers but carries no readable body.
 *
 * @remarks
 * Deliberately worded differently from the transport fallback so a shape mismatch
 * with {@link ApiChatbotResponse} is obvious in the UI, not just in the console.
 */
const CHATBOT_UNREADABLE_FALLBACK_REPLY =
    'Sorry, I got a reply I could not read. Please try again.';

/**
 * Reply shown when the SQL ran but matched nothing.
 */
const CHATBOT_NO_RESULTS_REPLY = 'I did not find any records for that.';

/**
 * Reply shown when the workflow declines without conversational text of its own.
 */
const CHATBOT_OUT_OF_SCOPE_REPLY = 'I can only answer questions about the NTV360 dashboard data.';

/**
 * Service backing the support chat widget.
 *
 * @description
 * Posts each user message to the n8n chat webhook as `{ message, sessionId }` and
 * maps the reply down to a {@link ChatbotReply}. The `sessionId` is minted on the
 * first send and reused for the rest of the conversation so the workflow can keep
 * memory across turns. It is kept in `sessionStorage` so a reload resumes the same
 * conversation; {@link resetSession} drops it when the user clears the thread.
 *
 * @remarks
 * The webhook answers on one of two branches. `database` carries result rows in
 * `data` plus the SQL that produced them in `query`; `out_of_scope` carries plain
 * conversational text in `message`. Both arrive wrapped in an array, which holds
 * one element per row whenever the workflow passes the SQL items straight through.
 * Deliberately uncached — every send is a distinct turn, so there is no `_cache`
 * map here as there is on the CRUD services. Transport errors are logged and
 * surfaced as a fallback reply rather than thrown, so the widget always has
 * something to render.
 *
 * @example
 * ```typescript
 * private chatbotService = inject(ChatbotService);
 *
 * this.chatbotService.sendMessage('How many users are there?').subscribe((reply) => {
 *     console.log(reply.text, reply.rows, reply.query);
 * });
 * ```
 */
@Injectable({ providedIn: 'root' })
export class ChatbotService {
    /** Http client for api calls. */
    private readonly _http = inject(HttpClient);

    /** Platform token — sessionStorage is only touched in the browser. */
    private readonly _platformId = inject(PLATFORM_ID);

    /** True when running in the browser. */
    private readonly _isBrowser = isPlatformBrowser(this._platformId);

    /** Conversation key, restored from the tab's session or minted on first send. */
    private _sessionId: string | null = this.hydrateSessionId();

    /**
     * The current conversation key, creating one if the session hasn't started.
     *
     * @returns The session id sent with every request.
     */
    public get sessionId(): string {
        if (!this._sessionId) {
            this._sessionId = this.createSessionId();
            if (this._isBrowser) {
                sessionStorage.setItem(CHATBOT_SESSION_STORAGE_KEY, this._sessionId);
            }
        }

        return this._sessionId;
    }

    /**
     * Sends a message to the chat workflow and resolves its reply.
     *
     * @param message - The user's message.
     * @returns Observable of the reply; emits the fallback text on failure.
     */
    public sendMessage(message: string): Observable<ChatbotReply> {
        const body: ChatbotRequest = { message, sessionId: this.sessionId };

        return this._http
            .post<ApiChatbotResponse[] | ApiChatbotResponse>(N8N_CHAT_WEBHOOK_URL, body)
            .pipe(
                map((res) => this.toReply(res)),
                catchError((err: unknown) => {
                    Logger.error('ChatbotService', 'sendMessage failed:', err);
                    return of(this.toFallbackReply(CHATBOT_TRANSPORT_FALLBACK_REPLY));
                }),
            );
    }

    /**
     * Drops the current conversation key so the next send starts a fresh session.
     */
    public resetSession(): void {
        this._sessionId = null;
        if (this._isBrowser) sessionStorage.removeItem(CHATBOT_SESSION_STORAGE_KEY);
    }

    /**
     * Reads the conversation key persisted by an earlier page load.
     *
     * @returns The stored session id, or null when there is none.
     */
    private hydrateSessionId(): string | null {
        if (!this._isBrowser) return null;
        return sessionStorage.getItem(CHATBOT_SESSION_STORAGE_KEY);
    }

    /**
     * Mints a conversation key.
     *
     * @returns A uuid when the platform exposes one, else a timestamped fallback.
     */
    private createSessionId(): string {
        const webCrypto = globalThis.crypto;

        if (typeof webCrypto?.randomUUID === 'function') return webCrypto.randomUUID();

        return `chat-${Date.now()}-${Math.random().toString(16).slice(2)}`;
    }

    /**
     * Unwraps the webhook body and routes it to the branch that answered.
     *
     * @param res - Raw webhook response, wrapped in an array by the workflow.
     * @returns The mapped reply, falling back when the body can't be read.
     */
    private toReply(res: ApiChatbotResponse[] | ApiChatbotResponse): ChatbotReply {
        const bodies = (Array.isArray(res) ? res : [res]).filter((item) => !!item?.type);
        const body = bodies[0];

        if (!body) {
            Logger.warn('ChatbotService', 'Webhook returned an unreadable body:', res);
            return this.toFallbackReply(CHATBOT_UNREADABLE_FALLBACK_REPLY);
        }

        // n8n emits one array element per result row when the workflow forwards the
        // SQL items straight through, so the rows come from every element — reading
        // only the first would show a single row for a many-row answer.
        const rows = bodies.flatMap((item) => item.data ?? []);

        switch (body.type) {
            case 'database':
                return this.toDatabaseReply(body, rows);
            case 'out_of_scope':
                return this.toOutOfScopeReply(body);
            default:
                Logger.warn('ChatbotService', 'Webhook returned an unknown reply type:', body);
                return this.toFallbackReply(CHATBOT_UNREADABLE_FALLBACK_REPLY);
        }
    }

    /**
     * Maps a `database` answer — result rows plus the SQL that produced them.
     *
     * @param body - The first unwrapped webhook body, carrying the shared fields.
     * @param rows - Result rows gathered from every element of the response.
     * @returns The mapped reply.
     */
    private toDatabaseReply(body: ApiChatbotResponse, rows: ChatbotRow[]): ChatbotReply {
        const columns = rows.length ? Object.keys(rows[0]!) : [];

        if (body.count > rows.length) {
            Logger.warn(
                'ChatbotService',
                `Webhook reported ${body.count} rows but sent ${rows.length}:`,
                body,
            );
        }

        return {
            text: this.toDatabaseText(body, rows, columns),
            type: 'database',
            rows,
            columns,
            // A lone value already reads inside the text, so it gets no table —
            // it still exports, which is why the rows are kept either way.
            isTabular: rows.length > 1 || columns.length > 1,
            summary: (body.query_summary ?? '').trim(),
            query: (body.query ?? '').trim(),
            isFallback: false,
        };
    }

    /**
     * Maps an `out_of_scope` answer — conversational text, no rows, no SQL.
     *
     * @param body - The unwrapped webhook body.
     * @returns The mapped reply.
     */
    private toOutOfScopeReply(body: ApiChatbotResponse): ChatbotReply {
        if (body.reason) Logger.info('ChatbotService', 'Out of scope reply:', body.reason);

        return {
            text: (body.message ?? '').trim() || CHATBOT_OUT_OF_SCOPE_REPLY,
            type: 'out_of_scope',
            rows: [],
            columns: [],
            isTabular: false,
            summary: (body.query_summary ?? '').trim(),
            query: '',
            isFallback: false,
        };
    }

    /**
     * Writes the sentence that introduces a `database` answer.
     *
     * @param body - The unwrapped webhook body.
     * @param rows - Result rows returned by the SQL.
     * @param columns - Column keys taken from the first row.
     * @returns The value itself for a single cell, a lead-in for a table.
     */
    private toDatabaseText(
        body: ApiChatbotResponse,
        rows: ChatbotRow[],
        columns: string[],
    ): string {
        if (!rows.length) return (body.message ?? '').trim() || CHATBOT_NO_RESULTS_REPLY;

        if (rows.length === 1 && columns.length === 1) {
            const column = columns[0]!;
            const label = capitalizeChatbotLabel(humanizeChatbotLabel(column));
            return `${label}: ${formatChatbotCell(rows[0]![column] ?? null)}`;
        }

        const verb = rows.length === 1 ? 'is' : 'are';
        const noun = rows.length === 1 ? 'result' : 'results';
        const subject = humanizeChatbotLabel(body.query_summary ?? '');

        return subject
            ? `Here ${verb} ${rows.length} ${noun} for ${subject}.`
            : `Here ${verb} ${rows.length} ${noun}.`;
    }

    /**
     * Builds a reply for a failure the widget has to render anyway.
     *
     * @param text - The fallback text to show.
     * @returns A reply flagged as a fallback, with nothing to tabulate.
     */
    private toFallbackReply(text: string): ChatbotReply {
        return {
            text,
            type: 'error',
            rows: [],
            columns: [],
            isTabular: false,
            summary: '',
            query: '',
            isFallback: true,
        };
    }
}
