/** Angular Imports */
import {
    ChangeDetectionStrategy,
    Component,
    computed,
    effect,
    input,
    output,
    signal,
} from '@angular/core';
import { FormsModule } from '@angular/forms';

/** Component imports */
import { Button, ButtonColor, Input, Modal } from '@ntv360/component-pantry';

/** Local imports */
import { SVG_ICONS } from '@shared/constants';
import { ModalCloseComponent } from '@shared/components/modal-close/modal-close.component';

/** Values collected by the form and emitted on Save. */
export interface PlaylistEditInfoValue {
    /** Trimmed playlist name. */
    playlistName: string;
    /** Trimmed playlist description. */
    description: string;
}

/** Field keys backing the form's value map. */
type PlaylistEditInfoFieldKey = 'name' | 'desc';

/** Identifiers for the modal's footer action buttons. */
type PlaylistEditInfoActionId = 'cancel' | 'save';

/** Static config for one `ntv-input` field, used to loop the template. */
interface PlaylistEditInfoFieldConfig {
    /** Key into the `values` map this field reads/writes. */
    key: PlaylistEditInfoFieldKey;
    /** `ntv-input` label. */
    label: string;
    /** `ntv-input` placeholder. */
    placeholder: string;
    /** `ntv-input` maxLength. */
    maxLength: number;
    /** `data-testid` for the wrapping `.playlist-edit-info__field` div. */
    fieldTestId: string;
    /** `data-testid` for the `ntv-input` itself. */
    inputTestId: string;
}

/** Static config for one footer `ntv-button`, used to loop the template. */
interface PlaylistEditInfoActionConfig {
    /** Identifies which handler/disabled-check applies to this button. */
    id: PlaylistEditInfoActionId;
    /** Static button label; {@link PlaylistEditInfoModalComponent#actionLabel} may override it. */
    label: string;
    /** Extra CSS class applied to the `ntv-button` host, or `''` for none. */
    className: string;
    /** `ntv-button` `color` input; `''` uses the component's default (non-custom) styling. */
    color: '' | ButtonColor;
    /** `ntv-button` `customColor` input; only meaningful when `color` is `'custom'`. */
    customColor: string;
    /** `ntv-button` `gradient` input; only meaningful when `color` is `'custom'`. */
    gradient: boolean;
    /** `data-testid` for the `ntv-button`. */
    testId: string;
}

/**
 * Playlist Edit Info modal (NTV-438).
 *
 * @description
 * A "dumb" form modal: it only collects the playlist name and description and emits them via
 * {@link save}. The host (`PlaylistsComponent`) owns hydration (which row is being edited),
 * persistence, and any resulting success/error messaging — mirroring how
 * `AssignLicenseModalComponent` and the Delete/Push Updates confirmation modals are wired in
 * `playlists.component.ts`.
 *
 * @example
 * <app-playlist-edit-info-modal
 *     [isVisible]="showEditPlaylistModal()"
 *     [playlistName]="selectedPlaylistToEdit()?.playlistName ?? ''"
 *     [description]="selectedPlaylistToEdit()?.description ?? ''"
 *     [isSaving]="isSavingPlaylistInfo()"
 *     (save)="onSavePlaylistInfo($event)"
 *     (cancel)="onCancelEditPlaylist()"
 *     (modalClose)="onCancelEditPlaylist()" />
 */
@Component({
    selector: 'app-playlist-edit-info-modal',
    standalone: true,
    imports: [ModalCloseComponent, Modal, Button, Input, FormsModule],
    templateUrl: './playlist-edit-info-modal.component.html',
    changeDetection: ChangeDetectionStrategy.Eager,
    styleUrl: './playlist-edit-info-modal.component.scss',
})
export class PlaylistEditInfoModalComponent {
    /** Whether the modal is rendered. */
    public isVisible = input.required<boolean>();

    /** Playlist name the form is seeded with. */
    public playlistName = input<string>('');

    /** Playlist description the form is seeded with. */
    public description = input<string>('');

    /** True while the host's save request is in flight, disabling the actions. */
    public isSaving = input<boolean>(false);

    /** Message shown when the host's save request failed. */
    public saveError = input<string | null>(null);

    /** Emits the trimmed field values when Save is pressed. */
    public save = output<PlaylistEditInfoValue>();

    /** Emits when the modal is dismissed via Cancel. */
    public cancel = output<void>();

    /** Emits when the modal is dismissed via its close control or backdrop. */
    public modalClose = output<void>();

    /** Path to the global SVG sprite. */
    protected spritePath = 'assets/icons/icons-sprite.svg';

    /** Icon key map for `<use href>` references. */
    protected icons = SVG_ICONS;

    /** Config driving the `@for` loop over `ntv-input` fields in the template. */
    protected readonly fields: ReadonlyArray<PlaylistEditInfoFieldConfig> = [
        {
            key: 'name',
            label: 'Playlist Name',
            placeholder: 'Enter a playlist name',
            maxLength: 100,
            fieldTestId: 'playlist-edit-info-name-field',
            inputTestId: 'playlist-edit-info-name-input',
        },
        {
            key: 'desc',
            label: 'Description',
            placeholder: 'Describe this playlist',
            maxLength: 255,
            fieldTestId: 'playlist-edit-info-description-field',
            inputTestId: 'playlist-edit-info-description-input',
        },
    ];

    /** Config driving the `@for` loop over footer `ntv-button`s in the template. */
    protected readonly actions: ReadonlyArray<PlaylistEditInfoActionConfig> = [
        {
            id: 'cancel',
            label: 'Cancel',
            className: '',
            color: 'custom',
            customColor: '#e5e7eb',
            gradient: false,
            testId: 'playlist-edit-info-cancel-btn',
        },
        {
            id: 'save',
            label: 'Save',
            className: 'playlist-edit-info__submit',
            color: '',
            customColor: '',
            gradient: true,
            testId: 'playlist-edit-info-save-btn',
        },
    ];

    /** Current value of each field, keyed by {@link PlaylistEditInfoFieldKey}. */
    protected values = signal<Record<PlaylistEditInfoFieldKey, string>>({
        name: '',
        desc: '',
    });

    /** Whether either field differs from what the modal was seeded with. */
    protected isDirty = computed<boolean>(
        () =>
            this.values().name.trim() !== this.playlistName().trim() ||
            this.values().desc.trim() !== this.description().trim(),
    );

    /** Whether Save is available: a non-empty name, something changed, nothing in flight. */
    protected canSave = computed<boolean>(
        () => !this.isSaving() && this.values().name.trim().length > 0 && this.isDirty(),
    );

    constructor() {
        // Re-seed the fields every time the modal is opened. `playlistName`/`description` only
        // change when the host points the modal at a different row, so this cannot clobber edits
        // made while the modal is already open.
        effect(() => {
            if (this.isVisible()) {
                this.values.set({
                    name: this.playlistName(),
                    desc: this.description(),
                });
            }
        });
    }

    /** Reads the current value of one field, for `[ngModel]` binding in the loop. */
    protected getValue(key: PlaylistEditInfoFieldKey): string {
        return this.values()[key];
    }

    /** Writes the current value of one field, for `(ngModelChange)` binding in the loop. */
    protected setValue(key: PlaylistEditInfoFieldKey, value: string): void {
        this.values.update((current) => ({ ...current, [key]: value }));
    }

    /** Label for one footer button; substitutes the Save button's in-flight text. */
    protected actionLabel(action: PlaylistEditInfoActionConfig): string {
        return action.id === 'save' && this.isSaving() ? 'Saving...' : action.label;
    }

    /** Whether one footer button should be disabled. */
    protected isActionDisabled(actionId: PlaylistEditInfoActionId): boolean {
        return actionId === 'save' ? !this.canSave() : this.isSaving();
    }

    /** Routes a footer button click to the matching handler. */
    protected onAction(actionId: PlaylistEditInfoActionId): void {
        if (actionId === 'save') {
            this.onSave();
        } else {
            this.onCancel();
        }
    }

    /** Emits the trimmed field values, unless nothing is ready to save. */
    protected onSave(): void {
        if (!this.canSave()) return;

        this.save.emit({
            playlistName: this.values().name.trim(),
            description: this.values().desc.trim(),
        });
    }

    /** Dismisses the modal via the Cancel action. */
    protected onCancel(): void {
        if (this.isSaving()) return;
        this.cancel.emit();
    }

    /** Dismisses the modal via its close control. */
    protected onClose(): void {
        if (this.isSaving()) return;
        this.modalClose.emit();
    }
}
