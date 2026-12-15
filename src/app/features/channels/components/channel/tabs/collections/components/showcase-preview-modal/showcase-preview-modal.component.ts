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
    output,
    PLATFORM_ID,
    signal,
    viewChild,
} from '@angular/core';
import { DomSanitizer, SafeResourceUrl } from '@angular/platform-browser';

/** Third Party Imports */
import { Modal } from '@ntv360/component-pantry';

/** Shared Imports */
import { SVG_ICONS } from '@shared/constants';

/** Local Imports */
import {
    SHOWCASE_PREVIEW_ACTIONS,
    SHOWCASE_PREVIEW_CHROME_PX,
    SHOWCASE_PREVIEW_COPY,
    SHOWCASE_PREVIEW_DOTS,
    SHOWCASE_PREVIEW_SCROLLBAR_PX,
    SHOWCASE_PREVIEW_VIEWPORT_WIDTH,
} from '../../collections.constants';
import {
    ShowcasePreviewAction,
    ShowcasePreviewActionId,
    ShowcasePreviewCopy,
    ShowcasePreviewDot,
    ShowcasePreviewSize,
} from '../../collections.interfaces';
import { ModalCloseComponent } from '@shared/components/modal-close/modal-close.component';

/**
 * Preview modal for the Hero Contents "Preview" button — frames the public showcase site.
 *
 * @description
 * The site is laid out {@link SHOWCASE_PREVIEW_VIEWPORT_WIDTH} wide and scaled down to the
 * stage's width, so it renders as it does on a desktop screen instead of reflowing to the
 * modal. Its viewport height is whatever fills the stage at that scale, so the window uses
 * the whole stage rather than letterboxing a fixed aspect ratio.
 *
 * @example
 * <app-showcase-preview-modal
 *     [isVisible]="showShowcasePreview()"
 *     [url]="showcaseUrl()"
 *     (modalClose)="closeShowcasePreview()" />
 */
@Component({
    selector: 'app-showcase-preview-modal',
    standalone: true,
    imports: [ModalCloseComponent, Modal],
    templateUrl: './showcase-preview-modal.component.html',
    styleUrl: './showcase-preview-modal.component.scss',
})
export class ShowcasePreviewModalComponent {
    /** Marks the showcase URL as safe to frame */
    private sanitizer = inject(DomSanitizer);

    /** Platform id, so the stage is only measured in the browser */
    private platformId = inject(PLATFORM_ID);

    /** Disconnects the stage observer */
    private destroyRef = inject(DestroyRef);

    /** Whether the modal is visible */
    public isVisible = input.required<boolean>();

    /** Showcase site URL, from runtime config */
    public url = input<string>('');

    /** Emits when the modal is dismissed */
    public modalClose = output<void>();

    /** Relative path to the SVG sprite asset */
    public spritePath: string = 'assets/icons/icons-sprite.svg';

    /** Sprite-based icon ids */
    public icons: typeof SVG_ICONS = SVG_ICONS;

    /** Modal copy */
    public readonly copy: ShowcasePreviewCopy = SHOWCASE_PREVIEW_COPY;

    /** Window-control dots of the browser bar */
    public readonly dots: ShowcasePreviewDot[] = SHOWCASE_PREVIEW_DOTS;

    /** Frame width: the desktop width plus enough that the site's scrollbar is clipped off */
    public readonly frameWidth: number =
        SHOWCASE_PREVIEW_VIEWPORT_WIDTH + SHOWCASE_PREVIEW_SCROLLBAR_PX;

    /** Padded area the browser window is fitted into */
    private fitArea = viewChild<ElementRef<HTMLElement>>('fitArea');

    /** Size of {@link fitArea}, refreshed as the modal resizes */
    private fitSize = signal<ShowcasePreviewSize>({ width: 0, height: 0 });

    /** Whether the framed site is still loading */
    public isLoading = signal<boolean>(true);

    /** Bumped by Reload to remount the frame */
    public frameKey = signal<number>(0);

    /**
     * Iframe source for {@link url}, or `null` when none is configured.
     *
     * @remarks
     * Bypassing the sanitizer is safe here: the URL comes from the server's runtime config
     * (`/api/config` → `showcaseUrl`), never from user input.
     */
    public frameUrl = computed<SafeResourceUrl | null>(() => {
        const url: string = this.url();
        return url ? this.sanitizer.bypassSecurityTrustResourceUrl(url) : null;
    });

    /** Header buttons; Reload and Open in new tab only exist with a URL to act on */
    public actions = computed<ShowcasePreviewAction[]>(() =>
        SHOWCASE_PREVIEW_ACTIONS.filter((action) => !action.needsUrl || !!this.frameUrl()),
    );

    /** Host and path shown in the browser bar, without the protocol */
    public displayUrl = computed<string>(() => {
        const url: string = this.url();
        try {
            const parsed: URL = new URL(url);
            return `${parsed.host}${parsed.pathname === '/' ? '' : parsed.pathname}`;
        } catch {
            return url;
        }
    });

    /** Scale that fits the desktop width across the stage */
    public scale = computed<number>(() => {
        const size: ShowcasePreviewSize = this.fitSize();
        if (!size.width || size.height <= SHOWCASE_PREVIEW_CHROME_PX) return 0;

        return size.width / SHOWCASE_PREVIEW_VIEWPORT_WIDTH;
    });

    /** Rendered width of the browser window — the full stage width */
    public windowWidth = computed<number>(() => this.fitSize().width);

    /** Rendered height of the site area — whatever the stage leaves under the browser bar */
    public screenHeight = computed<number>(() =>
        Math.max(this.fitSize().height - SHOWCASE_PREVIEW_CHROME_PX, 0),
    );

    /** Viewport height the site is laid out at, so it fills {@link screenHeight} once scaled */
    public frameHeight = computed<number>(() => {
        const scale: number = this.scale();
        return scale ? this.screenHeight() / scale : 0;
    });

    constructor() {
        if (!isPlatformBrowser(this.platformId) || typeof ResizeObserver === 'undefined') return;

        const observer: ResizeObserver = new ResizeObserver(([entry]) => {
            if (!entry) return;
            this.fitSize.set({
                width: entry.contentRect.width,
                height: entry.contentRect.height,
            });
        });
        this.destroyRef.onDestroy(() => observer.disconnect());

        // The fit area only exists while a URL is configured; re-observe when it mounts.
        effect((onCleanup) => {
            const area: HTMLElement | undefined = this.fitArea()?.nativeElement;
            if (!area) return;

            observer.observe(area);
            onCleanup(() => observer.unobserve(area));
        });
    }

    /**
     * Runs a header button.
     *
     * @param id - The button that was clicked.
     */
    public onAction(id: ShowcasePreviewActionId): void {
        switch (id) {
            case 'reload':
                this.onReload();
                break;
            case 'open':
                this.onOpenInNewTab();
                break;
        }
    }

    /** Hides the loading overlay once the site has loaded. */
    public onFrameLoad(): void {
        this.isLoading.set(false);
    }

    /** Reloads the framed site. */
    public onReload(): void {
        this.isLoading.set(true);
        this.frameKey.update((key) => key + 1);
    }

    /** Opens the showcase site in a new tab. */
    public onOpenInNewTab(): void {
        if (!isPlatformBrowser(this.platformId) || !this.url()) return;
        window.open(this.url(), '_blank', 'noopener');
    }

    /** Dismisses the modal. */
    public onClose(): void {
        this.modalClose.emit();
    }
}
