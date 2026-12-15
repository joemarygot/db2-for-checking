/** Angular Imports */
import { Component, computed, input, output, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { FormFieldComponent } from '@shared/components/form-field/form-field.component';
import { ModalActionsComponent } from '@shared/components/modal-actions/modal-actions.component';
import { ModalHeadingComponent } from '@shared/components/modal-heading/modal-heading.component';

/** Third Party Imports */
import { Button, Input, Modal } from '@ntv360/component-pantry';

/** Core Imports */
import { ApiTag, ApiTagAssignment } from '@core/services/tags/tags.interfaces';

/** Local Imports */
import { AutocompleteComponent } from '@shared/components/autocomplete/autocomplete.component';
import { ModalCloseComponent } from '@shared/components/modal-close/modal-close.component';
import { MODAL_BUTTONS } from '@shared/constants/modal-buttons.constants';
import { getTagTextColor } from '../../utils/tag-color.util';

/** Modal that picks a record and chooses its tags. */
@Component({
    selector: 'app-assign-tags-modal',
    standalone: true,
    imports: [
        ModalCloseComponent,
        AutocompleteComponent,
        Button,
        FormsModule,
        Input,
        Modal,
        ModalHeadingComponent,
        ModalActionsComponent,
        FormFieldComponent,
    ],
    templateUrl: './assign-tags-modal.component.html',
    styleUrl: './assign-tags-modal.component.scss',
})
export class AssignTagsModalComponent {
    /** Button looks shared by the modal footers. */
    public modalButtons = MODAL_BUTTONS;

    /** Records that can be tagged. */
    public readonly assignments = input.required<ApiTagAssignment[]>();

    /** Every tag; system tags are kept but not offered. */
    public readonly tags = input.required<ApiTag[]>();

    /** Whether the save request is running. */
    public readonly isSaving = input<boolean>(false);

    /** Emitted with the record and the tags it should have. */
    public readonly save = output<{ assignmentId: string; tagIds: string[] }>();

    /** Emitted when the modal is dismissed. */
    public readonly closed = output<void>();

    /** Selected record id. */
    protected readonly assignmentId = signal<string>('');

    /** Tag search text. */
    protected readonly search = signal<string>('');

    /** Ids of the ticked tags. */
    protected readonly selectedIds = signal<string[]>([]);

    /** Tags offered, filtered by the search text. */
    protected readonly options = computed(() => {
        const term = this.search().trim().toLowerCase();
        const selected = this.selectedIds();

        return this.tags()
            .filter((tag) => !tag.isSystem && tag.name.toLowerCase().includes(term))
            .map((tag) => ({
                ...tag,
                isSelected: selected.includes(tag.tagId),
                textColor: getTagTextColor(tag.color),
            }));
    });

    /** Search box config of the assignee picker. */
    protected readonly assigneeConfig = {
        searchable: true,
        multiple: false,
        placeholder: 'Search dealer, host, advertiser, license or screen',
    };

    /** Records offered in the assignee picker, named with their kind. */
    protected readonly assigneeOptions = computed(() =>
        this.assignments().map((record) => ({
            label: `${record.name} (${record.kind})`,
            value: record.assignmentId,
        })),
    );

    /** Record shown as picked. */
    protected readonly selectedAssignee = signal<{ label: string; value: string }[]>([]);

    /**
     * Selects a record and ticks the tags it already has.
     *
     * @param option - Picked record, or null when cleared.
     */
    protected onAssigneeSelect(option: { label: string; value: string } | null): void {
        const id = option?.value ?? '';
        const record = this.assignments().find((item) => item.assignmentId === id);
        this.assignmentId.set(id);
        this.selectedAssignee.set(option ? [option] : []);
        this.selectedIds.set(record ? [...record.tagIds] : []);
    }

    /**
     * Ticks or unticks a tag.
     *
     * @param tagId - Tag to toggle.
     */
    protected toggle(tagId: string): void {
        this.selectedIds.update((ids) =>
            ids.includes(tagId) ? ids.filter((id) => id !== tagId) : [...ids, tagId],
        );
    }

    /** Emits the selection when a record is chosen. */
    protected onSave(): void {
        if (!this.assignmentId()) return;
        this.save.emit({ assignmentId: this.assignmentId(), tagIds: this.selectedIds() });
    }
}
