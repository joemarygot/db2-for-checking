/** Angular Imports */
import { Component, computed, signal } from '@angular/core';

/** Local Imports */
import { DashboardComponent } from './features/dashboard/dashboard.component';
import { NAV_SECTIONS } from './features/dashboard/dashboard.constants';
import { UINavSection } from './features/dashboard/dashboard.interfaces';
import { SidebarComponent } from './layout/sidebar/sidebar.component';
import { TopbarComponent } from './layout/topbar/topbar.component';
import { AppSwitcherUser } from './shared/app-switcher/app-switcher.interfaces';
import { IconComponent } from './shared/icon/icon.component';

/** Root shell: side navigation, top bar, the open page and the chat button. */
@Component({
    selector: 'app-root',
    standalone: true,
    imports: [DashboardComponent, IconComponent, SidebarComponent, TopbarComponent],
    templateUrl: './app.html',
    styleUrl: './app.scss',
})
export class App {
    /** Groups of the side navigation. */
    public sections: UINavSection[] = NAV_SECTIONS;

    /** Signed-in user. Made-up account. */
    public user: AppSwitcherUser = { name: 'Admin User', role: 'Admin', initials: 'AU' };

    /** Email of the signed-in user. Made-up address. */
    public email = 'admin@example.com';

    /** Id of the open page. */
    public activeId = signal<string>('dashboard');

    /** Whether the side navigation is hidden. */
    public isSidebarCollapsed = signal<boolean>(false);

    /** Label of the open page. */
    public activeLabel = computed<string>(
        () =>
            this.sections.flatMap((s) => s.items).find((item) => item.id === this.activeId())
                ?.label ?? '',
    );

    /**
     * Opens a page from the side navigation.
     *
     * @param id - Page id.
     */
    public onSelect(id: string): void {
        this.activeId.set(id);
    }

    /** Hides or shows the side navigation. */
    public toggleSidebar(): void {
        this.isSidebarCollapsed.update((value) => !value);
    }
}
