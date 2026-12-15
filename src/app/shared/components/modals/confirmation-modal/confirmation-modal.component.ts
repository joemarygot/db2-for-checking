/** Angular Imports */
import { Component, computed, effect, input, output, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';

/** Third Party Imports */
import { Button, ButtonConfig, Modal, ModalSizeVariant } from '@ntv360/component-pantry';

/** Shared Imports */
import { MODAL_BUTTONS } from '@shared/constants/modal-buttons.constants';
import { SVG_ICONS } from '@shared/constants/svg-icons.constants';

export type ConfirmationModalType =
    'success' | 'edit' | 'warning' | 'delete' | 'error' | 'delete-confirm';

/** Status the design system draws a glyph for. */
type StatusVariant = 'success' | 'error' | 'warning';

/** Confirm labels that read as a delete, eg. "Delete" or "Yes, delete". */
const DELETE_LABEL = /^\s*(yes,?\s*)?delete\b/i;

/** Width the design system gives every status modal. */
const MODAL_WIDTH = '500px';

@Component({
    selector: 'app-confirmation-modal',
    standalone: true,
    imports: [Modal, Button, FormsModule],
    templateUrl: './confirmation-modal.component.html',
    styleUrl: './confirmation-modal.component.scss',
})
export class ConfirmationModalComponent {
    /** Whether the modal is visible */
    public isVisible = input.required<boolean>();

    /** The type of confirmation modal */
    public type = input<ConfirmationModalType>('success');

    /**
     * The modal size preset. Contributes the pantry's padding only — width is fixed at 500px
     * for every confirmation modal, so this no longer widens or narrows the dialog.
     */
    public size = input<ModalSizeVariant | null>(null);

    /**
     * The title of the modal.
     *
     * @remarks
     * Bound with `[innerHTML]`, so a plain string works as-is, and a string containing simple
     * markup — e.g. `Delete <strong>3 licenses</strong>?` — renders that markup instead of the
     * literal tags. Angular's built-in HTML sanitizer runs on the value before it's rendered, so
     * only safe formatting tags (`<strong>`, `<em>`, `<b>`, `<br>`, etc.) come through; anything
     * else is stripped.
     */
    public title = input<string>('Modal title');

    /**
     * The message/body text of the modal.
     *
     * @remarks
     * Same `[innerHTML]` behavior as {@link title} — pass plain text, or text with inline markup
     * like `<strong>` to emphasize part of the message.
     */
    public message = input<string>('Modal message');

    /** Text for the primary action button */
    public confirmText = input<string>('Confirm');

    /** Text for the cancel/back button */
    public cancelText = input<string>('Cancel');

    /** Whether to show the cancel button. Defaults to `false` */
    public showCancelButton = input<boolean>(false);

    /**
     * Whether clicking the backdrop dismisses the modal. Defaults to `true`.
     * Set to `false` for outcomes that must be acknowledged with the action button.
     */
    public closeOnBackdrop = input<boolean>(true);

    /**
     * Whether pressing Escape closes the modal. Turn it off, with {@link closeOnBackdrop}, for a
     * confirmation that must be answered with one of its buttons.
     */
    public closeOnEscape = input<boolean>(true);

    /**
     * Whether the confirm button takes the accent fill when a cancel sits beside it.
     *
     * @remarks
     * Off by default, which leaves the cancel as the emphasised safe default. Turn it on for
     * flows where the confirm is the action the user opened the modal to take.
     */
    public emphasizeConfirm = input<boolean>(false);

    /**
     * Whether the emphasised action takes the brand gradient instead of the flat accent fill.
     *
     * @remarks
     * Off by default, so existing modals keep the flat accent. Applies to whichever button
     * currently carries the emphasis — see {@link emphasizeConfirm}.
     */
    public gradientAction = input<boolean>(false);

    /**
     * Optional flat fill for the confirm button, as a CSS colour.
     *
     * @remarks
     * Empty by default, leaving the fill to {@link emphasizeConfirm} / {@link gradientAction}.
     * Set it where the action carries its own colour, eg. the red on a deactivation warning.
     * Routed through the pantry's `color: 'custom'` with the gradient off, so it lands as a
     * solid fill rather than sitting under one.
     */
    public confirmColor = input<string>('');

    /**
     * Whether the modal hugs its content instead of taking the 350px minimum height.
     *
     * @remarks
     * Off by default, so short acknowledgements keep the floor that stops them collapsing to a
     * strip. Turn it on where the design draws the dialog at content height.
     */
    public readonly compact = input<boolean>(false);

    /**
     * Whether the confirm button uses the pantry's `primary` variant.
     *
     * @remarks
     * Overrides the {@link emphasizeConfirm} / {@link gradientAction} pairing, pinning the confirm
     * to the brand gradient and leaving the cancel neutral. {@link confirmColor} still wins over it.
     */
    public primaryConfirm = input<boolean>(false);

    /** Whether the confirm button takes the danger variant. */
    public dangerConfirm = input<boolean>(false);

    /**
     * Whether the modal takes the refined look of the Push Updates design: a 20px title, a
     * medium 14px message, and a compact notice. Buttons keep the shared equal-width layout.
     *
     * @remarks
     * Off by default, so every other confirmation keeps the look it has.
     */
    public refined = input<boolean>(false);

    /** Whether the confirm button is disabled by the caller, eg. until a projected checkbox is ticked. */
    public confirmDisabled = input<boolean>(false);

    /** Whether async operation is underway, eg. deleting content show spinner */
    public isLoading = input<boolean>(false);

    /**
     * Forces the status icon to the brand's orange (`warning`) tint regardless of {@link type},
     * keeping that type's glyph (eg. the success checkmark). Use where a flow's branding calls
     * for orange only, with no green/red status color.
     */
    public accentIcon = input<boolean>(false);

    /** Emits when the modal is closed */
    public modalClose = output<void>();

    /** Emits when the confirm button is clicked */
    public confirm = output<void>();

    /** Emits when the cancel button is clicked */
    public cancel = output<void>();

    /** Emits when the {@link alternativeLabel} link is clicked */
    public alternative = output<void>();

    /** Emits when any action button is clicked, with the type of action */
    public action = output<string>();

    /** The height of the modal */
    public height = input<string>('auto');

    /**
     * Optional disclaimer/note rendered below the message.
     * Use to surface side-effects or scope clarifications (e.g. what is/isn't affected).
     *
     * @remarks
     * Same `[innerHTML]` behavior as {@link title} and {@link message} — accepts plain text or
     * text with inline markup like `<strong>`.
     */
    public disclaimer = input<string>('');

    /**
     * Look of the {@link disclaimer} block.
     *
     * @remarks
     * `info` is the default grey note with a leading glyph. `danger` draws the tinted red
     * panel with centred text and no glyph, for consequences the user must not miss. `notice` is
     * a bordered box with a leading glyph, for a heads-up beside the message. `warning` is a
     * centred amber panel with no glyph, for a caution that is not destructive.
     * Rendered with `innerHTML`, so callers may bold the parts that carry the warning.
     */
    public disclaimerTone = input<'info' | 'danger' | 'notice' | 'warning'>('info');

    /** Sprite id of the glyph in front of the {@link disclaimer}; the info glyph when empty. */
    public disclaimerIcon = input<string>('');

    /**
     * Label of an optional alternative action, drawn as a text link below the disclaimer — for a
     * gentler choice beside the confirm, e.g. "Archive instead" on a delete. Empty shows no link.
     */
    public alternativeLabel = input<string>('');

    /** Plain text in front of the {@link alternativeLabel} link, e.g. "Want to keep them?". */
    public alternativePrompt = input<string>('');

    /** Text the user must type to enable the confirm action. Used by `delete-confirm` type. */
    public requiredText = input<string>('');

    /** Placeholder for the confirmation input. Used by `delete-confirm` type. */
    public confirmInputPlaceholder = input<string>('Type here to confirm');

    /** Path to the shared SVG sprite */
    public spritePath = 'assets/icons/icons-sprite.svg';

    /** Icon key map for `<use href>` references. */
    protected icons = SVG_ICONS;

    /** Internal value typed by the user in the confirmation input. */
    protected typedValue = signal<string>('');

    /** Size preset handed to the pantry modal; contributes padding, not width. */
    protected resolvedSize = computed<ModalSizeVariant>(() => this.size() ?? 'medium');

    /**
     * Width handed to the pantry modal.
     *
     * @remarks
     * Fixed rather than derived from {@link size} so every confirmation modal is the same width.
     * `modalWidth` outranks the preset's width inside the pantry component, and every preset caps
     * at `90vw`, so this still collapses on narrow viewports.
     */
    protected resolvedWidth = MODAL_WIDTH;

    /**
     * Status the modal communicates, collapsed from the six types onto the three the
     * design system draws a glyph for.
     */
    protected statusVariant = computed<StatusVariant>(() => {
        const type = this.type();
        if (type === 'success') return 'success';
        if (type === 'error') return 'error';
        return 'warning';
    });

    /** Sprite id of the 80px status glyph for the current status. */
    protected statusIcon = computed<string>(() => {
        switch (this.statusVariant()) {
            case 'success':
                return SVG_ICONS.statusSuccess;
            case 'error':
                return SVG_ICONS.statusError;
            default:
                return SVG_ICONS.statusWarning;
        }
    });

    /**
     * Look of the confirm button.
     *
     * @remarks
     * Always the brand gradient with the pantry's primary hover, whether or not a cancel sits
     * beside it. Destructive confirms, {@link dangerConfirm} or the `delete` types, take the
     * danger fill, and {@link confirmColor} overrides the rest.
     */
    protected confirmButtonConfig = computed<Partial<ButtonConfig>>(() => {
        if (this.isDestructive()) return MODAL_BUTTONS['danger'];
        const color = this.confirmColor();
        if (color) {
            return { variant: 'primary', color: 'custom', customColor: color, gradient: false };
        }
        return MODAL_BUTTONS['confirm'];
    });

    /**
     * Whether the confirm is destructive: {@link dangerConfirm}, a `delete` type, or a confirm
     * labelled with Delete.
     */
    private isDestructive = computed<boolean>(() => {
        const type = this.type();
        return (
            this.dangerConfirm() ||
            type === 'delete' ||
            type === 'delete-confirm' ||
            DELETE_LABEL.test(this.confirmText())
        );
    });

    /** Look of the cancel button, always the neutral grey. */
    protected cancelButtonConfig = computed<Partial<ButtonConfig>>(() => MODAL_BUTTONS['cancel']);

    /** Whether the cancel button is rendered alongside the confirm action. */
    protected showCancel = computed<boolean>(() => {
        if (this.showCancelButton()) return true;
        const type = this.type();
        return type === 'edit' || type === 'delete' || type === 'delete-confirm';
    });

    /**
     * Whether the confirm button should be disabled.
     *
     * @remarks
     * For `delete-confirm`, requires the typed value to match `requiredText` exactly
     * (case-sensitive, trimmed). Other types are never disabled by this modal.
     */
    protected isConfirmDisabled = computed<boolean>(() => {
        if (this.confirmDisabled()) return true;
        if (this.type() !== 'delete-confirm') return false;
        const required = this.requiredText().trim();
        return required.length === 0 || this.typedValue().trim() !== required;
    });

    constructor() {
        effect(() => {
            if (!this.isVisible()) this.typedValue.set('');
        });
    }

    /**
     * Handles the close action
     */
    protected onClose(): void {
        this.modalClose.emit();
    }

    /**
     * Handles the confirm action
     */
    protected onConfirm(): void {
        if (this.isConfirmDisabled() || this.isLoading()) return;
        this.action.emit(this.type());
        this.confirm.emit();
    }

    /**
     * Updates the typed value used to gate the confirm action.
     *
     * @param value - The current value of the confirmation input.
     */
    protected onTypedValueChange(value: string): void {
        this.typedValue.set(value);
    }

    /**
     * Handles the cancel action
     */
    protected onCancel(): void {
        this.action.emit('cancel');
        this.cancel.emit();
    }
}
