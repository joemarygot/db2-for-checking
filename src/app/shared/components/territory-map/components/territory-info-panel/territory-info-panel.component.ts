import { DecimalPipe } from '@angular/common';
import { ChangeDetectionStrategy, Component, input, signal } from '@angular/core';

@Component({
    selector: 'app-territory-info-panel',
    imports: [DecimalPipe],
    templateUrl: './territory-info-panel.component.html',
    changeDetection: ChangeDetectionStrategy.Eager,
    styleUrl: './territory-info-panel.component.scss',
})
export class TerritoryInfoPanelComponent {
    /** The area of the territory */
    public area = input<number>(0);

    /** The coordinates of the territory */
    public coordinates = input<number[][]>([]);

    /** The state of the territory */
    public state = input<string>('');

    /** Controls the visibility of the area field */
    public showArea = input<boolean>(false);

    /** Controls whether the panel is expanded or collapsed */
    public isExpanded = signal<boolean>(false);

    public toggleExpand(): void {
        this.isExpanded.update((v) => !v);
    }
}
