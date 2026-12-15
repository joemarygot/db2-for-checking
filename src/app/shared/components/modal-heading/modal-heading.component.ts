/** Angular Imports */
import { Component, input } from '@angular/core';

/** Title and optional description at the top of a modal. */
@Component({
    selector: 'app-modal-heading',
    standalone: true,
    templateUrl: './modal-heading.component.html',
    styleUrl: './modal-heading.component.scss',
})
export class ModalHeadingComponent {
    /** Title text. */
    public title = input.required<string>();

    /** Description under the title; left out when empty. */
    public description = input<string>('');
}
