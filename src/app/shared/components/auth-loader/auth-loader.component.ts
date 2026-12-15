/** Angular Imports */
import { Component, inject, input } from '@angular/core';
import { DomSanitizer, SafeHtml } from '@angular/platform-browser';

/** Shared Imports */
import {
    AUTH_LOADER_DRAW_DURATION,
    AUTH_LOADER_DRAW_STAGGER,
    NTV360_WORDMARK_SVG,
} from '@shared/constants';

/**
 * Brand loading screen used by every authentication transition — session checks,
 * the Auth0 hosted-login hand-off, the OAuth callback exchange and sign-out.
 *
 * @description
 * Draws the NTV360 wordmark in while an auth request is in flight. Renders as a
 * full-height page by default, or as a fixed viewport overlay when it has to cover
 * an already-rendered shell.
 *
 * @remarks
 * The wordmark is inlined from {@link NTV360_WORDMARK_SVG} and animated in CSS
 * rather than handed to pantry's `<ntv-logo-loader>`, which renders nothing on the
 * server and calls `replaceChildren()` on a DOM that has no such method. Every auth
 * screen is server-rendered, and the session probe redirects as soon as hydration
 * lands, so a JS-driven wordmark never got a frame on screen there. Inline markup
 * plus a stroke-dash keyframe paints the logo in the very first response.
 *
 * @example
 * ```html
 * <app-auth-loader caption="Verifying your session..." />
 * <app-auth-loader [overlay]="true" caption="Signing you out..." />
 * ```
 */
@Component({
    selector: 'app-auth-loader',
    standalone: true,
    templateUrl: './auth-loader.component.html',
    styleUrl: './auth-loader.component.scss',
})
export class AuthLoaderComponent {
    /** Status line rendered under the wordmark. Hidden when empty. */
    public caption = input<string>('');

    /** CSS width of the wordmark; height follows the source aspect ratio. */
    public size = input<string>('260px');

    /** Renders as a fixed full-viewport overlay instead of an in-flow page. */
    public overlay = input<boolean>(false);

    /** Accessible label announced while the loader is on screen. */
    public label = input<string>('Loading');

    /** Prepared wordmark markup, trusted because it ships in the bundle. */
    protected readonly logoSvg: SafeHtml =
        inject(DomSanitizer).bypassSecurityTrustHtml(NTV360_WORDMARK_SVG);

    /** Seconds per draw pass — bound to CSS, paired with `AUTH_LOADER_MIN_DISPLAY_MS`. */
    protected readonly drawDuration = AUTH_LOADER_DRAW_DURATION;

    /** Spread of the per-shape start delays — bound to CSS, paired with the display floor. */
    protected readonly drawStagger = AUTH_LOADER_DRAW_STAGGER;
}
