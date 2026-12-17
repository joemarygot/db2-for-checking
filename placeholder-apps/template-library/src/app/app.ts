/** Angular Imports */
import { Component } from '@angular/core';

/** Local Imports */
import { LibraryComponent } from './features/library/library.component';
import { AppSwitcherComponent } from './shared/app-switcher/app-switcher.component';
import { AppSwitcherUser } from './shared/app-switcher/app-switcher.interfaces';
import { IconComponent } from './shared/icon/icon.component';

/** Root shell: top bar and the library page. */
@Component({
    selector: 'app-root',
    standalone: true,
    imports: [AppSwitcherComponent, IconComponent, LibraryComponent],
    templateUrl: './app.html',
    styleUrl: './app.scss',
})
export class App {
    /** Signed-in user. Made-up person. */
    public user: AppSwitcherUser = { name: 'Alex Morgan', role: 'Super Admin', initials: 'AM' };
}
