/** Angular Imports */
import { Component, computed, signal } from '@angular/core';

/** Local Imports */
import { BusinessesComponent } from './features/businesses/businesses.component';
import { NAV_ITEMS } from './features/businesses/businesses.constants';
import { UINavItem } from './features/businesses/businesses.interfaces';
import { SidebarComponent } from './layout/sidebar/sidebar.component';
import { TopbarComponent } from './layout/topbar/topbar.component';
import { AppSwitcherUser } from './shared/app-switcher/app-switcher.interfaces';

/** Root shell: side navigation, top bar and the open page. */
@Component({
    selector: 'app-root',
    standalone: true,
    imports: [BusinessesComponent, SidebarComponent, TopbarComponent],
    templateUrl: './app.html',
    styleUrl: './app.scss',
})
export class App {
    /** Links of the side navigation. */
    public navItems: UINavItem[] = NAV_ITEMS;

    /** Signed-in user. Made-up person. */
    public user: AppSwitcherUser = { name: 'Alex Morgan', role: 'Super Admin', initials: 'AM' };

    /** Id of the open page. */
    public activeId = signal<string>('business');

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
