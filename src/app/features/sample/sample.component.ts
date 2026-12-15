import { ChangeDetectionStrategy, Component } from '@angular/core';
import { TerritoryMapComponent } from '@shared';
import { MAP_CUSTOM_CONTROLS } from '@shared/components/territory-map/constants';
import { CustomComponent } from './components/custom/custom.component';

@Component({
    selector: 'app-sample',
    imports: [TerritoryMapComponent],
    providers: [
        {
            provide: MAP_CUSTOM_CONTROLS,
            useValue: CustomComponent,
        },
    ],
    templateUrl: './sample.component.html',
    changeDetection: ChangeDetectionStrategy.Eager,
    styleUrl: './sample.component.scss',
})
export class SampleComponent {}
