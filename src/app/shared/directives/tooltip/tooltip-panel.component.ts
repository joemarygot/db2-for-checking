/** Angular Imports */
import { Component, input } from '@angular/core';

/**
 * Floating text panel that the tooltip directive attaches to a CDK overlay.
 */
@Component({
    selector: 'app-tooltip-panel',
    standalone: true,
    templateUrl: './tooltip-panel.component.html',
    styleUrl: './tooltip-panel.component.scss',
})
export class TooltipPanelComponent {
    /** Text shown inside the panel. */
    public text = input<string>('');
}
