/** Angular Imports */
import {
    afterNextRender,
    DestroyRef,
    Directive,
    DOCUMENT,
    effect,
    ElementRef,
    inject,
    input,
} from '@angular/core';

/**
 * Makes the single-trigger date range calendar — `ntv-date-range-picker variant="single"`, or
 * `ntv-date-picker variant="date-range-single"` — close the way users expect: on a second click of
 * its trigger, and on any click outside it — including inside an `ntv-modal`.
 *
 * @description
 * Pantry (`@ntv360/component-pantry` 0.7.11) has two gaps here:
 * - The single-variant trigger only ever *opens* the popover: `onDrsTriggerClick` returns early
 *   when it is visible, the start/end label handlers only switch the active field, and the
 *   popover's click-outside listener ignores clicks on the trigger.
 * - That click-outside listener is a bubble-phase `document` listener, but `ntv-modal`'s content
 *   panel calls `$event.stopPropagation()` on every click, so clicks inside a modal never reach it.
 *
 * @remarks
 * One capture-phase `document` listener runs before either of those. While the popover is open:
 * clicks inside the calendar (teleported to `document.body` by pantry) pass through; a trigger
 * click is stopped and closes it, except on the *inactive* date label (so start/end still switch)
 * and the clear button; any other click closes it and still reaches its own target. Closing goes
 * through pantry's own click-outside path via a synthetic click on `document.body`. Relies on
 * pantry's internal class names — remove once pantry ships a fix.
 *
 * @example
 * <ntv-date-range-picker appDateRangeToggle variant="single" (dates)="onDatesChange($event)" />
 */
@Directive({
    selector: 'ntv-date-range-picker[appDateRangeToggle], ntv-date-picker[appDateRangeToggle]',
    standalone: true,
})
export class DateRangeToggleDirective {
    private elementRef = inject<ElementRef<HTMLElement>>(ElementRef);
    private destroyRef = inject(DestroyRef);
    private document = inject(DOCUMENT);

    /** The picker's `ntv-popover` host, grabbed before pantry teleports it to `document.body`. */
    private popoverEl: HTMLElement | null = null;

    /** Set while {@link close} dispatches its synthetic click, so this listener ignores it. */
    private isClosing: boolean = false;

    /** Forces the calendar shut while true, e.g. when the host disables the picker's section. */
    public forceClosed = input<boolean>(false, { alias: 'appDateRangeToggleClosed' });

    constructor() {
        effect(() => {
            if (this.forceClosed() && this.isOpen()) this.close();
        });

        afterNextRender(() => {
            this.popoverEl = this.elementRef.nativeElement.querySelector('ntv-popover');

            const listener = (event: MouseEvent): void => this.onDocumentClick(event);
            const keyListener = (event: KeyboardEvent): void => this.onDocumentKeydown(event);
            this.document.addEventListener('click', listener, true);
            this.document.addEventListener('keydown', keyListener, true);
            this.destroyRef.onDestroy(() => {
                this.document.removeEventListener('click', listener, true);
                this.document.removeEventListener('keydown', keyListener, true);
            });
        });
    }

    /** Whether the calendar popover is currently open. */
    private isOpen(): boolean {
        return !!this.elementRef.nativeElement.querySelector(
            '.date__picker--drs.date__picker--is-open',
        );
    }

    /**
     * Closes only the open calendar on Esc, so an enclosing `ntv-modal` stays open.
     *
     * @param event - The keydown event, caught in the capture phase on `document`.
     */
    private onDocumentKeydown(event: KeyboardEvent): void {
        if (event.key !== 'Escape') return;
        if (!this.isOpen()) return;

        event.stopPropagation();
        this.close();
    }

    /**
     * Closes the open calendar on a trigger click or an outside click.
     *
     * @param event - The click event, caught in the capture phase on `document`.
     */
    private onDocumentClick(event: MouseEvent): void {
        if (this.isClosing) return;

        const host = this.elementRef.nativeElement;
        if (!host.querySelector('.date__picker--drs.date__picker--is-open')) return;

        const target = event.target as HTMLElement | null;
        if (!target || this.popoverEl?.contains(target)) return;

        if (host.contains(target)) {
            if (target.closest('.date-range--clear-btn')) return;

            const label = target.closest('.date-range--start-date, .date-range--end-date');
            if (label && !label.classList.contains('drs-field--active')) return;

            event.stopPropagation();
        }

        this.close();
    }

    /** Closes the popover through pantry's own click-outside listener. */
    private close(): void {
        this.isClosing = true;
        this.document.body.dispatchEvent(new MouseEvent('click', { bubbles: true }));
        this.isClosing = false;
    }
}
