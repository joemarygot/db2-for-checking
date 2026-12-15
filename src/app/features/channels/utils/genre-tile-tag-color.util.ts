/** Angular Imports */
import { DOCUMENT, isPlatformBrowser } from '@angular/common';
import { DestroyRef, effect, inject, PLATFORM_ID, Renderer2 } from '@angular/core';

/** Only plain hex colours from the genre API are written into a generated stylesheet. */
const HEX_COLOR_PATTERN = /^#[0-9a-f]{3,8}$/i;

/** A gallery tile and the text colours of its genre tags, in tag order. */
export interface GenreTileTagColorSource {
    /** Tile name, matched against the tile's `aria-label`. */
    name: string;
    /** Genre text colours, in the same order as the tile's tags. */
    colors: string[];
}

/**
 * Escapes a value for use inside a double-quoted CSS attribute selector.
 *
 * @param value - The raw value.
 * @returns The escaped value.
 */
function escapeAttributeValue(value: string): string {
    return value.replace(/\\/g, '\\\\').replace(/"/g, '\\"');
}

/**
 * Builds dark-mode rules that tint each gallery tile's genre tags, and the tags in its
 * "Tags (N)" pop-up, with the genre's own colour.
 *
 * @param scopeSelector - Selector of the element wrapping the gallery.
 * @param tiles - The tiles with their genre colours.
 * @returns The stylesheet text.
 */
export function buildGenreTileTagColorRules(
    scopeSelector: string,
    tiles: GenreTileTagColorSource[],
): string {
    const rules: string[] = [];

    for (const tile of tiles) {
        if (!tile.name) continue;
        const name = escapeAttributeValue(tile.name);
        const itemSelector =
            `.dark ${scopeSelector} ntv-thumbnail-item:has(` +
            `[aria-label="${name}"], [aria-label="${name} (selected)"])`;

        tile.colors.forEach((color, index) => {
            if (!HEX_COLOR_PATTERN.test(color)) return;

            const targets = [
                `${itemSelector} .thumbnail-item__tags-popover-list > ntv-tag:nth-of-type(${index + 1}) .thumbnail-tag`,
            ];
            if (index === 0) {
                targets.push(`${itemSelector} .thumbnail-item__info-tag .thumbnail-tag`);
            }

            rules.push(
                `${targets.join(', ')} { color: ${color} !important; ` +
                    `background-color: color-mix(in srgb, ${color} 16%, transparent) !important; ` +
                    `filter: brightness(2.4) saturate(1.1); }`,
            );
        });
    }

    return rules.join('\n');
}

/**
 * Keeps a stylesheet in the document head that tints the gallery tiles' genre tags in dark
 * mode, and removes it when the calling component is destroyed. Call it from a constructor.
 *
 * @param scopeSelector - Selector of the element wrapping the gallery.
 * @param tiles - Reads the current tiles with their genre colours.
 */
export function bindGenreTileTagColors(
    scopeSelector: string,
    tiles: () => GenreTileTagColorSource[],
): void {
    if (!isPlatformBrowser(inject(PLATFORM_ID))) return;

    const document = inject(DOCUMENT);
    const renderer = inject(Renderer2);
    let style: HTMLStyleElement | null = null;

    effect(() => {
        const css = buildGenreTileTagColorRules(scopeSelector, tiles());
        if (!style) {
            style = renderer.createElement('style') as HTMLStyleElement;
            renderer.appendChild(document.head, style);
        }
        style.textContent = css;
    });

    inject(DestroyRef).onDestroy(() => {
        if (style) renderer.removeChild(document.head, style);
        style = null;
    });
}
