/** Angular Imports */
import { Component, input } from '@angular/core';

/** Third Party Imports */
import { Button, Popover, PopoverConfig } from '@ntv360/component-pantry';

/** Core Imports */
import { BusinessHoursScheduleRow } from '@core/services/licenses/licenses.interfaces';

/** Shared Imports */
import { SVG_ICONS } from '@shared/constants';

/** Today's-hours trigger that opens the full weekly business-hours popover. */
@Component({
    selector: 'app-business-hours-popover',
    standalone: true,
    imports: [Button, Popover],
    templateUrl: './business-hours-popover.component.html',
    styleUrl: './business-hours-popover.component.scss',
})
export class BusinessHoursPopoverComponent {
    /** Sprite symbol ids keyed by icon name. */
    protected readonly icons: typeof SVG_ICONS = SVG_ICONS;

    /** Path to the shared SVG sprite. */
    protected readonly spritePath: string = 'assets/icons/icons-sprite.svg';

    /** No arrow, aligned to the trigger's left edge. */
    protected readonly popoverConfig: PopoverConfig = {
        placement: 'bottom-start',
        arrow: false,
        offset: 8,
    };

    /** Trigger text, e.g. `Thursday - Open 24 hours`. */
    public readonly summary = input.required<string>();

    /** Weekly rows to list, Sunday first, with today flagged. */
    public readonly schedule = input.required<BusinessHoursScheduleRow[]>();
}
