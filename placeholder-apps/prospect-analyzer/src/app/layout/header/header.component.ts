/** Angular Imports */
import { Component } from '@angular/core';

/** Local Imports */
import { AppSwitcherComponent } from '../../shared/app-switcher/app-switcher.component';
import { AppSwitcherUser } from '../../shared/app-switcher/app-switcher.interfaces';
import { IconComponent } from '../../shared/icon/icon.component';

/** Top bar with the logo, usage credits, notifications and the signed-in user. */
@Component({
    selector: 'app-header',
    standalone: true,
    imports: [AppSwitcherComponent, IconComponent],
    templateUrl: './header.component.html',
    styleUrl: './header.component.scss',
})
export class HeaderComponent {
    /** Analyze credits left. Dummy value. */
    public credits = 300;

    /** Businesses found this cycle. Dummy value. */
    public businessesFound = 0;

    /** Businesses the plan allows per cycle. Dummy value. */
    public businessesLimit = 500;

    /** Signed-in user. Made-up person. */
    public user: AppSwitcherUser = { name: 'Alex Morgan', role: 'Super Admin', initials: 'AM' };
}
