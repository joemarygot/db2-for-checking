/** Angular Imports */
import { Component, OnInit, input, output, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';

/** Third Party Imports */
import { Button, Input, Modal } from '@ntv360/component-pantry';

/** Core Imports */
import {
    ApiGlobalSettings,
    SaveGlobalSettingsDto,
} from '@core/services/admin-tools/admin-tools.interfaces';
import { ModalCloseComponent } from '@shared/components/modal-close/modal-close.component';
import { MODAL_BUTTONS } from '@shared/constants/modal-buttons.constants';

/** Global Settings form shared by the Tools and Programmatic pages. */
@Component({
    selector: 'app-global-settings-modal',
    standalone: true,
    imports: [ModalCloseComponent, Button, FormsModule, Input, Modal],
    templateUrl: './global-settings-modal.component.html',
    styleUrl: './global-settings-modal.component.scss',
})
export class GlobalSettingsModalComponent implements OnInit {
    /** Button looks shared by the modal footers. */
    public modalButtons = MODAL_BUTTONS;

    /** Saved settings. */
    public readonly settings = input<ApiGlobalSettings | null>(null);

    /** Whether the save request is running. */
    public readonly isSaving = input<boolean>(false);

    /** Emitted with the new settings; the key is omitted to keep the stored one. */
    public readonly save = output<SaveGlobalSettingsDto>();

    /** Emitted when the modal is dismissed. */
    public readonly closed = output<void>();

    /** Network id being typed. */
    protected readonly networkId = signal<string>('');

    /** New API key being typed. */
    protected readonly apiKey = signal<string>('');

    /** Fills the form from the saved settings. */
    public ngOnInit(): void {
        this.networkId.set(this.settings()?.vistarNetworkId ?? '');
    }

    /**
     * Records the network id.
     *
     * @param event - Input event.
     */
    protected onNetworkInput(event: Event): void {
        this.networkId.set((event.target as HTMLInputElement).value);
    }

    /**
     * Records the API key.
     *
     * @param event - Input event.
     */
    protected onKeyInput(event: Event): void {
        this.apiKey.set((event.target as HTMLInputElement).value);
    }

    /** Emits the form value. */
    protected onSave(): void {
        const apiKey = this.apiKey().trim();
        this.save.emit({
            vistarNetworkId: this.networkId().trim(),
            ...(apiKey && { apiKey }),
        });
    }
}
