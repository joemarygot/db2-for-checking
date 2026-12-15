/** Angular Imports */
import { ChangeDetectionStrategy, Component } from '@angular/core';
import { RouterOutlet } from '@angular/router';

@Component({
    selector: 'app-public',
    imports: [RouterOutlet],
    templateUrl: './public.component.html',
    styleUrl: './public.component.scss',
    changeDetection: ChangeDetectionStrategy.Eager,
    standalone: true,
})
export class PublicComponent {
    constructor() {
        console.log('PublicComponent');
    }
}
