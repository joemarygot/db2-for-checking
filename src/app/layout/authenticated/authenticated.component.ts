/** Angular Imports */
import { ChangeDetectionStrategy, Component } from '@angular/core';
import { RouterOutlet } from '@angular/router';

@Component({
    selector: 'app-authenticated',
    imports: [RouterOutlet],
    templateUrl: './authenticated.component.html',
    styleUrl: './authenticated.component.scss',
    changeDetection: ChangeDetectionStrategy.Eager,
    standalone: true,
})
export class AuthenticatedComponent {
    constructor() {
        console.log('AuthenticatedComponent');
    }
}
