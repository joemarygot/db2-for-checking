/** Angular Imports */
import { Component, input, output, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';

/** Third Party Imports */
import { Button, Input, Modal } from '@ntv360/component-pantry';
import { MODAL_BUTTONS } from '@shared/constants/modal-buttons.constants';
import { ModalCloseComponent } from '@shared/components/modal-close/modal-close.component';

/** Pop-up asking the marketing team to run an advertiser through the Prospect Analyzer. */
@Component({
    selector: 'app-prospect-request-modal',
    standalone: true,
    imports: [ModalCloseComponent, Button, FormsModule, Input, Modal],
    templateUrl: './prospect-request-modal.component.html',
    styleUrl: '../_advertiser-dialog.scss',
})
export class ProspectRequestModalComponent {
    /** Button looks shared by the modal footers. */
    public modalButtons = MODAL_BUTTONS;

    /** Advertiser name. */
    public advertiserName = input.required<string>();

    /** Whether the request is being sent. */
    public isSending = input<boolean>(false);

    /** Emitted with the note for marketing. */
    public sent = output<string>();

    /** Emitted when the pop-up should close. */
    public closed = output<void>();

    /** Note for marketing. */
    protected note = signal<string>('');
}
