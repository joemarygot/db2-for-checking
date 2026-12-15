/** Angular Imports */
import { ConnectedPosition, Overlay, OverlayConfig, OverlayRef } from '@angular/cdk/overlay';
import { TemplatePortal } from '@angular/cdk/portal';
import {
    Directive,
    effect,
    ElementRef,
    inject,
    input,
    OnDestroy,
    output,
    TemplateRef,
    ViewContainerRef,
} from '@angular/core';

/**
 * Connected positions tried in order by `Overlay.position().flexibleConnectedTo(...)`: below the
 * trigger first, flipping above it whenever the viewport doesn't have room underneath. Each is
 * offered in a right-aligned and a left-aligned flavour so the panel also flips horizontally
 * near the right edge of the viewport, not just vertically.
 */
const POPOVER_POSITIONS: ConnectedPosition[] = [
    { originX: 'end', originY: 'bottom', overlayX: 'end', overlayY: 'top', offsetY: 6 },
    { originX: 'end', originY: 'top', overlayX: 'end', overlayY: 'bottom', offsetY: -6 },
    { originX: 'start', originY: 'bottom', overlayX: 'start', overlayY: 'top', offsetY: 6 },
    { originX: 'start', originY: 'top', overlayX: 'start', overlayY: 'bottom', offsetY: -6 },
];

/**
 * Opens a CDK overlay anchored to the host element, flipping above the trigger instead of
 * spilling past the bottom of the viewport (and forcing a page scroll to see it) when there
 * isn't room below. One shared fix for every "+N more" / "Show more" overflow popover in the
 * app — genre tag overflows, overflow chips, and anything else in the same shape — so they all
 * reposition the same way instead of each hand-rolling a CSS `position: absolute` tooltip that
 * can only ever open downward.
 *
 * @remarks
 * The directive only opens/closes the overlay; the caller owns the open/closed state (so it can
 * also close the popover from a "+N" button's own click handler) and supplies the panel content
 * as an `<ng-template>`.
 *
 * @example
 * <button
 *     appOverlayPopover
 *     [appOverlayPopoverContent]="panel"
 *     [appOverlayPopoverOpen]="isOpen()"
 *     (appOverlayPopoverClosed)="isOpen.set(false)">
 *     Show more
 * </button>
 * <ng-template #panel>
 *     <div class="my-popover-panel">...</div>
 * </ng-template>
 */
@Directive({
    selector: '[appOverlayPopover]',
    standalone: true,
})
export class OverlayPopoverDirective implements OnDestroy {
    /** CDK overlay service used to create and position the floating panel */
    private readonly overlay = inject(Overlay);

    /** Host element the overlay is anchored to */
    private readonly elementRef = inject(ElementRef<HTMLElement>);

    /** View container the projected template is instantiated against */
    private readonly viewContainerRef = inject(ViewContainerRef);

    /** Template rendered inside the floating panel */
    public readonly content = input<TemplateRef<unknown> | null>(null, {
        alias: 'appOverlayPopoverContent',
    });

    /** Whether the popover should currently be open */
    public readonly isOpen = input<boolean>(false, { alias: 'appOverlayPopoverOpen' });

    /** Extra class(es) applied to the overlay's floating panel, for panel-specific styling */
    public readonly panelClass = input<string | string[]>('', {
        alias: 'appOverlayPopoverPanelClass',
    });

    /**
     * Caps the floating panel's width (e.g. `'260px'`). Set as an inline style directly on the
     * overlay pane via `OverlayConfig.maxWidth`, so it holds regardless of how the projected
     * content sizes itself — the panel's content can still be narrower and wrap onto more lines
     * (taller) instead of spilling wide.
     */
    public readonly maxWidth = input<string | number | undefined>(undefined, {
        alias: 'appOverlayPopoverMaxWidth',
    });

    /** Emits when the overlay should close itself (backdrop click) */
    public readonly closed = output<void>({ alias: 'appOverlayPopoverClosed' });

    /** The created overlay, lazily instantiated on first open and reused after that */
    private overlayRef: OverlayRef | null = null;

    constructor() {
        effect(() => {
            if (this.isOpen()) this.show();
            else this.hide();
        });
    }

    /** Removes the overlay from the DOM on component destroy */
    public ngOnDestroy(): void {
        this.overlayRef?.dispose();
    }

    /**
     * @private
     * @definition Creates the overlay on first use and attaches the projected template to it
     * @description Creates the overlay on first use and attaches the projected template to it
     * @returns void
     */
    private show(): void {
        const template = this.content();
        if (!template) return;

        if (!this.overlayRef) {
            const positionStrategy = this.overlay
                .position()
                .flexibleConnectedTo(this.elementRef)
                .withPositions(POPOVER_POSITIONS)
                .withPush(true);

            this.overlayRef = this.overlay.create(
                new OverlayConfig({
                    positionStrategy,
                    scrollStrategy: this.overlay.scrollStrategies.reposition(),
                    hasBackdrop: true,
                    backdropClass: 'cdk-overlay-transparent-backdrop',
                    panelClass: this.panelClass() || undefined,
                    maxWidth: this.maxWidth(),
                }),
            );

            // Stops the click here instead of letting it keep bubbling past our (invisible,
            // full-viewport) backdrop to `document` — otherwise a second click meant only to
            // dismiss this popover also reads, to any other global "click outside to close"
            // listener sitting further up (e.g. the genre autocomplete's own dropdown-close
            // logic), as a click outside *that* element too, closing it as an unwanted side
            // effect of closing this popover.
            this.overlayRef.backdropClick().subscribe((event) => {
                event.stopPropagation();
                this.closed.emit();
            });
        }

        if (!this.overlayRef.hasAttached()) {
            const portal = new TemplatePortal(template, this.viewContainerRef);
            this.overlayRef.attach(portal);
        }
    }

    /**
     * @private
     * @definition Detaches the panel without disposing the overlay, so reopening reuses it
     * @description Detaches the panel without disposing the overlay, so reopening reuses it
     * @returns void
     */
    private hide(): void {
        if (this.overlayRef?.hasAttached()) {
            this.overlayRef.detach();
        }
    }
}
