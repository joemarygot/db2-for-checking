/** Angular Imports */
import { Component, computed, effect, input, output, signal, untracked } from '@angular/core';
import { FormsModule } from '@angular/forms';

/** Third Party Imports */
import {
    Button,
    Dropdown,
    DropdownConfig,
    DropdownOption,
    Input,
    Modal,
} from '@ntv360/component-pantry';

/** Core Imports */
import { UpdateCollectionRequest } from '@core/services/channels/collection.interfaces';

/** Shared Imports */
import { SVG_ICONS } from '@shared/constants';

/** Local Imports */
import { COLLECTION_NAME_MAX_LENGTH } from '@features/channels/components/create-collection/steps/collection-preview/collection-preview.constants';
import { MODAL_CANCEL_COLOR } from '../../collections.constants';
import { UICollection } from '../../collections.interfaces';
import { ModalCloseComponent } from '@shared/components/modal-close/modal-close.component';

/**
 * Edit Collection modal — renames a collection and moves it to another position.
 *
 * @description
 * Owns the form only. Emits the changed fields through {@link save}; the host patches the
 * collection, toggles {@link isSaving} while it runs, and closes the modal on success.
 *
 * @example
 * <app-edit-collection-modal
 *     [isVisible]="!!editingCollection()"
 *     [collection]="editingCollection()"
 *     [positionCount]="totalCollections()"
 *     [isSaving]="isSavingEdit()"
 *     (save)="onEditSave($event)"
 *     (modalClose)="closeEdit()" />
 */
@Component({
    selector: 'app-edit-collection-modal',
    standalone: true,
    imports: [ModalCloseComponent, Button, Dropdown, FormsModule, Input, Modal],
    templateUrl: './edit-collection-modal.component.html',
    styleUrl: './edit-collection-modal.component.scss',
})
export class EditCollectionModalComponent {
    /** Whether the modal is visible */
    public isVisible = input.required<boolean>();

    /** Collection being edited; seeds the form */
    public collection = input<UICollection | null>(null);

    /** How many positions the Position dropdown offers */
    public positionCount = input<number>(0);

    /** Whether the host's save request is in flight */
    public isSaving = input<boolean>(false);

    /** Message shown when the save failed, so the user can retry without retyping */
    public errorMessage = input<string | null>(null);

    /** Emits only the fields that changed */
    public save = output<UpdateCollectionRequest>();

    /** Emits when the modal is dismissed */
    public modalClose = output<void>();

    /** Relative path to the SVG sprite asset */
    public spritePath: string = 'assets/icons/icons-sprite.svg';

    /** Sprite-based icon ids */
    public icons: typeof SVG_ICONS = SVG_ICONS;

    /** Fill of the Cancel button */
    public cancelColor: string = MODAL_CANCEL_COLOR;

    /** Maximum length of a collection name */
    public nameMaxLength: number = COLLECTION_NAME_MAX_LENGTH;

    /** Hides the pantry checkmark so the picked position reads like a plain select */
    public dropdownConfig: Partial<DropdownConfig> = { showCheckmark: false };

    /** Collection Name field */
    public collectionName = signal<string>('');

    /** Position field */
    public position = signal<number>(1);

    /** Positions 1..N, stretched to cover the collection's own position if it sits past N */
    public positionOptions = computed<DropdownOption[]>(() => {
        const count: number = Math.max(this.positionCount(), this.collection()?.position ?? 0, 1);
        return Array.from({ length: count }, (_, index) => ({
            label: String(index + 1),
            value: index + 1,
        }));
    });

    /** Fields that differ from the collection, trimmed */
    private changes = computed<UpdateCollectionRequest>(() => {
        const collection: UICollection | null = this.collection();
        if (!collection) return {};

        const body: UpdateCollectionRequest = {};
        const name: string = this.collectionName().trim();
        if (name !== collection.name.trim()) body.collectionName = name;
        if (this.position() !== collection.position) body.position = this.position();
        return body;
    });

    /** Whether Save is available: a named collection, something changed, nothing in flight */
    public canSave = computed<boolean>(
        () =>
            !this.isSaving() &&
            this.collectionName().trim().length > 0 &&
            Object.keys(this.changes()).length > 0,
    );

    constructor() {
        // Reopening for another collection must not carry the previous one's edits over.
        effect(() => {
            const collection: UICollection | null = this.collection();
            if (!this.isVisible() || !collection) return;

            untracked(() => {
                this.collectionName.set(collection.name);
                this.position.set(collection.position || 1);
            });
        });
    }

    /**
     * Records the picked position.
     *
     * @param value - Value of the picked option, or null when cleared.
     */
    public onPositionChange(value: string | number | null): void {
        if (value === null) return;
        this.position.set(Number(value));
    }

    /** Emits the changed fields. */
    public onSave(): void {
        if (!this.canSave()) return;
        this.save.emit(this.changes());
    }

    /** Dismisses the modal unless a save is running. */
    public onClose(): void {
        if (this.isSaving()) return;
        this.modalClose.emit();
    }
}
