/** Angular Imports */
import { isPlatformBrowser } from '@angular/common';
import {
    Component,
    computed,
    DestroyRef,
    effect,
    ElementRef,
    inject,
    input,
    PLATFORM_ID,
    signal,
    viewChild,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { timer } from 'rxjs';

/** Core Imports */
import { ChatbotCell, ChatbotReply, ChatbotRow } from '@core/services/chatbot/chatbot.interfaces';
import { ChatbotService } from '@core/services/chatbot/chatbot.service';
import {
    capitalizeChatbotLabel,
    formatChatbotCell,
    humanizeChatbotLabel,
} from '@core/services/chatbot/chatbot.util';
import { ExportService } from '@core/services/export/export.service';

/** Shared Imports */
import { SVG_ICONS } from '@shared/constants';
import { Logger } from '@shared/utils';
import { toSlug } from '@shared/utils/slug.utils';

/** Local Imports */
import {
    SUPPORT_CHAT_ERROR_REPLY,
    SUPPORT_CHAT_ROW_PREVIEW_LIMIT,
    SUPPORT_CHAT_STORAGE_KEY,
    SUPPORT_CHAT_TOPICS,
} from './support-chat.constants';
import { ChatMessage, ChatRole, ChatTheme } from './support-chat.interfaces';

/**
 * Embedded customer-support chat widget: a circular launcher pinned bottom-right
 * that opens a fixed 396 x 640 panel upward.
 *
 * @description
 * Replies come from the n8n chat workflow via {@link ChatbotService}. A database
 * answer renders as text, plus a result table and a CSV export when it carried
 * rows; an out-of-scope answer renders as plain text. The thread is kept in
 * `sessionStorage`, so closing the panel — or refreshing — reopens on the same
 * conversation, and closing the tab starts fresh. Mount it once inside the main
 * layout.
 *
 * @example
 * ```html
 * <app-support-chat theme="light" brandName="N-Compass TV" />
 * ```
 */
@Component({
    selector: 'app-support-chat',
    standalone: true,
    templateUrl: './support-chat.component.html',
    styleUrl: './support-chat.component.scss',
})
export class SupportChatComponent {
    /** Teardown handle for the in-flight send and the copy-label timer. */
    private destroyRef = inject(DestroyRef);

    /** Platform token — the panel autoscrolls and focuses only in the browser. */
    private platformId = inject(PLATFORM_ID);

    /** True when running in the browser. */
    private isBrowser = isPlatformBrowser(this.platformId);

    /** Chat workflow transport. */
    private chatbotService = inject(ChatbotService);

    /** Csv writer behind the Export button. */
    private exportService = inject(ExportService);

    /** Panel colour scheme. */
    public theme = input<ChatTheme>('light');

    /** Name shown in the panel header and used for the avatar monogram. */
    public brandName = input<string>('N-Compass TV');

    /** Accessible label and tooltip for the circular launcher. */
    public launcherLabel = input<string>('Support chat');

    /** Availability line under the brand name in the header. */
    public statusLine = input<string>('Typically replies in a few minutes');

    /** Serif headline on the first-run screen. */
    public greeting = input<string>('Hi there.');

    /** Single line of reassurance beneath the greeting. */
    public subline = input<string>('Ask us anything, most questions are answered right here.');

    /** Fine print pinned under the composer. */
    public footnote = input<string>('Answers are automated and based on your dashboard data.');

    /** Scroll container for the message list. */
    private messageList = viewChild<ElementRef<HTMLElement>>('messageList');

    /** Auto-growing composer input. */
    private composer = viewChild<ElementRef<HTMLTextAreaElement>>('composer');

    /** Path to the shared svg sprite. */
    public spritePath = 'assets/icons/icons-sprite.svg';

    /** Icon key lookup map. */
    public icons = SVG_ICONS;

    /** Topic rows offered on the first-run screen. */
    public topics = SUPPORT_CHAT_TOPICS;

    /** Rows a result table shows before the user asks for the rest. */
    public rowPreviewLimit = SUPPORT_CHAT_ROW_PREVIEW_LIMIT;

    /** Whether the panel is expanded. Closed by default. */
    public isOpen = signal<boolean>(false);

    /** The conversation, oldest first. Resumed from the tab's stored thread. */
    public messages = signal<ChatMessage[]>(this.hydrateThread());

    /** Current composer text. */
    public draft = signal<string>('');

    /** Whether a reply is in flight — drives the three-dot indicator. */
    public isTyping = signal<boolean>(false);

    /** Id of the message whose Copy button is currently showing "Copied". */
    public copiedId = signal<string | null>(null);

    /** Ids of bot messages the user marked helpful. */
    public helpfulIds = signal<Record<string, boolean>>({});

    /** Ids of bot messages whose table is showing every row. */
    public expandedTableIds = signal<Record<string, boolean>>({});

    /** Monotonic counter backing the message ids, continued from a resumed thread. */
    private messageCounter = this.messages().length;

    /** True while the thread is empty, i.e. the first-run screen is showing. */
    public isFirstRun = computed<boolean>(() => this.messages().length === 0);

    /** First letter of the brand name, set in the serif face. */
    public monogram = computed<string>(() => this.brandName().trim().charAt(0) || 'N');

    /** Id of the most recent bot message — the only one carrying actions and chips. */
    public lastBotId = computed<string | null>(() => {
        const bots = this.messages().filter((message) => message.role === 'bot');
        return bots.length ? bots[bots.length - 1]!.id : null;
    });

    /** Whether the send button is actionable. Blocked while a reply is in flight. */
    public canSend = computed<boolean>(() => this.draft().trim().length > 0 && !this.isTyping());

    constructor() {
        effect(() => {
            this.messages();
            this.isTyping();
            this.isOpen();
            this.scrollToBottom();
        });

        effect(() => this.persistThread(this.messages()));
    }

    /**
     * Toggles the panel open or closed.
     */
    public onToggle(): void {
        this.isOpen.update((open) => !open);
        if (this.isOpen()) this.focusComposer();
    }

    /**
     * Closes the panel, e.g. on Escape.
     */
    public onClose(): void {
        this.isOpen.set(false);
    }

    /**
     * Clears the thread and starts a fresh workflow session.
     */
    public onReset(): void {
        this.messages.set([]);
        this.helpfulIds.set({});
        this.expandedTableIds.set({});
        this.copiedId.set(null);
        this.isTyping.set(false);
        this.draft.set('');
        this.chatbotService.resetSession();
        this.resetComposerHeight();
    }

    /**
     * Mirrors the composer value into state and grows the textarea up to 96px.
     *
     * @param event - The textarea `input` event.
     */
    public onDraftInput(event: Event): void {
        const textarea = event.target as HTMLTextAreaElement;
        this.draft.set(textarea.value);
        textarea.style.height = 'auto';
        textarea.style.height = `${Math.min(textarea.scrollHeight, 96)}px`;
    }

    /**
     * Sends on Enter; Shift+Enter inserts a line break.
     *
     * @param event - The textarea `keydown` event.
     */
    public onComposerKeydown(event: KeyboardEvent): void {
        if (event.key !== 'Enter' || event.shiftKey) return;
        event.preventDefault();
        this.onSend();
    }

    /**
     * Sends whatever is currently in the composer.
     */
    public onSend(): void {
        const text = this.draft().trim();
        if (!text) return;
        this.draft.set('');
        this.resetComposerHeight();
        this.send(text);
    }

    /**
     * Sends a first-run topic or a quick-reply chip as the user's message.
     *
     * @param text - The tapped label, sent verbatim.
     */
    public onSuggestion(text: string): void {
        this.send(text);
    }

    /**
     * Copies a bot reply to the clipboard and flips the label to "Copied".
     *
     * @param message - The message being copied.
     */
    public onCopy(message: ChatMessage): void {
        if (!isPlatformBrowser(this.platformId) || !navigator.clipboard) return;

        navigator.clipboard.writeText(this.toClipboardText(message)).then(() => {
            this.copiedId.set(message.id);

            timer(1600)
                .pipe(takeUntilDestroyed(this.destroyRef))
                .subscribe(() => {
                    if (this.copiedId() === message.id) this.copiedId.set(null);
                });
        });
    }

    /**
     * Marks a bot reply helpful. Visual only.
     *
     * @param message - The message being rated.
     */
    public onHelpful(message: ChatMessage): void {
        this.helpfulIds.update((map) => ({ ...map, [message.id]: !map[message.id] }));
    }

    /**
     * Expands a truncated table to every row, or collapses it back to the preview.
     *
     * @param message - The message whose table is toggled.
     */
    public onToggleRows(message: ChatMessage): void {
        this.expandedTableIds.update((map) => ({ ...map, [message.id]: !map[message.id] }));
    }

    /**
     * The rows a message's table currently renders.
     *
     * @param message - The message being rendered.
     * @returns Every row once expanded, else the first {@link rowPreviewLimit}.
     */
    public visibleRows(message: ChatMessage): ChatbotRow[] {
        if (this.expandedTableIds()[message.id]) return message.rows;
        return message.rows.slice(0, this.rowPreviewLimit);
    }

    /**
     * Downloads the rows behind a database answer as a CSV file.
     *
     * @param message - The message whose rows are exported.
     */
    public onExport(message: ChatMessage): void {
        if (!isPlatformBrowser(this.platformId) || !message.rows.length) return;

        const columns = message.columns.map((column) => ({
            field: column,
            header: this.columnLabel(column),
        }));

        this.exportService.exportToCsv(message.rows, this.toExportFilename(message), columns);
    }

    /**
     * Renders a column key as a table heading.
     *
     * @param column - The raw column key, e.g. `host_name`.
     * @returns The heading label, e.g. `Host name`.
     */
    public columnLabel(column: string): string {
        return capitalizeChatbotLabel(humanizeChatbotLabel(column));
    }

    /**
     * Renders a result cell.
     *
     * @param value - The raw cell value.
     * @returns The display string, or the em dash placeholder when empty.
     */
    public formatCell(value: ChatbotCell | undefined): string {
        return formatChatbotCell(value);
    }

    /**
     * Pushes the user's message, then the workflow's reply when it lands.
     *
     * @param text - The user's message. Ignored while a reply is still in flight.
     */
    private send(text: string): void {
        if (this.isTyping()) return;

        this.push('user', text, []);
        this.isTyping.set(true);

        this.chatbotService
            .sendMessage(text)
            .pipe(takeUntilDestroyed(this.destroyRef))
            .subscribe({
                next: (reply) => {
                    this.isTyping.set(false);
                    this.pushReply(reply);
                },
                error: (err: unknown) => {
                    Logger.error('SupportChatComponent', 'sendMessage failed:', err);
                    this.isTyping.set(false);
                    this.push('bot', SUPPORT_CHAT_ERROR_REPLY, []);
                },
            });
    }

    /**
     * Appends a plain message to the thread.
     *
     * @param role - Who authored the message.
     * @param text - Message body.
     * @param chips - Quick replies to offer beneath it.
     */
    private push(role: ChatRole, text: string, chips: string[]): void {
        this.messages.update((thread) => [
            ...thread,
            {
                id: `msg-${++this.messageCounter}`,
                role,
                text,
                chips,
                rows: [],
                columns: [],
                isTabular: false,
                summary: '',
            },
        ]);
    }

    /**
     * Appends a workflow reply, carrying its result rows when it has them.
     *
     * @param reply - The mapped reply from {@link ChatbotService}.
     */
    private pushReply(reply: ChatbotReply): void {
        this.messages.update((thread) => [
            ...thread,
            {
                id: `msg-${++this.messageCounter}`,
                role: 'bot' as ChatRole,
                text: reply.text,
                chips: [],
                rows: reply.rows,
                columns: reply.columns,
                isTabular: reply.isTabular,
                summary: reply.summary,
            },
        ]);
    }

    /**
     * Flattens a reply for the clipboard, appending the table as tab-separated rows.
     *
     * @param message - The message being copied.
     * @returns The text to write to the clipboard.
     */
    private toClipboardText(message: ChatMessage): string {
        if (!message.isTabular) return message.text;

        const header = message.columns.map((column) => this.columnLabel(column)).join('\t');
        const rows = message.rows.map((row) =>
            message.columns.map((column) => this.formatCell(row[column])).join('\t'),
        );

        return [message.text, header, ...rows].join('\n');
    }

    /**
     * Names the exported file after the question that produced the rows.
     *
     * @param message - The message being exported.
     * @returns The file name, without the `.csv` extension.
     */
    private toExportFilename(message: ChatMessage): string {
        return toSlug(message.summary) || 'chat-results';
    }

    /**
     * Reads the thread persisted by an earlier panel session or page load.
     *
     * @returns The stored thread, or an empty one when there is nothing to resume.
     */
    private hydrateThread(): ChatMessage[] {
        if (!this.isBrowser) return [];

        const raw = sessionStorage.getItem(SUPPORT_CHAT_STORAGE_KEY);
        if (!raw) return [];

        try {
            const thread = JSON.parse(raw) as ChatMessage[];
            return Array.isArray(thread) ? thread : [];
        } catch {
            sessionStorage.removeItem(SUPPORT_CHAT_STORAGE_KEY);
            return [];
        }
    }

    /**
     * Writes the thread to sessionStorage, clearing the entry once it is empty.
     *
     * @param thread - The conversation as it now stands.
     */
    private persistThread(thread: ChatMessage[]): void {
        if (!this.isBrowser) return;

        try {
            if (!thread.length) {
                sessionStorage.removeItem(SUPPORT_CHAT_STORAGE_KEY);
                return;
            }

            sessionStorage.setItem(SUPPORT_CHAT_STORAGE_KEY, JSON.stringify(thread));
        } catch (err: unknown) {
            // A wide result set can exceed the storage quota; the thread still
            // renders, it just will not survive the next reload.
            Logger.warn('SupportChatComponent', 'Could not persist the thread:', err);
        }
    }

    /**
     * Pins the message list to the newest entry.
     */
    private scrollToBottom(): void {
        if (!isPlatformBrowser(this.platformId)) return;

        requestAnimationFrame(() => {
            const list = this.messageList()?.nativeElement;
            if (list) list.scrollTop = list.scrollHeight;
        });
    }

    /**
     * Returns the composer to its single-line height.
     */
    private resetComposerHeight(): void {
        const textarea = this.composer()?.nativeElement;
        if (textarea) textarea.style.height = 'auto';
    }

    /**
     * Moves focus into the composer once the panel has rendered.
     */
    private focusComposer(): void {
        if (!isPlatformBrowser(this.platformId)) return;
        requestAnimationFrame(() => this.composer()?.nativeElement.focus());
    }
}
