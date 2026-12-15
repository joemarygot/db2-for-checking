/** Angular Imports */
import { Component, computed, input, output } from '@angular/core';

/** Core Imports */
import {
    ChannelLibraryUploadCard,
    ChannelLibraryUploadCardAction,
} from '@core/services/channels/channel-library-upload.interfaces';

/** Shared Imports */
import {
    SVG_ICONS,
    SVG_SPRITE_PATH,
    UPLOAD_TOAST_ACTION_LABELS,
    UPLOAD_TOAST_LABELS,
    UPLOAD_TOAST_RING_CIRCUMFERENCE,
} from '@shared/constants';
import { UploadToastLabels } from '@shared/interfaces';

/** Corner card for a minimized uploader: one message per step, reopen, close and one action */
@Component({
    selector: 'app-upload-toast',
    standalone: true,
    templateUrl: './upload-toast.component.html',
    styleUrl: './upload-toast.component.scss',
})
export class UploadToastComponent {
    /** What the card shows for the current step */
    public card = input.required<ChannelLibraryUploadCard>();

    /** Emits when the card or its expand button is clicked */
    public restore = output<void>();

    /** Emits when the close button is clicked */
    public dismiss = output<void>();

    /** Emits the card's button action */
    public action = output<ChannelLibraryUploadCardAction>();

    /** Shared SVG icon ids */
    protected icons: typeof SVG_ICONS = SVG_ICONS;

    /** Path to the shared SVG sprite */
    protected spritePath: string = SVG_SPRITE_PATH;

    /** Card copy */
    protected labels: UploadToastLabels = UPLOAD_TOAST_LABELS;

    /** Button labels per action */
    protected actionLabels: Readonly<Record<ChannelLibraryUploadCardAction, string>> =
        UPLOAD_TOAST_ACTION_LABELS;

    /** Circumference of the progress ring */
    protected ringCircumference: number = UPLOAD_TOAST_RING_CIRCUMFERENCE;

    /** Whether the card shows progress */
    protected isBusy = computed<boolean>(() => this.card().tone === 'busy');

    /** Unfilled length of the progress ring */
    protected ringOffset = computed<number>(() => {
        const card = this.card();
        if (card.isIndeterminate) return this.ringCircumference * 0.72;
        return this.ringCircumference * (1 - (card.percent ?? 0) / 100);
    });

    /** Sprite icon for the card's step */
    protected icon = computed<string>(() => {
        const card = this.card();
        if (card.phase === 'cancelled') return SVG_ICONS.close;
        if (card.tone === 'ok') return SVG_ICONS.check;
        if (card.tone === 'warn' || card.tone === 'err') return SVG_ICONS.warning;
        return SVG_ICONS.upload;
    });

    /** Reopens the uploader when the step allows it */
    protected onRestore(): void {
        if (this.card().canRestore) this.restore.emit();
    }

    /**
     * Emits close without reopening the uploader through the card's click.
     *
     * @param event - The button click.
     */
    protected onDismiss(event: Event): void {
        event.stopPropagation();
        this.dismiss.emit();
    }

    /**
     * Emits the card's action without reopening the uploader through the card's click.
     *
     * @param event - The button click.
     * @param cardAction - The action to emit.
     */
    protected onAction(event: Event, cardAction: ChannelLibraryUploadCardAction): void {
        event.stopPropagation();
        this.action.emit(cardAction);
    }
}
