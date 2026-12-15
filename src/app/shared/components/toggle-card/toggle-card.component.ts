/** Angular Imports */
import { Component, input, model } from '@angular/core';

/** Third Party Imports */
import { ToggleButton } from '@ntv360/component-pantry';

/** Card with projected content on the left and an on/off toggle on the right. */
@Component({
    selector: 'app-toggle-card',
    standalone: true,
    imports: [ToggleButton],
    templateUrl: './toggle-card.component.html',
    styleUrl: './toggle-card.component.scss',
})
export class ToggleCardComponent {
    /** Whether the toggle is on; bind it two-way with `[(checked)]`. */
    public readonly checked = model<boolean>(false);

    /** Whether the toggle is locked and cannot be changed. */
    public readonly disabled = input<boolean>(false);

    /**
     * @protected
     * @description Stores the toggle's new state so `checkedChange` reaches the parent.
     * @param value - The state the toggle moved to
     */
    protected onToggle(value: boolean): void {
        this.checked.set(value);
    }
}
