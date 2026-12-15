/** Angular Imports */
import { ConnectedPosition, Overlay, OverlayRef } from '@angular/cdk/overlay';
import { ComponentPortal } from '@angular/cdk/portal';
import { Directive, ElementRef, inject, input, OnDestroy } from '@angular/core';

/** Local Imports */
import { TooltipPanelComponent } from './tooltip-panel.component';

/** Positions tried in order: below the host first, above it when there is no room underneath. */
const TOOLTIP_POSITIONS: ConnectedPosition[] = [
    { originX: 'start', originY: 'bottom', overlayX: 'start', overlayY: 'top', offsetY: 6 },
    { originX: 'start', originY: 'top', overlayX: 'start', overlayY: 'bottom', offsetY: -6 },
];

/**
 * Shows a short text tooltip once the pointer has rested on the host for a moment.
 *
 * @description
 * Opens only when the text is cropped or runs past the list it sits in, so a label that fits shows
 * nothing. The text is measured on the host's `.ntv-checkbox-text` when it has one, and on the host
 * itself otherwise.
 *
 * @example
 * ```html
 * <ntv-checkbox [label]="node.label" [appTooltip]="node.label"></ntv-checkbox>
 * ```
 */
@Directive({
    selector: '[appTooltip]',
    standalone: true,
    host: {
        '(mouseenter)': 'onEnter()',
        '(mouseleave)': 'onLeave()',
    },
})
export class TooltipDirective implements OnDestroy {
    /** Overlay service that positions and hosts the tooltip panel. */
    private overlay = inject(Overlay);

    /** The element the tooltip is anchored to. */
    private host = inject<ElementRef<HTMLElement>>(ElementRef);

    /** Text shown in the tooltip. Nothing shows while it is empty. */
    public appTooltip = input<string | null | undefined>('');

    /** Milliseconds the pointer must rest on the host before the tooltip opens. */
    public tooltipDelay = input<number>(500);

    /** Timer that opens the tooltip once the delay has passed. */
    private openTimer: ReturnType<typeof setTimeout> | null = null;

    /** Overlay of the open tooltip, if any. */
    private overlayRef: OverlayRef | null = null;

    /** Starts the delay when the pointer enters the host, if its text is cropped. */
    protected onEnter(): void {
        this.cancelTimer();
        const text = this.appTooltip();
        if (!text || !this.isCropped()) return;

        this.openTimer = setTimeout(() => this.show(text), this.tooltipDelay());
    }

    /** Cancels a pending open and closes the tooltip when the pointer leaves the host. */
    protected onLeave(): void {
        this.cancelTimer();
        this.hide();
    }

    /**
     * Whether the host's text is wider than the space it is given.
     *
     * @returns True when part of the text is hidden.
     */
    private isCropped(): boolean {
        const element = this.host.nativeElement;
        const text = element.querySelector<HTMLElement>('.ntv-checkbox-text') ?? element;
        const boundary =
            element.closest<HTMLElement>('.popover__rows--scroll, .popover__children') ??
            element.parentElement;

        if (text.scrollWidth > text.clientWidth) return true;
        if (!boundary) return false;

        return text.getBoundingClientRect().right > boundary.getBoundingClientRect().right;
    }

    /**
     * Attaches the panel to an overlay anchored to the host.
     *
     * @param text - The text to show.
     */
    private show(text: string): void {
        this.hide();

        const positionStrategy = this.overlay
            .position()
            .flexibleConnectedTo(this.host)
            .withPositions(TOOLTIP_POSITIONS);

        this.overlayRef = this.overlay.create({
            positionStrategy,
            scrollStrategy: this.overlay.scrollStrategies.reposition(),
        });

        const panel = this.overlayRef.attach(new ComponentPortal(TooltipPanelComponent));
        panel.setInput('text', text);
    }

    /** Disposes the open overlay, if any. */
    private hide(): void {
        this.overlayRef?.dispose();
        this.overlayRef = null;
    }

    /** Clears the pending open timer, if any. */
    private cancelTimer(): void {
        if (this.openTimer) clearTimeout(this.openTimer);
        this.openTimer = null;
    }

    /** Releases the timer and the overlay when the host is destroyed. */
    public ngOnDestroy(): void {
        this.cancelTimer();
        this.hide();
    }
}
