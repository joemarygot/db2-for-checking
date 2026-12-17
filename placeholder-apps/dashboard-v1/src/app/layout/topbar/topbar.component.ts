/** Angular Imports */
import { Component, input } from '@angular/core';

/** Local Imports */
import { AppSwitcherComponent } from '../../shared/app-switcher/app-switcher.component';
import { AppSwitcherUser } from '../../shared/app-switcher/app-switcher.interfaces';
import { IconComponent } from '../../shared/icon/icon.component';

/** White top bar with the breadcrumb, the app switcher and the signed-in user. */
@Component({
    selector: 'app-topbar',
    standalone: true,
    imports: [AppSwitcherComponent, IconComponent],
    templateUrl: './topbar.component.html',
    styleUrl: './topbar.component.scss',
})
export class TopbarComponent {
    /** Label of the open page, shown in the breadcrumb. */
    public pageLabel = input.required<string>();

    /** Signed-in user. Made-up person. */
    public user: AppSwitcherUser = { name: 'Alex Morgan', role: 'Admin', initials: 'AM' };
}
