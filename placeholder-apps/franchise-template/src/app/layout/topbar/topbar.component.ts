/** Angular Imports */
import { Component, input, output } from '@angular/core';

/** Local Imports */
import { AppSwitcherComponent } from '../../shared/app-switcher/app-switcher.component';
import { AppSwitcherUser } from '../../shared/app-switcher/app-switcher.interfaces';
import { IconComponent } from '../../shared/icon/icon.component';

/** Top bar with the sidebar toggle, the console label, the app switcher and quick icons. */
@Component({
    selector: 'app-topbar',
    standalone: true,
    imports: [AppSwitcherComponent, IconComponent],
    templateUrl: './topbar.component.html',
    styleUrl: './topbar.component.scss',
})
export class TopbarComponent {
    /** Signed-in user, for the switcher. */
    public user = input.required<AppSwitcherUser>();

    /** Emitted when the sidebar toggle is clicked. */
    public toggleSidebar = output<void>();
}
