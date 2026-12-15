/** Angular Imports */
import { Component, input, output } from '@angular/core';

/** Shared Imports */
import { SVG_ICONS } from '@shared/constants';

/** Local Imports */
import {
    INSTALLATION_CALENDAR_LEGEND,
    INSTALLATION_WEEKDAYS,
} from '../../constants/installations.constants';
import { InstallationCalendarCell } from '../../interfaces/installations.interface';

/**
 * Month grid of installations. Each day lists its first hosts as coloured tags with their license
 * count; clicking a day selects it.
 */
@Component({
    selector: 'app-installations-calendar',
    standalone: true,
    templateUrl: './installations-calendar.component.html',
    styleUrl: './installations-calendar.component.scss',
})
export class InstallationsCalendarComponent {
    /** Name and year of the month on show, e.g. `November 2026`. */
    public monthLabel = input.required<string>();

    /** Day cells of the month, padded to whole weeks. */
    public cells = input.required<InstallationCalendarCell[]>();

    /** Number of expired installations, or 0 to hide the shortcut. */
    public expiredCount = input<number>(0);

    /** Emits when the previous-month button is clicked. */
    public previousMonth = output<void>();

    /** Emits when the next-month button is clicked. */
    public nextMonth = output<void>();

    /** Emits when the Today button is clicked. */
    public goToday = output<void>();

    /** Emits when the Expired Installations shortcut is clicked. */
    public openExpired = output<void>();

    /** Emits the day the user clicks. */
    public dayPicked = output<InstallationCalendarCell>();

    /** Sprite sheet holding the app's SVG icons. */
    protected readonly spritePath = 'assets/icons/icons-sprite.svg';

    /** Icon id lookup for the sprite. */
    protected readonly icons = SVG_ICONS;

    /** Weekday headers, Sunday first. */
    protected readonly weekdays = INSTALLATION_WEEKDAYS;

    /** Legend entries. */
    protected readonly legend = INSTALLATION_CALENDAR_LEGEND;
}
