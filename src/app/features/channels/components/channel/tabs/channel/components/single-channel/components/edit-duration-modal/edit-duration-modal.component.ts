/** Angular Imports */
import { Component, computed, effect, input, output, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormControl, ReactiveFormsModule } from '@angular/forms';
import { CheckboxCardComponent } from '@shared/components/checkbox-card/checkbox-card.component';

/** Third Party Imports */
import { Button, Checkbox, Input, Modal } from '@ntv360/component-pantry';

/** Shared Imports */
import { SVG_ICONS } from '@shared/constants';

/** Local Imports */
import { ModalCloseComponent } from '@shared/components/modal-close/modal-close.component';
import { MODAL_BUTTONS } from '@shared/constants/modal-buttons.constants';
import { SingleChannelContentItem } from '../../single-channel.interfaces';

/** Payload emitted when the image-duration form is submitted */
export interface EditDurationSaveEvent {
    itemId: string;
    durationSeconds: number;
    /** Whether the new duration should be applied to every image asset in the channel */
    applyToAll: boolean;
}

/** Default duration seeded into the field for an image with no duration recorded yet */
const DEFAULT_IMAGE_DURATION_SECONDS = 20;

@Component({
    selector: 'app-edit-duration-modal',
    standalone: true,
    imports: [
        ModalCloseComponent,
        Button,
        Checkbox,
        Input,
        Modal,
        ReactiveFormsModule,
        CheckboxCardComponent,
    ],
    templateUrl: './edit-duration-modal.component.html',
    styleUrl: './edit-duration-modal.component.scss',
})
export class EditDurationModalComponent {
    /** Button looks shared by the modal footers. */
    public modalButtons = MODAL_BUTTONS;

    /** Whether the modal is shown */
    public isVisible = input.required<boolean>();

    /** The content item being edited — null while the modal is closed */
    public item = input<SingleChannelContentItem | null>(null);

    /** True while the update request is in flight, disabling the actions */
    public isSaving = input<boolean>(false);

    /** Message shown when the update failed, so the admin can retry without retyping */
    public errorMessage = input<string | null>(null);

    /** Emits the new duration when Save is pressed (image content only) */
    public save = output<EditDurationSaveEvent>();

    /** Emits when the modal is dismissed via Cancel / Back to contents */
    public cancel = output<void>();

    /** Emits when the modal is dismissed via its close control or backdrop */
    public modalClose = output<void>();

    /** Path to the global SVG sprite */
    public spritePath = 'assets/icons/icons-sprite.svg';

    /** Icon key map for `<use href>` references */
    public icons = SVG_ICONS;

    /** Duration seeded for an image with no duration recorded yet, shown in the field's label */
    public defaultDurationSeconds = DEFAULT_IMAGE_DURATION_SECONDS;

    /** Whether the item being edited is a video — video duration comes from the file itself */
    public isVideoContent = computed(() => this.item()?.mediaType === 'video');

    /** Bound to the duration field (image content only) */
    public durationControl = new FormControl<number>(DEFAULT_IMAGE_DURATION_SECONDS, {
        nonNullable: true,
    });

    /** Whether the new duration should be applied to every image asset in the channel */
    public applyToAll = signal<boolean>(false);

    /** Mirrors the control's value so Save can react to typing */
    public typedDuration = signal<number>(DEFAULT_IMAGE_DURATION_SECONDS);

    /** The duration currently stored on the item, defaulting the same way the field does */
    private currentDuration = computed(
        () => this.item()?.duration || DEFAULT_IMAGE_DURATION_SECONDS,
    );

    /** Whether the typed duration differs from the one stored on the item */
    public hasChanges = computed<boolean>(() => this.typedDuration() !== this.currentDuration());

    /**
     * Save is available once a positive, changed duration is typed and no request is running.
     *
     * @remarks Gating on the change keeps a reopened modal from resubmitting the duration it was
     * seeded with, which would spend a request to write what is already stored.
     */
    public canSave = computed<boolean>(
        () => !this.isSaving() && this.hasChanges() && this.typedDuration() > 0,
    );

    constructor() {
        // Reopening for a different item must not carry the previous one's typed value over.
        effect(() => {
            if (this.isVisible()) {
                const duration = this.currentDuration();
                this.durationControl.setValue(duration);
                this.typedDuration.set(duration);
                this.applyToAll.set(false);
            }
        });

        this.durationControl.valueChanges
            .pipe(takeUntilDestroyed())
            .subscribe((value) => this.typedDuration.set(Math.round(Number(value)) || 0));
    }

    /**
     * @public
     * @description Submits the typed duration to the parent.
     * @returns void
     */
    public onSave(): void {
        const item = this.item();
        if (!this.canSave() || !item) return;

        this.save.emit({
            itemId: item.id,
            durationSeconds: this.typedDuration(),
            applyToAll: this.applyToAll(),
        });
    }

    /**
     * @public
     * @description Dismisses the modal via Cancel / Back to contents.
     * @returns void
     */
    public onCancel(): void {
        this.cancel.emit();
    }

    /**
     * @public
     * @description Dismisses the modal via its close control.
     * @returns void
     */
    public onClose(): void {
        this.modalClose.emit();
    }
}
