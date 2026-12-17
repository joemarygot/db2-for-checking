/** Angular Imports */
import { Component, computed, signal } from '@angular/core';

/** Local Imports */
import { DashboardComponent } from './features/dashboard/dashboard.component';
import { NAV_SECTIONS } from './features/dashboard/dashboard.constants';
import { UINavSection } from './features/dashboard/dashboard.interfaces';
import { AppSwitcherComponent } from './shared/app-switcher/app-switcher.component';
import { AppSwitcherUser } from './shared/app-switcher/app-switcher.interfaces';
import { IconComponent } from './shared/icon/icon.component';

/** Root shell: side navigation, top bar and the open page. */
@Component({
    selector: 'app-root',
    standalone: true,
    imports: [AppSwitcherComponent, DashboardComponent, IconComponent],
    templateUrl: './app.html',
    styleUrl: './app.scss',
})
export class App {
    /** Groups of the side navigation. */
    public sections: UINavSection[] = NAV_SECTIONS;

    /** Signed-in user. Made-up account. */
    public user: AppSwitcherUser = { name: 'PH Admin', role: 'PH Admin', initials: 'PA' };

    /** Id of the open page. */
    public activeId = signal<string>('dashboard');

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
}
