/** Angular Imports */
import { Component, input, output } from '@angular/core';

/** Local Imports */
import { UINavItem } from '../../features/dashboard/dashboard.interfaces';
import { IconComponent } from '../../shared/icon/icon.component';

/** Side navigation with the logo, menu, user manual link and version. */
@Component({
    selector: 'app-sidebar',
    standalone: true,
    imports: [IconComponent],
    templateUrl: './sidebar.component.html',
    styleUrl: './sidebar.component.scss',
})
export class SidebarComponent {
    /** Links of the menu. */
    public items = input.required<UINavItem[]>();

    /** Id of the open page. */
    public activeId = input.required<string>();

    /** Whether only icons are shown. */
    public isCollapsed = input<boolean>(false);

    /** Version shown in the footer. */
    public version = input.required<string>();

    /** Emitted with the page id when a link is clicked. */
    public selectItem = output<string>();
}
