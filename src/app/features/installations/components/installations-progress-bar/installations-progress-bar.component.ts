/** Angular Imports */
import { Component, computed, input } from '@angular/core';

@Component({
    selector: 'app-installations-progress-bar',
    standalone: true,
    templateUrl: './installations-progress-bar.component.html',
    styleUrl: './installations-progress-bar.component.scss',
})
export class InstallationsProgressBarComponent {
    /** Completion as a whole percent. */
    public percent = input.required<number>();

    /** Bar thickness: `thin` for rows, `regular` for headline figures. */
    public size = input<'thin' | 'regular'>('thin');

    /** Whether the percent is printed after the bar. */
    public showLabel = input<boolean>(true);

    /** Percent kept between 0 and 100 for the fill width. */
    public width = computed<number>(() => Math.min(100, Math.max(0, this.percent())));
}
