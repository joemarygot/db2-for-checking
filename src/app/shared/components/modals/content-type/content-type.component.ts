/** Angular Imports */
import { Component, computed, effect, input, output, signal } from '@angular/core';

/** Third Party Imports */
import { Button, Modal } from '@ntv360/component-pantry';

/** Shared Imports */
import { SVG_ICONS } from '@shared/constants/svg-icons.constants';
import { ModalCloseComponent } from '@shared/components/modal-close/modal-close.component';

/** What the user is adding — content on its own, content as a block, or an empty slot. */
export type ContentTypeValue = 'single' | 'block' | 'slot';

/** Skeleton drawing a card shows above its label. */
export type ContentTypeIllustration = 'single' | 'block' | 'slot';

/** One selectable card in the modal. */
export interface ContentTypeOption {
    /** Value emitted when the card is chosen */
    value: ContentTypeValue;
    /** Label drawn under the skeleton */
    label: string;
    /** Which skeleton the card draws */
    illustration: ContentTypeIllustration;
    /** Whether the card is unavailable in the current flow */
    disabled?: boolean;
}

/** The pair the design ships with, and the default for {@link ContentTypeComponent.options}. */
export const CONTENT_TYPE_OPTIONS: ContentTypeOption[] = [
    { value: 'single', label: 'Single Content', illustration: 'single' },
    { value: 'block', label: 'Block', illustration: 'block' },
];

/** The Add Slot card a caller appends to {@link CONTENT_TYPE_OPTIONS} when slots can be added. */
export const CONTENT_TYPE_SLOT_OPTION: ContentTypeOption = {
    value: 'slot',
    label: 'Add Slot',
    illustration: 'slot',
};

/** Width the design gives the dialog — two 220px cards, a 20px gutter and the 20px insets. */
const MODAL_WIDTH = '500px';

/** Width once a third card joins — three 220px cards, two 20px gutters and the 20px insets. */
const MODAL_WIDTH_THREE_CARDS = '740px';

/**
 * Content Type modal — asks whether the content being added plays individually or as a block,
 * and hands the answer back to whoever opened it.
 *
 * @description
 * Purely presentational: it owns the pending selection while open and emits on submit, leaving
 * the caller to decide what the choice means. The cards come from
 * {@link ContentTypeComponent.options}, which defaults to {@link CONTENT_TYPE_OPTIONS} — pass a
 * different set to relabel, reorder, or grey one out for a flow that cannot take it.
 *
 * @example Gating the add-content wizard on a content type
 * <app-content-type
 *     [isVisible]="showContentTypeModal()"
 *     [selected]="selectedContentType()"
 *     (confirm)="onContentTypeChosen($event)"
 *     (cancel)="showContentTypeModal.set(false)"
 *     (modalClose)="showContentTypeModal.set(false)" />
 */
@Component({
    selector: 'app-content-type',
    standalone: true,
    imports: [ModalCloseComponent, Button, Modal],
    templateUrl: './content-type.component.html',
    styleUrl: './content-type.component.scss',
})
export class ContentTypeComponent {
    /** Whether the modal is shown */
    public isVisible = input.required<boolean>();

    /** Heading of the modal */
    public title = input<string>('Content Type');

    /** Supporting line under the heading */
    public subtitle = input<string>(
        'Highlights how the content will be played (individually or as a block)',
    );

    /** Cards the user picks from. Defaults to the design's Single Content / Block pair. */
    public options = input<ContentTypeOption[]>(CONTENT_TYPE_OPTIONS);

    /**
     * Content type the modal opens on, or `null` to open with nothing picked.
     *
     * @remarks
     * Seeds the pending selection each time the modal opens, so reopening after a cancel starts
     * from the caller's value rather than whatever was last clicked.
     */
    public selected = input<ContentTypeValue | null>(null);

    /** Text for the primary action button */
    public confirmText = input<string>('Submit');

    /** Text for the cancel button */
    public cancelText = input<string>('Cancel');

    /** Whether clicking the backdrop dismisses the modal. Defaults to `false`. */
    public closeOnBackdrop = input<boolean>(false);

    /** Whether the submit is waiting on the caller, eg. creating the content */
    public isLoading = input<boolean>(false);

    /** Emits the chosen content type when the submit button is pressed */
    public confirm = output<ContentTypeValue>();

    /** Emits the content type each time a card is picked, before submit */
    public selectionChange = output<ContentTypeValue>();

    /** Emits when the cancel button is pressed */
    public cancel = output<void>();

    /** Emits when the modal is dismissed via its close control or the backdrop */
    public modalClose = output<void>();

    /** Path to the global SVG sprite */
    public spritePath = 'assets/icons/icons-sprite.svg';

    /** Icon key map for `<use href>` references */
    public icons = SVG_ICONS;

    /** Width handed to the pantry modal — fixed per card count so every opening is the same size */
    public modalWidth = computed<string>(() =>
        this.options().length > 2 ? MODAL_WIDTH_THREE_CARDS : MODAL_WIDTH,
    );

    /** Content type picked so far, held here until submit so a cancel leaves the caller untouched */
    public selection = signal<ContentTypeValue | null>(null);

    /** Whether the submit action is available — a card is picked and nothing is in flight */
    public canSubmit = computed<boolean>(() => this.selection() !== null && !this.isLoading());

    constructor() {
        // Reopening must start from the caller's value, not the card clicked the last time round.
        effect(() => {
            if (!this.isVisible()) return;
            this.selection.set(this.selected());
        });
    }

    /**
     * Records the card the user picked and announces it, leaving the modal open.
     *
     * @param option - The card that was clicked.
     */
    public onSelect(option: ContentTypeOption): void {
        if (option.disabled) return;

        this.selection.set(option.value);
        this.selectionChange.emit(option.value);
    }

    /**
     * Hands the pending selection to the caller.
     */
    public onSubmit(): void {
        const selection = this.selection();
        if (!this.canSubmit() || !selection) return;

        this.confirm.emit(selection);
    }

    /**
     * Dismisses the modal via the cancel button.
     */
    public onCancel(): void {
        this.cancel.emit();
    }

    /**
     * Dismisses the modal via its close control or the backdrop.
     */
    public onClose(): void {
        this.modalClose.emit();
    }
}
