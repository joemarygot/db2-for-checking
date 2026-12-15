/**
 * Appends an animated "Loading more…" spinner row to a scroll container and
 * scrolls it into view. Used by the infinite-scroll dropdowns (dealer, city,
 * category autocompletes) to signal an in-flight next-page fetch.
 *
 * @param host - The scrollable container to append the loader into.
 * @param text - The loader caption. Defaults to `'Loading more…'`.
 * @returns The injected loader row element (store it to remove later).
 */
export function appendScrollLoader(host: HTMLElement, text = 'Loading more…'): HTMLElement {
    const row = document.createElement('div');
    row.className = 'flex items-center justify-center gap-2 py-3 text-sm text-slate-400';

    const spinner = document.createElement('span');
    spinner.className =
        'h-4 w-4 animate-spin rounded-full border-2 border-slate-200 border-t-accent-main';

    row.appendChild(spinner);
    row.appendChild(document.createTextNode(text));
    host.appendChild(row);
    host.scrollTop = host.scrollHeight;

    return row;
}

/**
 * Removes a loader row previously injected by {@link appendScrollLoader}.
 * Null-safe — a no-op when the row is `null` or already detached.
 *
 * @param row - The loader row element, or `null`.
 * @returns {void}
 */
export function removeScrollLoader(row: HTMLElement | null): void {
    row?.remove();
}
