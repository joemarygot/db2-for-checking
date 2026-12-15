/** Angular Imports */
import { Component, input } from '@angular/core';

/**
 * Label, control, hint and error for any form control in a modal.
 *
 * @remarks
 * Use it around controls that have no label of their own, such as a dropdown or an
 * autocomplete. `ntv-input` and `ntv-textarea` already draw this label through their `label`
 * input, so they do not need it.
 */
@Component({
    selector: 'app-form-field',
    standalone: true,
    templateUrl: './form-field.component.html',
    styleUrl: './form-field.component.scss',
})
export class FormFieldComponent {
    /** Label text. */
    public label = input.required<string>();

    /** Whether the label gets a required asterisk. */
    public required = input<boolean>(false);

    /** Helper text under the control. */
    public hint = input<string>('');

    /** Error text under the control; replaces the hint when set. */
    public error = input<string>('');
}
