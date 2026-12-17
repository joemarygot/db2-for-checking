/** Angular Imports */
import { Component, signal } from '@angular/core';

/** Local Imports */
import { WebsitesComponent } from './features/websites/websites.component';
import { AppSwitcherComponent } from './shared/app-switcher/app-switcher.component';
import { AppSwitcherUser } from './shared/app-switcher/app-switcher.interfaces';
import { IconComponent } from './shared/icon/icon.component';

/** Root shell: header bar and the open page. */
@Component({
    selector: 'app-root',
    standalone: true,
    imports: [AppSwitcherComponent, IconComponent, WebsitesComponent],
    templateUrl: './app.html',
    styleUrl: './app.scss',
})
export class App {
    /** Signed-in user. Made-up person. */
    public user: AppSwitcherUser = { name: 'Alex Morgan', role: 'Super Admin', initials: 'AM' };

    /** Links of the header. */
    public tabs = [
        { id: 'websites', label: 'All websites' },
        { id: 'team', label: 'Team' },
    ];

    /** Id of the open header link. */
    public activeTab = signal<string>('websites');

    /**
     * Opens a header link.
     *
     * @param id - Link id.
     */
    public onTab(id: string): void {
        this.activeTab.set(id);
    }
}
