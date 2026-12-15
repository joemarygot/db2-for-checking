/** Angular Imports */
import { Component, input } from '@angular/core';

/** Row of numbered steps that shows which one a flow is on. */
@Component({
    selector: 'app-wizard-stepper',
    standalone: true,
    templateUrl: './wizard-stepper.component.html',
    styleUrl: './wizard-stepper.component.scss',
})
export class WizardStepperComponent {
    /** Step names, in order. */
    public steps = input<readonly string[]>([]);
    /** Zero-based index of the step the user is on. */
    public current = input<number>(0);
}
