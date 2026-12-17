/** Angular Imports */
import { Component, input, output } from '@angular/core';

/** Local Imports */
import { UINavItem } from '../../features/businesses/businesses.interfaces';
import { AppSwitcherUser } from '../../shared/app-switcher/app-switcher.interfaces';
import { IconComponent } from '../../shared/icon/icon.component';

/** Dark side navigation with the logo, menu links, help link and the signed-in user. */
@Component({
    selector: 'app-sidebar',
    standalone: true,
    imports: [IconComponent],
    templateUrl: './sidebar.component.html',
    styleUrl: './sidebar.component.scss',
})
export class SidebarComponent {
    /** Links to show. */
    public items = input.required<UINavItem[]>();

    /** Id of the open page. */
    public activeId = input.required<string>();

    /** Whether only icons are shown. */
    public isCollapsed = input<boolean>(false);

    /** Signed-in user shown at the bottom. */
    public user = input.required<AppSwitcherUser>();

    /** Emitted with the id of the clicked link. */
    public selectItem = output<string>();
}
