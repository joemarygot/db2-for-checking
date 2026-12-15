/**
 * Writes text to the clipboard and flashes a "Copied!" tooltip at the pointer.
 *
 * @remarks
 * Falls back to a hidden textarea and `document.execCommand('copy')` when the async
 * Clipboard API is unavailable or rejects — it also rejects on insecure origins, not just
 * on old browsers, so the fallback is reachable in normal development over plain HTTP.
 *
 * @param text - The text to place on the clipboard. No-ops when empty.
 * @param event - Pointer event used to position the tooltip; omit to skip the tooltip.
 */
export async function copyToClipboard(text: string, event?: MouseEvent): Promise<void> {
    if (!text) return;

    try {
        await navigator.clipboard.writeText(text);
    } catch {
        fallbackCopy(text);
    }

    if (event) showCopiedTooltip(event);
}

/**
 * Shows a transient "Copied!" tooltip near the clicked position.
 *
 * @param event - The originating pointer event.
 */
function showCopiedTooltip(event: MouseEvent): void {
    const tooltip = document.createElement('div');
    tooltip.textContent = 'Copied!';
    tooltip.style.cssText = `
        position: fixed;
        top: ${event.clientY - 35}px;
        left: ${event.clientX}px;
        transform: translateX(-50%);
        background: #1e293b;
        color: white;
        padding: 6px 12px;
        border-radius: 6px;
        font-size: 12px;
        font-weight: 500;
        z-index: 9999;
        pointer-events: none;
        animation: fadeInOut 1.5s ease forwards;
    `;

    const style = document.createElement('style');
    style.textContent = `
        @keyframes fadeInOut {
            0% { opacity: 0; transform: translateX(-50%) translateY(5px); }
            15% { opacity: 1; transform: translateX(-50%) translateY(0); }
            85% { opacity: 1; transform: translateX(-50%) translateY(0); }
            100% { opacity: 0; transform: translateX(-50%) translateY(-5px); }
        }
    `;

    document.head.appendChild(style);
    document.body.appendChild(tooltip);

    setTimeout(() => {
        tooltip.remove();
        style.remove();
    }, 1500);
}

/**
 * Copies via a detached textarea for environments without the async Clipboard API.
 *
 * @param text - The text to copy.
 */
function fallbackCopy(text: string): void {
    const textarea = document.createElement('textarea');
    textarea.value = text;

    // Keep it off-screen so selecting it doesn't scroll the page.
    textarea.style.position = 'fixed';
    textarea.style.left = '-9999px';

    document.body.appendChild(textarea);
    textarea.select();
    document.execCommand('copy');
    document.body.removeChild(textarea);
}
