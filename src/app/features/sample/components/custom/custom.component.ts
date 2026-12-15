import { ChangeDetectionStrategy, Component, signal } from '@angular/core';
import { BaseCustomControlComponent } from '@shared/components/territory-map/components/base-custom-control/base-custom-control.component';

@Component({
    selector: 'app-custom',
    imports: [BaseCustomControlComponent],
    templateUrl: './custom.component.html',
    changeDetection: ChangeDetectionStrategy.Eager,
    styleUrl: './custom.component.scss',
})
export class CustomComponent {
    protected showCustomControls = signal<boolean>(false);
}
