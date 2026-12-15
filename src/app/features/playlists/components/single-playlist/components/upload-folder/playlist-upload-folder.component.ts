/** Angular imports */
import { Component, computed, input, model, output, signal } from '@angular/core';

/** Third party imports */
import { Dropdown, DropdownConfig, DropdownOption } from '@ntv360/component-pantry';

/**
 * Body of the uploader's "Specific Folder" tab on the single playlist page: a dropdown to pick the
 * folder the files go into, and a "New Folder" button that opens a name field with Save and
 * Cancel.
 *
 * @remarks Meant to be projected into `app-uploader` with the `uploaderSpecificFolder` attribute.
 * Saving a new folder only reports its name through {@link folderCreate} — creating it is up to
 * the parent.
 */
@Component({
    selector: 'app-playlist-upload-folder',
    standalone: true,
    imports: [Dropdown],
    templateUrl: './playlist-upload-folder.component.html',
    styleUrl: './playlist-upload-folder.component.scss',
})
export class PlaylistUploadFolderComponent {
    /** Folders to pick from, labelled with how many contents each holds */
    public options = input<DropdownOption[]>([]);

    /**
     * Turns off the pantry dropdown's checkmark on the picked option, so the option's own count
     * can sit at the far right instead. Passed via `config`, not the plain `showCheckmark` input:
     * the pantry always takes `DEFAULT_DROPDOWN_CONFIG`'s `showCheckmark: true` over that input
     * unless a config explicitly says otherwise.
     */
    protected readonly dropdownConfig: Partial<DropdownConfig> = { showCheckmark: false };

    /**
     * Whether the user may create folders, which shows the New Folder button. Only dealers can, so
     * it is off until the parent says otherwise.
     */
    public canCreate = input<boolean>(false);

    /** Id of the folder the files go into, or null while none is picked */
    public selectedFolderId = model<string | null>(null);

    /** Emits the name of a new folder when Save is clicked */
    public folderCreate = output<string>();

    /** Whether the new folder name field is open */
    protected isCreating = signal<boolean>(false);

    /** Name typed in the new folder field */
    protected newFolderName = signal<string>('');

    /**
     * Whether the typed name matches an existing folder, case- and whitespace-insensitively —
     * checked against {@link options}, the same folder list the dropdown itself shows.
     */
    protected isDuplicateName = computed<boolean>(() => {
        const name = this.newFolderName().trim().toLowerCase();
        return (
            !!name && this.options().some((option) => option.label.trim().toLowerCase() === name)
        );
    });

    /** Whether the typed name is worth saving: non-empty, and not already taken. */
    protected canSave = computed<boolean>(
        () => this.newFolderName().trim().length > 0 && !this.isDuplicateName(),
    );

    /**
     * Records the folder picked in the dropdown.
     *
     * @param value - Value of the picked option, or null when it is cleared.
     */
    protected onFolderChange(value: string | number | null): void {
        this.selectedFolderId.set(value === null ? null : String(value));
    }

    /** Opens the new folder name field. */
    protected onNewFolder(): void {
        if (this.canCreate()) this.isCreating.set(true);
    }

    /**
     * Records the name typed in the new folder field.
     *
     * @param value - Text in the field.
     */
    protected onNameInput(value: string): void {
        this.newFolderName.set(value);
    }

    /** Reports the new folder's name and closes the field, unless it duplicates an existing one. */
    protected onSave(): void {
        const name = this.newFolderName().trim();
        if (!name || !this.canCreate() || this.isDuplicateName()) return;

        this.folderCreate.emit(name);
        this.onCancelNew();
    }

    /** Closes the new folder name field and forgets what was typed. */
    protected onCancelNew(): void {
        this.isCreating.set(false);
        this.newFolderName.set('');
    }
}
