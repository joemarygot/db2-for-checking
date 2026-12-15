/** Angular Imports */
import { Component, computed, input } from '@angular/core';

/**
 * Blocking progress modal shown while a save is in flight.
 *
 * @remarks
 * Deliberately has no actions and no dismiss path — the overlay swallows clicks instead of
 * closing, so a half-written record cannot be abandoned mid-request. Hosts drive it purely
 * from their `isSaving` signal and it disappears when that flips back.
 *
 * Card geometry, overlay and enter animations are shared with `UnsavedModalComponent` so the
 * two read as one component when they appear back to back in the same flow.
 *
 * Pair it with `withMinimumDuration` on the save chain: a request that resolves in under a
 * second otherwise flashes the modal on and straight back off, which reads as a glitch and
 * never completes a loop of the animation.
 *
 * @example
 * ```html
 * <app-saving-modal [isVisible]="isSaving()" />
 * ```
 */
@Component({
    selector: 'app-saving-modal',
    standalone: true,
    imports: [],
    templateUrl: './saving-modal.component.html',
    styleUrl: './saving-modal.component.scss',
})
export class SavingModalComponent {
    /** Whether the modal is rendered */
    public isVisible = input<boolean>(false);

    /** Heading text */
    public title = input<string>('Saving Changes');

    /** Body copy shown under the heading; pass an empty string to omit it */
    public message = input<string>('Please wait while your changes are being saved.');

    /**
     * Sprite icon id shown in place of the ring spinner, e.g. `screenshot` or `power`.
     *
     * @remarks Empty by default, which keeps the ring spinner. When set the card shrinks and the
     * title reads as a single line under the icon, for actions that are waiting on a device
     * rather than saving a record.
     */
    public icon = input<string>('');

    /** Title without its trailing dots, which the icon variant replaces with animated dots. */
    public iconTitle = computed(() => this.title().replace(/\s*(\.{3}|…)\s*$/, ''));

    /** Path to the shared SVG sprite */
    public spritePath: string = 'assets/icons/icons-sprite.svg';
}
