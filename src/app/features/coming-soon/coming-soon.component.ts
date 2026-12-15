/** Angular Imports */
import { Component } from '@angular/core';

/** Shared Imports */
import { EmptyComponent } from '@shared/components';

/** Placeholder for menu pages that exist in the design but are not built yet. */
@Component({
    selector: 'app-coming-soon',
    standalone: true,
    imports: [EmptyComponent],
    templateUrl: './coming-soon.component.html',
    styleUrl: './coming-soon.component.scss',
})
export class ComingSoonComponent {}
