/** Angular Imports */
import { Component, input, output } from '@angular/core';

/** Shared Imports */
import { SVG_ICONS } from '@shared/constants';

/** Local Imports */
import { InstallationHostGroup, UIInstallation } from '../../interfaces/installations.interface';
import { InstallationsProgressBarComponent } from '../installations-progress-bar/installations-progress-bar.component';

/**
 * Side panel of the calendar view. Shows the licenses and hosts of the selected day, one card
 * per host and status, with a row per license showing its checklist progress.
 */
@Component({
    selector: 'app-installations-day-panel',
    standalone: true,
    imports: [InstallationsProgressBarComponent],
    templateUrl: './installations-day-panel.component.html',
    styleUrl: './installations-day-panel.component.scss',
})
export class InstallationsDayPanelComponent {
    /** Title of the panel, the selected date in full. */
    public title = input.required<string>();

    /** Number of licenses installed that day. */
    public licenseCount = input<number>(0);

    /** Number of hosts with installations that day. */
    public hostCount = input<number>(0);

    /** Host cards of the day. */
    public groups = input<InstallationHostGroup[]>([]);

    /** Whether the Dealer Alias line is shown on each card. */
    public showAlias = input<boolean>(true);

    /** Whether an earlier day with installations exists. */
    public hasPrevious = input<boolean>(false);

    /** Whether a later day with installations exists. */
    public hasNext = input<boolean>(false);

    /** Emits when the previous-day button is clicked. */
    public previous = output<void>();

    /** Emits when the next-day button is clicked. */
    public next = output<void>();

    /** Emits when the close button is clicked. */
    public closed = output<void>();

    /** Emits the license row the user clicks. */
    public licenseClicked = output<UIInstallation>();

    /** Emits the card whose host name the user clicks. */
    public hostClicked = output<InstallationHostGroup>();

    /** Sprite sheet holding the app's SVG icons. */
    protected readonly spritePath = 'assets/icons/icons-sprite.svg';

    /** Icon id lookup for the sprite. */
    protected readonly icons = SVG_ICONS;
}
