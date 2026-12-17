/** Angular Imports */
import { Component } from '@angular/core';

/** Local Imports */
import { ProspectsComponent } from './features/prospects/prospects.component';
import { HeaderComponent } from './layout/header/header.component';

/** Root shell: the header and the prospects page. */
@Component({
    selector: 'app-root',
    standalone: true,
    imports: [HeaderComponent, ProspectsComponent],
    templateUrl: './app.html',
    styleUrl: './app.scss',
})
export class App {}
