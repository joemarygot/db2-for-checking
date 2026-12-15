/** Angular Imports */
import { isPlatformBrowser } from '@angular/common';
import {
    Directive,
    effect,
    ElementRef,
    inject,
    input,
    OnDestroy,
    PLATFORM_ID,
    Renderer2,
} from '@angular/core';

/** Shared Imports */
import { copyToClipboard } from '@shared/utils';

/**
 * Appends a clickable copy icon beside the host element.
 *
 * @description
 * Unlike {@link CopyDirective}, which turns an element the caller already rendered into a
 * copy trigger, this one renders the affordance itself — so a field only has to say that it
 * is copyable, without its template growing a button and an svg.
 *
 * @remarks
 * The button is inserted as the host's next sibling rather than inside it, so text rules on
 * the host (truncation, `text-transform`) can't reach the icon, and it lands as its own flex
 * child of the row. Skipped entirely during SSR, where there is no clipboard to target.
 *
 * @example
 * ```html
 * <span [appCopyIcon]="item.copy ? item.value : ''">{{ item.value }}</span>
 * ```
 */
@Directive({
    selector: '[appCopyIcon]',
    standalone: true,
})
export class CopyIconDirective implements OnDestroy {
    /** Host element the icon is appended next to. */
    private el = inject(ElementRef<HTMLElement>);

    /** Renderer used for DOM writes so the directive stays SSR-safe. */
    private renderer = inject(Renderer2);

    /** Platform token used to skip rendering on the server. */
    private platformId = inject(PLATFORM_ID);

    /**
     * Text placed on the clipboard. An empty value removes the icon, which lets callers
     * bind a conditional expression instead of wrapping the host in `@if`.
     */
    public textToCopy = input<string>('', { alias: 'appCopyIcon' });

    /** Sprite id rendered inside the button. */
    public iconName = input<string>('copy');

    /** Title attribute on the button. */
    public copyTitle = input<string>('Copy');

    /** The rendered button, or `null` while there is nothing to copy. */
    private button: HTMLElement | null = null;

    /** Teardown for the button's click listener. */
    private removeClickListener: (() => void) | null = null;

    constructor() {
        effect(() => {
            const text = this.textToCopy();

            if (!text || !isPlatformBrowser(this.platformId)) {
                this.destroyButton();
                return;
            }

            if (!this.button) this.createButton();
        });
    }

    public ngOnDestroy(): void {
        this.destroyButton();
    }

    /**
     * Builds the button and its sprite icon, then inserts it after the host.
     */
    private createButton(): void {
        const button = this.renderer.createElement('button');
        this.renderer.setAttribute(button, 'type', 'button');
        this.renderer.setAttribute(button, 'title', this.copyTitle());
        this.renderer.setStyle(button, 'margin-left', '1px');
        this.renderer.addClass(button, 'copy-icon');

        const svg = this.renderer.createElement('svg', 'svg');
        this.renderer.setAttribute(svg, 'width', '14');
        this.renderer.setAttribute(svg, 'height', '14');

        const use = this.renderer.createElement('use', 'svg');
        // Plain `href`, matching the `[attr.href]` sprite references already used across these
        // templates. `Renderer2.setAttribute` takes a namespace *key* (`'xlink'`), not a URI,
        // so the deprecated `xlink:href` is easy to get subtly wrong and isn't needed here.
        this.renderer.setAttribute(use, 'href', `assets/icons/icons-sprite.svg#${this.iconName()}`);

        this.renderer.appendChild(svg, use);
        this.renderer.appendChild(button, svg);

        this.removeClickListener = this.renderer.listen(button, 'click', (event: MouseEvent) => {
            event.preventDefault();
            event.stopPropagation();
            copyToClipboard(this.textToCopy(), event);
        });

        const host = this.el.nativeElement;
        this.renderer.insertBefore(host.parentNode, button, host.nextSibling);
        this.button = button;
    }

    /**
     * Removes the button and its listener.
     */
    private destroyButton(): void {
        this.removeClickListener?.();
        this.removeClickListener = null;

        if (this.button) {
            this.renderer.removeChild(this.button.parentNode, this.button);
            this.button = null;
        }
    }
}
