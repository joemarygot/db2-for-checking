/** Angular Imports */
import { Component, input } from '@angular/core';

/** Button row at the bottom of a modal; put the buttons inside it. */
@Component({
    selector: 'app-modal-actions',
    standalone: true,
    templateUrl: './modal-actions.component.html',
    styleUrl: './modal-actions.component.scss',
})
export class ModalActionsComponent {
    /** Where the buttons sit in the row. */
    public align = input<'end' | 'center' | 'between'>('end');
}
