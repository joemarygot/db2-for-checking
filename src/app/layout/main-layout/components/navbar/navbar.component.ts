import {
    Component,
    DestroyRef,
    ElementRef,
    HostListener,
    OnInit,
    computed,
    inject,
    output,
    signal,
    viewChild,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { NavigationEnd, Router, RouterModule } from '@angular/router';
import { filter } from 'rxjs/operators';

import { AppSwitcherUser } from '@core/services/app-switcher/app-switcher.interfaces';
import { AuthService } from '@core/services/auth/auth.service';
import { ImpersonationStore } from '@core/services/impersonation/impersonation.store';
import { AppSwitcherComponent } from '@shared/components/app-switcher/app-switcher.component';
import { SVG_ICONS } from '@shared/constants';
import { CopyDirective } from '@shared/directives/copy/copy.directive';
import {
    LAYOUT_ROUTES,
    NAVBAR_DEALER_HIDDEN_MENUS,
    NAVBAR_DEALER_HIDDEN_SUB_ITEMS,
    NAVBAR_MENU_ITEMS,
    NavbarMenuItem,
    NavbarSubItem,
} from '../../constants';

type ProfileMenuAction = 'profileSettings' | 'logout';

interface UserTraits {
    data: {
        userId: string;
        organizationId: string;
        roleId: string;
        userName: string;
        emailAddress: string;
        firstName: string;
        lastName: string;
        contactNumber: string;
        lastLoginAt: string;
        roleName: string;
        roleCode: string;
        message: string;
    };
}

interface ProfileMenuItem {
    label: string;
    action: ProfileMenuAction;
}

@Component({
    selector: 'app-navbar',
    standalone: true,
    imports: [AppSwitcherComponent, CopyDirective, RouterModule],
    templateUrl: './navbar.component.html',
    styleUrl: './navbar.component.scss',
})
export class NavbarComponent implements OnInit {
    private readonly profileSettingsRoute = LAYOUT_ROUTES.PROFILE_SETTINGS;
    private readonly dashboardRoute = LAYOUT_ROUTES.DASHBOARD;

    /**
     * Injected ElementRef for internal DOM access.
     */
    private el = inject(ElementRef);

    /**
     * Injected Router for navigation and URL checks.
     */
    private router = inject(Router);

    /**
     * DestroyRef for automatic subscription cleanup.
     */
    private destroyRef = inject(DestroyRef);

    /**
     * Auth service for handling logout from the profile dropdown.
     */
    private authService = inject(AuthService);

    /**
     * Reactive impersonation store. Used to hide the Logout entry while a
     * dealer-impersonation session is active so the admin must exit
     * impersonation cleanly via the banner before they can sign out.
     */
    private impersonationStore = inject(ImpersonationStore);

    /**
     * Logged-in user traits, reactive to auth state updates.
     */
    public currentUser = computed(() => this.authService.userTraits() as UserTraits | null);

    /**
     * Reference to the profile menu wrapper, used to detect outside clicks.
     */
    public profileMenuRef = viewChild<ElementRef<HTMLElement>>('profileMenuRef');

    /**
     * Emitted when a menu item or sub-item is selected.
     */
    public selectionChange = output<{ label: string; parent?: string }>();

    /**
     * Reference to navbar icon constants.
     */
    public icons = SVG_ICONS;

    /**
     * Path to the SVG sprite file for navbar icons.
     */
    public spritePath = 'assets/icons/icons-sprite.svg';

    /** Menu items to display; Dealers and Dealer Admins do not get the System menu */
    public menuItems = computed<NavbarMenuItem[]>(() =>
        this.isUsersOptionRestricted()
            ? NAVBAR_MENU_ITEMS.filter((item) => !NAVBAR_DEALER_HIDDEN_MENUS.includes(item.label))
            : NAVBAR_MENU_ITEMS,
    );

    /**
     * Full set of profile dropdown entries. Filtered by {@link profileMenuItems}
     * based on the active impersonation session.
     */
    private readonly profileMenuItemsAll: ProfileMenuItem[] = [
        { label: 'Profile Settings', action: 'profileSettings' },
        { label: 'Logout', action: 'logout' },
    ];

    /**
     * Items rendered inside the profile chevron dropdown.
     *
     * @remarks
     * Logout is hidden while a dealer-impersonation session is active — the
     * admin must end impersonation via the banner first.
     */
    public profileMenuItems = computed<ProfileMenuItem[]>(() =>
        this.impersonationStore.isActive()
            ? this.profileMenuItemsAll.filter((i) => i.action !== 'logout')
            : this.profileMenuItemsAll,
    );

    /**
     * Whether the profile chevron dropdown is open.
     */
    public showProfileDropdown = false;

    /**
     * Label of the currently open navbar dropdown (null when closed).
     */
    public openDropdownLabel = signal<string | null>(null);

    /**
     * Checks if the "Users" option should be hidden for the current user role.
     */
    public isUsersOptionRestricted = computed(() => {
        const role = this.currentUser()?.data?.roleName;
        return role === 'Dealer' || role === 'Dealer Admin';
    });

    /**
     * Whether a dropdown entry is hidden for the current user role.
     *
     * @param sub - The dropdown entry.
     * @returns True for entries Dealers and Dealer Admins do not see.
     */
    public isSubItemHidden(sub: NavbarSubItem): boolean {
        return this.isUsersOptionRestricted() && NAVBAR_DEALER_HIDDEN_SUB_ITEMS.includes(sub.label);
    }

    /**
     * Two-letter initials derived from the user's first and last name.
     * Falls back to the first available initial or 'U' when names are missing.
     */
    public userInitials = computed(() => {
        const data = this.currentUser()?.data;
        const first = data?.firstName?.trim()?.[0] ?? '';
        const last = data?.lastName?.trim()?.[0] ?? '';
        const initials = `${first}${last}`.toUpperCase();
        return initials || 'U';
    });

    /**
     * Full display name combining first and last name, trimmed.
     */
    public userFullName = computed(() => {
        const data = this.currentUser()?.data;
        const first = data?.firstName?.trim() ?? '';
        const last = data?.lastName?.trim() ?? '';
        return `${first} ${last}`.trim() || 'User';
    });

    /** First name used in the navbar greeting */
    public userFirstName = computed<string>(
        () => this.currentUser()?.data?.firstName?.trim() || 'User',
    );

    /**
     * Email address shown in the profile dropdown header.
     */
    public userEmail = computed(() => this.currentUser()?.data?.emailAddress ?? '');

    /**
     * Role label shown alongside the user's name.
     */
    public userRoleName = computed(() => this.currentUser()?.data?.roleName ?? '');

    /** Account details passed to the app switcher. */
    public switcherUser = computed<AppSwitcherUser>(() => ({
        name: this.userFullName(),
        role: this.userRoleName(),
        initials: this.userInitials(),
    }));

    /** Current search query bound to the navbar searchbar. */
    public searchTerm = signal('');

    /** Unread notification count for the bell badge. */
    public notificationCount = signal(0);

    /** localStorage key for the persisted theme preference. */
    private readonly themeStorageKey = 'nctv_theme';

    /** Whether dark mode is currently active. */
    public isDarkMode = signal(this.resolveInitialDarkMode());

    /**
     * State of the mobile menu.
     */
    public isMenuOpen = false;

    /**
     * Width at which the desktop menu takes over, mirroring the `nav` screen
     * in `tailwind.config.js`. Keep the two in sync.
     */
    private readonly navBreakpoint = 1280;

    /**
     * Current router path without its query string, updated on every completed navigation so
     * route-active checks stay reactive under OnPush.
     */
    public currentUrl = signal(this.router.url.split(/[?#]/)[0]);

    /**
     * Closes the mobile menu on every completed navigation and applies the stored theme.
     */
    public ngOnInit(): void {
        this.applyDarkMode(this.isDarkMode());

        this.router.events
            .pipe(
                filter((event) => event instanceof NavigationEnd),
                takeUntilDestroyed(this.destroyRef),
            )
            .subscribe((event) => {
                this.currentUrl.set((event as NavigationEnd).urlAfterRedirects.split(/[?#]/)[0]);
                this.isMenuOpen = false;
            });
    }

    /**
     * Mirrors the searchbar input value into {@link searchTerm}.
     *
     * @param event - Native input event.
     */
    public onSearchInput(event: Event): void {
        const value = (event.target as HTMLInputElement | null)?.value ?? '';
        this.searchTerm.set(value);
    }

    /**
     * Toggles dark mode, applies the `dark` class on `<html>`, and persists the choice.
     */
    public toggleTheme(): void {
        const next = !this.isDarkMode();
        this.isDarkMode.set(next);
        this.applyDarkMode(next);
        try {
            window.localStorage.setItem(this.themeStorageKey, next ? 'dark' : 'light');
        } catch {
            /* storage unavailable */
        }
    }

    /**
     * Opens the notifications panel. Placeholder until the notifications feature ships.
     */
    public onBellClick(): void {
        // TODO: Wire up to the notifications panel/route when available.
    }

    /**
     * Resolves the initial dark-mode state from `localStorage`, falling back to OS preference.
     */
    private resolveInitialDarkMode(): boolean {
        try {
            const stored = window.localStorage.getItem('nctv_theme');
            if (stored === 'dark') return true;
            if (stored === 'light') return false;
        } catch {
            /* storage unavailable */
        }
        return (
            typeof window !== 'undefined' &&
            !!window.matchMedia?.('(prefers-color-scheme: dark)').matches
        );
    }

    /**
     * Toggles the `dark` class on `<html>` so Tailwind dark-mode utilities apply globally.
     *
     * @param enabled - True to enable dark mode.
     */
    private applyDarkMode(enabled: boolean): void {
        if (typeof document === 'undefined') return;
        document.documentElement.classList.toggle('dark', enabled);
    }

    /**
     * Toggles the mobile menu.
     */
    public toggleMenu(): void {
        this.isMenuOpen = !this.isMenuOpen;
        if (this.isMenuOpen) this.openDropdownLabel.set(null);
    }

    /**
     * Drops the mobile menu state once the viewport reaches the desktop
     * breakpoint, so the sheet does not reappear when shrinking back down.
     */
    @HostListener('window:resize')
    public onWindowResize(): void {
        if (typeof window === 'undefined') return;
        if (window.innerWidth >= this.navBreakpoint && this.isMenuOpen) {
            this.isMenuOpen = false;
            this.openDropdownLabel.set(null);
        }
    }

    /**
     * Closes the profile dropdown when clicking outside its container.
     * @param event The mouse event.
     */
    @HostListener('document:click', ['$event'])
    public onDocumentClick(event: MouseEvent): void {
        const target = event.target as Node;

        if (!this.el.nativeElement.contains(target)) {
            this.showProfileDropdown = false;
            this.openDropdownLabel.set(null);
            return;
        }

        const profileEl = this.profileMenuRef()?.nativeElement;
        if (profileEl && !profileEl.contains(target)) {
            this.showProfileDropdown = false;
        }

        // `.navbar__mobile-item` has to be here too: the mobile sheet's rows carry their own
        // classes, so a desktop-only guard closed the sub-list on the very click that had just
        // opened it — leaving every mobile parent item looking unclickable.
        const targetEl = target as HTMLElement;
        if (!targetEl.closest?.('.navbar__item, .navbar__mobile-item')) {
            this.openDropdownLabel.set(null);
        }
    }

    /**
     * Toggles the profile chevron dropdown.
     * @param event The mouse event for propagation stopping.
     */
    public toggleProfileDropdown(event: Event): void {
        event.stopPropagation();
        this.showProfileDropdown = !this.showProfileDropdown;
    }

    /**
     * Handles selection of a profile dropdown item.
     * Logout calls the AuthService; Profile and Settings are placeholders
     * until their respective routes are implemented.
     * @param action The action identifier of the selected item.
     */
    public onProfileMenuItem(action: ProfileMenuAction): void {
        this.showProfileDropdown = false;

        if (action === 'logout') {
            this.authService.logout().subscribe();
            return;
        }

        if (action === 'profileSettings') {
            this.router.navigate([this.profileSettingsRoute]);
        }
    }

    /**
     * Opens profile settings from quick action icon.
     */
    public openProfileSettings(): void {
        this.router.navigate([this.profileSettingsRoute]);
    }

    /**
     * Navigates back to the dashboard. Bound to the navbar logo.
     */
    public goToDashboard(): void {
        this.isMenuOpen = false;
        this.openDropdownLabel.set(null);
        this.showProfileDropdown = false;
        this.router.navigate([this.dashboardRoute]);
    }

    /**
     * Sets the clicked menu item as active and deactivates others.
     * @param selectedItem The menu item to activate.
     */
    public setActive(selectedItem: NavbarMenuItem): void {
        this.menuItems().forEach((item) => (item.active = false));
        selectedItem.active = true;
        this.selectionChange.emit({ label: selectedItem.label });
        if (selectedItem.externalUrl) {
            window.open(selectedItem.externalUrl, '_blank');
            return;
        }
        if (selectedItem.route) {
            this.router.navigate([selectedItem.route]);
        }
    }

    /**
     * Handles a top-level navbar click. Toggles the dropdown when the item has
     * sub-items; otherwise navigates via setActive.
     * @param item The menu item that was clicked.
     * @param event The click event used to stop propagation.
     */
    public onItemClick(item: NavbarMenuItem, event: Event): void {
        if (item.subItems?.length && !item.route) {
            event.stopPropagation();
            this.toggleDropdown(item);
            return;
        }
        this.openDropdownLabel.set(null);
        this.setActive(item);
    }

    /**
     * Toggles the dropdown panel for a menu item. Used by the chevron click
     * when the parent itself is navigable.
     */
    public toggleDropdown(item: NavbarMenuItem, event?: Event): void {
        event?.stopPropagation();
        const current = this.openDropdownLabel();
        this.openDropdownLabel.set(current === item.label ? null : item.label);
    }

    /**
     * Mobile click handler. Toggles the sub-list when the item has sub-items;
     * otherwise navigates and closes the mobile menu.
     * @param item The menu item that was clicked.
     */
    public onMobileItemClick(item: NavbarMenuItem): void {
        if (item.subItems?.length) {
            const current = this.openDropdownLabel();
            this.openDropdownLabel.set(current === item.label ? null : item.label);
            return;
        }
        this.setActive(item);
        this.isMenuOpen = false;
    }

    /**
     * Navigates to a sub-item and closes the dropdown.
     * @param parent The parent menu item.
     * @param sub The sub-item that was clicked.
     */
    public onSubItemClick(parent: NavbarMenuItem, sub: NavbarSubItem): void {
        this.openDropdownLabel.set(null);
        this.selectionChange.emit({ label: sub.label, parent: parent.label });
        if (sub.externalUrl) {
            window.open(sub.externalUrl, '_blank');
            return;
        }
        if (sub.route) {
            this.router.navigate([sub.route]);
        }
    }

    /**
     * Checks if a menu item is active based on the current URL.
     * Returns true if the URL matches the item's own route.
     */
    public isRouteActive(item: NavbarMenuItem): boolean {
        const url = this.currentUrl();
        const isProfileSettingsPage = url.startsWith(this.profileSettingsRoute);
        if (isProfileSettingsPage) {
            // URL is under `/users/...` but this screen is account settings, not the Users module.
            // Highlight only Dashboard so the Users nav item does not appear active.
            return item.label === 'Dashboard';
        }

        if (item.route && (url === item.route || url.startsWith(item.route + '/'))) {
            return true;
        }
        return false;
    }

    /**
     * True when a sub-item route is active but the parent's own route is not.
     * Used to render a subtle marker on the parent instead of the full active style.
     */
    public isContextActive(item: NavbarMenuItem): boolean {
        if (this.isRouteActive(item)) return false;
        return !!item.subItems?.some((sub) => this.isSubItemActive(sub));
    }

    /**
     * Checks if a sub-item route matches the current URL.
     */
    public isSubItemActive(sub: NavbarSubItem): boolean {
        if (!sub.route) return false;
        const url = this.currentUrl();
        return url === sub.route || url.startsWith(sub.route + '/');
    }

    /**
     * Label of the active sub-item shown under the parent caption.
     *
     * @param item - The parent menu item.
     * @returns The active sub-item label, or null when none is active.
     */
    public activeSubLabel(item: NavbarMenuItem): string | null {
        if (!this.isContextActive(item)) return null;
        return item.subItems?.find((sub) => this.isSubItemActive(sub))?.label ?? null;
    }
}
