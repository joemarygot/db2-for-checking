/** Core Imports */
import { NewsProvider, WidgetKind } from '@core/services/widgets/widgets.interfaces';

/** Local Imports */
import { NEWS_PROVIDERS, WIDGET_KINDS } from '../constants/widgets.constants';
import { UiWidgetKind } from '../interfaces/widgets.interfaces';

/**
 * Formats an ISO time as `MM/DD/YY hh:mm AM`.
 *
 * @param value - ISO-8601 time.
 * @returns The formatted time, or `'—'` when it cannot be read.
 */
export function formatWidgetDate(value: string): string {
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return '—';
    return date
        .toLocaleString('en-US', {
            month: '2-digit',
            day: '2-digit',
            year: '2-digit',
            hour: '2-digit',
            minute: '2-digit',
        })
        .replace(',', '');
}

/**
 * Formats an ISO time as a long date, as in `August 11, 2026`.
 *
 * @param value - ISO-8601 time.
 * @returns The formatted date, or `'—'` when it cannot be read.
 */
export function formatWidgetLongDate(value: string): string {
    const date = new Date(value);
    if (Number.isNaN(date.getTime())) return '—';
    return date.toLocaleDateString('en-US', { month: 'long', day: 'numeric', year: 'numeric' });
}

/**
 * Checks that a value is a full web address.
 *
 * @param value - Typed address.
 * @returns True for an `http://` or `https://` address with a host.
 */
export function isWebAddress(value: string): boolean {
    return /^https?:\/\/\S+\.\S+$/.test(value.trim());
}

/**
 * Finds the display name of a News source.
 *
 * @param provider - News source.
 * @returns The name, or an em dash when unknown.
 */
export function getNewsProviderLabel(provider: NewsProvider | ''): string {
    return NEWS_PROVIDERS.find((item) => item.value === provider)?.label ?? '—';
}

/**
 * Finds the display details of a widget kind.
 *
 * @param kind - Widget kind.
 * @returns The details.
 */
export function getWidgetKind(kind: WidgetKind): UiWidgetKind {
    return WIDGET_KINDS.find((item) => item.kind === kind) ?? WIDGET_KINDS[0];
}

/**
 * Checks a route value against the widget kinds.
 *
 * @param value - Route value.
 * @returns True when it names a widget kind.
 */
export function isWidgetKind(value: string | null): value is WidgetKind {
    return WIDGET_KINDS.some((item) => item.kind === value);
}

/**
 * Opens widget code in a new tab. The code runs in a sandboxed frame, so it cannot reach the app.
 *
 * @param code - The HTML, CSS and JavaScript to show.
 */
export function openWidgetCode(code: string): void {
    const escaped = code.replace(/&/g, '&amp;').replace(/"/g, '&quot;');
    const page = [
        '<!doctype html><meta charset="utf-8"><title>Widget preview</title>',
        '<style>html,body,iframe{margin:0;width:100%;height:100%;border:0;display:block}</style>',
        `<iframe sandbox="allow-scripts" srcdoc="${escaped}"></iframe>`,
    ].join('');
    const url = URL.createObjectURL(new Blob([page], { type: 'text/html' }));
    window.open(url, '_blank', 'noopener');
    setTimeout(() => URL.revokeObjectURL(url), 60_000);
}
