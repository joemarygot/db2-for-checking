/** Angular Imports */
import { Component, input, output } from '@angular/core';

/** Local Imports */
import { UINavSection } from '../../features/dashboard/dashboard.interfaces';
import { IconComponent } from '../../shared/icon/icon.component';

/** Side navigation with the admin block, grouped links and the user block. */
@Component({
    selector: 'app-sidebar',
    standalone: true,
    imports: [IconComponent],
    templateUrl: './sidebar.component.html',
    styleUrl: './sidebar.component.scss',
})
export class SidebarComponent {
    /** Groups of links. */
    public sections = input.required<UINavSection[]>();

    /** Id of the open page. */
    public activeId = input.required<string>();

    /** Whether the sidebar is hidden. */
    public isCollapsed = input<boolean>(false);

    /** Name of the signed-in user. */
    public userName = input.required<string>();

    /** Email of the signed-in user. */
    public email = input.required<string>();

    /** Initials of the signed-in user. */
    public initials = input.required<string>();

    /** Emitted with the page id when a link is clicked. */
    public selectItem = output<string>();
}
