/** Angular Imports */
import { Component, output } from '@angular/core';

/** Shared Imports */
import { SVG_ICONS } from '@shared/constants/svg-icons.constants';

/**
 * The X that dismisses a modal.
 *
 * @remarks
 * Pins itself to the top right of the modal card, so a modal only has to place it inside its
 * content and bind {@link closed} to the same handler as its `modalClose`.
 */
@Component({
    selector: 'app-modal-close',
    standalone: true,
    templateUrl: './modal-close.component.html',
    styleUrl: './modal-close.component.scss',
})
export class ModalCloseComponent {
    /** Emits when the X is clicked. */
    public closed = output<void>();

    /** Path to the shared SVG sprite. */
    public spritePath = 'assets/icons/icons-sprite.svg';

    /** Icon key map for `<use href>` references. */
    public icons = SVG_ICONS;
}
