/** Angular Imports */
import { Component, computed, effect, input, output, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';

/** Third Party Imports */
import { Button, Input, Modal } from '@ntv360/component-pantry';

/** Shared Imports */
import { SVG_ICONS } from '@shared/constants';
import { ModalCloseComponent } from '@shared/components/modal-close/modal-close.component';

/** Keys that must never reach the position field (sign, decimal, and scientific-notation characters). */
const DISALLOWED_POSITION_KEYS = new Set(['-', '+', '.', ',', 'e', 'E']);

/**
 * Quick Move modal of a single content card on the single playlist page.
 *
 * @description
 * A "dumb" form modal: it only collects the new position and emits it via {@link move}. The host
 * (`PlaylistContentManagementComponent`) owns which card is moved and the reordering itself.
 *
 * @example
 * <app-quick-move-modal
 *     [isVisible]="true"
 *     [contentName]="card.name"
 *     [currentPosition]="2"
 *     [positionLimit]="10"
 *     (move)="onQuickMove($event)"
 *     (cancel)="onCloseQuickMove()"
 *     (modalClose)="onCloseQuickMove()" />
 */
@Component({
    selector: 'app-quick-move-modal',
    standalone: true,
    imports: [ModalCloseComponent, Button, FormsModule, Input, Modal],
    templateUrl: './quick-move-modal.component.html',
    styleUrl: './quick-move-modal.component.scss',
})
export class QuickMoveModalComponent {
    /** Whether the modal is rendered. */
    public isVisible = input.required<boolean>();

    /** Name of the content being moved, shown in the subtitle. */
    public contentName = input<string>('');

    /** 1-based position the content sits at now; the field is seeded with it. */
    public currentPosition = input.required<number>();

    /** Highest position the content can be moved to. */
    public positionLimit = input.required<number>();

    /** True while the host's reorder request is in flight, disabling the actions. */
    public isMoving = input<boolean>(false);

    /** Message shown when the host's reorder request failed. */
    public moveError = input<string | null>(null);

    /** Emits the 1-based position picked when Move is pressed. */
    public move = output<number>();

    /** Emits when the modal is dismissed via Cancel. */
    public cancel = output<void>();

    /** Emits when the modal is dismissed via its close control. */
    public modalClose = output<void>();

    /** Path to the global SVG sprite. */
    protected spritePath: string = 'assets/icons/icons-sprite.svg';

    /** Icon key map for `<use href>` references. */
    protected icons = SVG_ICONS;

    /** Position typed in the field, or null while it is empty. */
    protected position = signal<number | null>(null);

    /** Whether Move is available: a whole position within the limit that differs from the current one, with no request in flight. */
    protected canMove = computed<boolean>(() => {
        const position = this.position();
        return (
            !this.isMoving() &&
            position !== null &&
            position >= 1 &&
            position <= this.positionLimit() &&
            position !== this.currentPosition()
        );
    });

    constructor() {
        // Re-seed the field every time the modal is opened, so a cancelled edit does not linger.
        effect(() => {
            if (this.isVisible()) this.position.set(this.currentPosition());
        });
    }

    /**
     * Updates the position when the field changes. Anything but whole digits is ignored.
     *
     * @param value - Raw value from the input.
     */
    protected onPositionChange(value: string | number | null): void {
        const raw = value === null ? '' : String(value);
        if (raw === '') {
            this.position.set(null);
            return;
        }
        if (/^\d+$/.test(raw)) this.position.set(Number(raw));
    }

    /**
     * Blocks keys that cannot make a whole position, and submits on Enter.
     *
     * @param event - The keydown event from the position input.
     */
    protected onPositionKeyDown(event: KeyboardEvent): void {
        if (event.key === 'Enter') {
            event.preventDefault();
            this.onMove();
            return;
        }
        if (DISALLOWED_POSITION_KEYS.has(event.key)) event.preventDefault();
    }

    /**
     * Rejects pasted content unless it is purely digits.
     *
     * @param event - The paste event from the position input.
     */
    protected onPositionPaste(event: ClipboardEvent): void {
        const pasted = event.clipboardData?.getData('text') ?? '';
        if (!/^\d*$/.test(pasted)) event.preventDefault();
    }

    /** Emits the picked position, unless it cannot be moved to. */
    protected onMove(): void {
        const position = this.position();
        if (!this.canMove() || position === null) return;
        this.move.emit(position);
    }

    /** Dismisses the modal via the Cancel action. */
    protected onCancel(): void {
        if (this.isMoving()) return;
        this.cancel.emit();
    }

    /** Dismisses the modal via its close control. */
    protected onClose(): void {
        if (this.isMoving()) return;
        this.modalClose.emit();
    }
}
