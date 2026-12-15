/** Angular Imports */
import { Component, computed, effect, input, output, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';

/** Third Party Imports */
import { Button, Input, Modal } from '@ntv360/component-pantry';

/** Shared Imports */
import { SVG_ICONS } from '@shared/constants';

/** Local Imports */
import { PLAYLIST_SLOT_MAX_COUNT } from '@features/playlists/constants';
import { ModalCloseComponent } from '@shared/components/modal-close/modal-close.component';

/** Keys that must never reach the slots field (sign, decimal, and scientific-notation characters). */
const DISALLOWED_COUNT_KEYS = new Set(['-', '+', '.', ',', 'e', 'E']);

/**
 * Add Slot modal of the single playlist page (Super Admin only).
 *
 * @description
 * A "dumb" form modal: it only collects how many empty slots to add, 1 to
 * {@link PLAYLIST_SLOT_MAX_COUNT}, and emits it via {@link add}. The host (`SinglePlaylistComponent`)
 * puts the slots at the start of the playlist.
 *
 * @example
 * <app-add-slot-modal
 *     [isVisible]="true"
 *     (add)="onAddSlots($event)"
 *     (cancel)="onCloseAddSlot()"
 *     (modalClose)="onCloseAddSlot()" />
 */
@Component({
    selector: 'app-add-slot-modal',
    standalone: true,
    imports: [ModalCloseComponent, Button, FormsModule, Input, Modal],
    templateUrl: './add-slot-modal.component.html',
    styleUrl: './add-slot-modal.component.scss',
})
export class AddSlotModalComponent {
    /** Whether the modal is rendered. */
    public isVisible = input.required<boolean>();

    /** Emits how many slots to add when the confirm button is pressed. */
    public add = output<number>();

    /** Emits when the modal is dismissed via Cancel. */
    public cancel = output<void>();

    /** Emits when the modal is dismissed via its close control. */
    public modalClose = output<void>();

    /** Most slots that can be added at a time. */
    protected readonly maxCount: number = PLAYLIST_SLOT_MAX_COUNT;

    /** Path to the global SVG sprite. */
    protected spritePath: string = 'assets/icons/icons-sprite.svg';

    /** Icon key map for `<use href>` references. */
    protected icons = SVG_ICONS;

    /** Number typed in the field, or null while it is empty. */
    protected count = signal<number | null>(1);

    /** Whether the field holds a whole number from 1 to {@link maxCount}. */
    protected isValid = computed<boolean>(() => {
        const count = this.count();
        return count !== null && count >= 1 && count <= this.maxCount;
    });

    /** Label of the confirm button: `Add 1 Slot`, `Add 3 Slots`, or `Add Slot` while the field is invalid. */
    protected confirmLabel = computed<string>(() => {
        const count = this.count();
        if (!this.isValid() || count === null) return 'Add Slot';
        return `Add ${count} ${count === 1 ? 'Slot' : 'Slots'}`;
    });

    constructor() {
        // Re-seed the field every time the modal is opened, so a cancelled edit does not linger.
        effect(() => {
            if (this.isVisible()) this.count.set(1);
        });
    }

    /**
     * Updates the count when the field changes. Anything but whole digits is ignored.
     *
     * @param value - Raw value from the input.
     */
    protected onCountChange(value: string | number | null): void {
        const raw = value === null ? '' : String(value);
        if (raw === '') {
            this.count.set(null);
            return;
        }
        if (/^\d+$/.test(raw)) this.count.set(Number(raw));
    }

    /**
     * Blocks keys that cannot make a whole number, and submits on Enter.
     *
     * @param event - The keydown event from the slots input.
     */
    protected onCountKeyDown(event: KeyboardEvent): void {
        if (event.key === 'Enter') {
            event.preventDefault();
            this.onAdd();
            return;
        }
        if (DISALLOWED_COUNT_KEYS.has(event.key)) event.preventDefault();
    }

    /**
     * Rejects pasted content unless it is purely digits.
     *
     * @param event - The paste event from the slots input.
     */
    protected onCountPaste(event: ClipboardEvent): void {
        const pasted = event.clipboardData?.getData('text') ?? '';
        if (!/^\d*$/.test(pasted)) event.preventDefault();
    }

    /** Emits the count, unless it is out of range. */
    protected onAdd(): void {
        const count = this.count();
        if (!this.isValid() || count === null) return;
        this.add.emit(count);
    }

    /** Dismisses the modal via the Cancel action. */
    protected onCancel(): void {
        this.cancel.emit();
    }

    /** Dismisses the modal via its close control. */
    protected onClose(): void {
        this.modalClose.emit();
    }
}
