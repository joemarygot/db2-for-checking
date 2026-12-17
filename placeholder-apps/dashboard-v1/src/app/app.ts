/** Angular Imports */
import { Component, computed, signal } from '@angular/core';

/** Local Imports */
import { APP_VERSION, NAV_ITEMS } from './features/dashboard/dashboard.constants';
import { DashboardComponent } from './features/dashboard/dashboard.component';
import { UINavItem } from './features/dashboard/dashboard.interfaces';
import { SidebarComponent } from './layout/sidebar/sidebar.component';
import { TopbarComponent } from './layout/topbar/topbar.component';

/** Root shell: side navigation, top bar and the open page. */
@Component({
    selector: 'app-root',
    standalone: true,
    imports: [DashboardComponent, SidebarComponent, TopbarComponent],
    templateUrl: './app.html',
    styleUrl: './app.scss',
})
export class App {
    /** Links of the side navigation. */
    public navItems: UINavItem[] = NAV_ITEMS;

    /** Version strings shown in the corner badge. */
    public version = APP_VERSION;

    /** Id of the open page. */
    public activeId = signal<string>('dashboard');

    /** Whether the side navigation shows only icons. */
    public isSidebarCollapsed = signal<boolean>(false);

    /** Label of the open page. */
    public activeLabel = computed<string>(
        () => this.navItems.find((item) => item.id === this.activeId())?.label ?? '',
    );

    /**
     * Opens a page from the side navigation.
     *
     * @param id - Page id.
     */
    public onSelect(id: string): void {
        this.activeId.set(id);
    }

    /** Collapses or expands the side navigation. */
    public toggleSidebar(): void {
        this.isSidebarCollapsed.update((value) => !value);
    }
}
