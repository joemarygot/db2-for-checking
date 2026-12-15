/** Local Imports */
import { ChatbotCell } from './chatbot.interfaces';

/**
 * Renders a result cell for display.
 *
 * @remarks
 * Numbers are grouped (`5572` → `5,572`); id-looking strings are left alone on
 * purpose, since the workflow returns uuids as strings.
 *
 * @param value - The raw cell value.
 * @returns The display string, or the em dash placeholder when empty.
 */
export function formatChatbotCell(value: ChatbotCell | undefined): string {
    if (value === null || value === undefined) return '—';
    if (typeof value === 'boolean') return value ? 'Yes' : 'No';
    if (typeof value === 'number') return value.toLocaleString('en-US');

    return value.trim() || '—';
}

/**
 * Turns a snake_case column name or query summary into readable words.
 *
 * @param key - The raw key, e.g. `total_users`.
 * @returns The spaced lowercase label, e.g. `total users`.
 */
export function humanizeChatbotLabel(key: string): string {
    return (key ?? '').replace(/[_-]+/g, ' ').replace(/\s+/g, ' ').trim().toLowerCase();
}

/**
 * Capitalises the first character of a label.
 *
 * @param label - The label to capitalise.
 * @returns The label with its first character upper-cased.
 */
export function capitalizeChatbotLabel(label: string): string {
    return label ? label.charAt(0).toUpperCase() + label.slice(1) : label;
}
