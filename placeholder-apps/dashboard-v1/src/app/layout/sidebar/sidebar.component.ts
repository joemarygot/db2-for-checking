/** Angular Imports */
import { Component, input, output } from '@angular/core';

/** Local Imports */
import { UINavItem } from '../../features/dashboard/dashboard.interfaces';
import { IconComponent } from '../../shared/icon/icon.component';

/** Dark side navigation with the n·compass logo and a collapse button. */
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

    /** Emitted with the id of the clicked link. */
    public selectItem = output<string>();

    /** Emitted when the collapse button is clicked. */
    public toggleCollapse = output<void>();
}
