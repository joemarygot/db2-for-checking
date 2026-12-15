/** Angular Imports */
import { Component, input, model } from '@angular/core';

/** Third Party Imports */
import { Checkbox } from '@ntv360/component-pantry';

/** A checkbox on a tinted card; the whole card toggles it. */
@Component({
    selector: 'app-checkbox-card',
    standalone: true,
    imports: [Checkbox],
    templateUrl: './checkbox-card.component.html',
    styleUrl: './checkbox-card.component.scss',
})
export class CheckboxCardComponent {
    /** Text beside the checkbox. */
    public label = input.required<string>();

    /** Whether the box is ticked. */
    public checked = model<boolean>(false);

    /** Toggles the box. */
    public toggle(): void {
        this.checked.update((value) => !value);
    }
}
