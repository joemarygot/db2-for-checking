/** Angular Imports */
import { Component, OnInit, computed, input, output, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { FormFieldComponent } from '@shared/components/form-field/form-field.component';
import { ModalActionsComponent } from '@shared/components/modal-actions/modal-actions.component';
import { ModalHeadingComponent } from '@shared/components/modal-heading/modal-heading.component';

/** Third Party Imports */
import { Button, Input, Modal, Popover } from '@ntv360/component-pantry';

/** Core Imports */
import { ApiTag, SaveTagDto } from '@core/services/tags/tags.interfaces';

/** Local Imports */
import { ColorPickerComponent } from '@shared/components/color-picker/color-picker.component';
import { ModalCloseComponent } from '@shared/components/modal-close/modal-close.component';
import { MODAL_BUTTONS } from '@shared/constants/modal-buttons.constants';
import { TAG_COLOR_PRESETS } from '../../constants/tags.constants';
import { getTagTextColor } from '../../utils/tag-color.util';

/** Modal that creates a tag or edits an existing one. */
@Component({
    selector: 'app-tag-form-modal',
    standalone: true,
    imports: [
        ModalCloseComponent,
        Button,
        ColorPickerComponent,
        FormsModule,
        Input,
        Modal,
        Popover,
        ModalHeadingComponent,
        ModalActionsComponent,
        FormFieldComponent,
    ],
    templateUrl: './tag-form-modal.component.html',
    styleUrl: './tag-form-modal.component.scss',
})
export class TagFormModalComponent implements OnInit {
    /** Button looks shared by the modal footers. */
    public modalButtons = MODAL_BUTTONS;

    /** Tag being edited, or null when creating. */
    public readonly tag = input<ApiTag | null>(null);

    /** Names already taken by other tags. */
    public readonly takenNames = input<string[]>([]);

    /** Whether the save request is running. */
    public readonly isSaving = input<boolean>(false);

    /** Emitted with the new name and colour. */
    public readonly save = output<SaveTagDto>();

    /** Emitted when the modal is dismissed. */
    public readonly closed = output<void>();

    /** Preset colour swatches. */
    protected readonly presets = TAG_COLOR_PRESETS;

    /** Name being typed. */
    protected readonly name = signal<string>('');

    /** Selected colour. */
    protected readonly color = signal<string>(TAG_COLOR_PRESETS[0]);

    /** Text colour of the preview pill. */
    protected readonly textColor = computed<string>(() => getTagTextColor(this.color()));

    /** Whether the typed name already belongs to another tag. */
    protected readonly isDuplicate = computed<boolean>(() => {
        const typed = this.name().trim().toLowerCase();
        return this.takenNames().some((taken) => taken.toLowerCase() === typed);
    });

    /** Whether the form can be saved. */
    protected readonly canSave = computed<boolean>(
        () => !!this.name().trim() && !this.isDuplicate() && !this.isSaving(),
    );

    /** Fills the form from the tag being edited. */
    public ngOnInit(): void {
        const tag = this.tag();
        if (!tag) return;
        this.name.set(tag.name);
        this.color.set(tag.color);
    }

    /** Emits the form value when it is valid. */
    protected onSave(): void {
        if (!this.canSave()) return;
        this.save.emit({ name: this.name().trim(), color: this.color() });
    }
}
