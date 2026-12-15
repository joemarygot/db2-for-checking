/** Angular Imports */
import { Directive, effect, inject, TemplateRef, ViewContainerRef } from '@angular/core';

/** Core Imports */
import { AuthService } from '@core/services/auth/auth.service';

/** Renders its template only when the session is not dealer-scoped. */
@Directive({
    selector: '[appHideForDealer]',
    standalone: true,
})
export class HideForDealerDirective {
    /** Auth service providing the reactive dealer-scope flag */
    private authService = inject(AuthService);

    /** Template wrapped by the structural directive */
    private templateRef = inject(TemplateRef<unknown>);

    /** Container the template is rendered into */
    private viewContainer = inject(ViewContainerRef);

    constructor() {
        effect(() => {
            this.viewContainer.clear();
            if (!this.authService.isDealerScoped())
                this.viewContainer.createEmbeddedView(this.templateRef);
        });
    }
}
