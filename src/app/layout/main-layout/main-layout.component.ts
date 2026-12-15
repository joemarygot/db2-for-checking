import { CommonModule } from '@angular/common';
import {
    ChangeDetectionStrategy,
    Component,
    computed,
    inject,
    OnInit,
    signal,
} from '@angular/core';
import { NavigationEnd, Router, RouterOutlet } from '@angular/router';
import { filter } from 'rxjs';

import { AuthService } from '@core/services/auth/auth.service';
import {
    ChannelLibraryUploadCardAction,
    UploadTransferHandler,
} from '@core/services/channels/channel-library-upload.interfaces';
import { ChannelLibraryUploadService } from '@core/services/channels/channel-library-upload.service';
import { LayoutService } from '@core/services/layout/layout.service';
import { AdvertiserChangesModalComponent } from '@shared/components/advertiser-changes-modal/advertiser-changes-modal.component';
import { AuthLoaderComponent } from '@shared/components/auth-loader/auth-loader.component';
import { ImpersonationBannerComponent } from '@shared/components/impersonation-banner/impersonation-banner.component';
import { ConfirmationModalComponent } from '@shared/components/modals/confirmation-modal/confirmation-modal.component';
import { UploadToastComponent } from '@shared/components/upload-toast/upload-toast.component';
import { UploaderComponent } from '@shared/components/uploader/uploader.component';
// Support chat hidden for now — restore this import, the `imports` entry and an `<app-support-chat />` tag in the template to re-enable
// import { SupportChatComponent } from '@shared/components/support-chat/support-chat.component';
import { NavbarComponent, SubNavbarComponent } from './components';
import { LAYOUT_ROUTES } from './constants';
import { SUB_NAVBAR_CONFIG } from './constants/sub-navbar.constants';
import { MainLayoutStore } from './main-layout.store';

@Component({
    selector: 'app-main-layout',
    standalone: true,
    imports: [
        NavbarComponent,
        SubNavbarComponent,
        RouterOutlet,
        CommonModule,
        AdvertiserChangesModalComponent,
        AuthLoaderComponent,
        ConfirmationModalComponent,
        ImpersonationBannerComponent,
        UploadToastComponent,
        UploaderComponent,
        // SupportChatComponent,
    ],
    templateUrl: './main-layout.component.html',
    changeDetection: ChangeDetectionStrategy.Eager,
    styleUrl: './main-layout.component.scss',
    host: {
        '(window:beforeunload)': 'onBeforeUnload($event)',
        '(window:keydown)': 'onReloadShortcut($event)',
    },
})
export class MainLayoutComponent implements OnInit {
    /**
     * Injected router instance for navigation.
     */
    private router = inject(Router);

    /** Layout service that drives shell-wide view state. */
    private layoutService = inject(LayoutService);

    /**
     * Auth service — exposes the cross-tab logout notice and sign-out-in-flight
     * signals to the template.
     */
    public authService = inject(AuthService);

    /** Channel Library uploader and background uploads, whose corner card stays up across pages */
    public channelLibraryUploads = inject(ChannelLibraryUploadService);

    /** Runs the uploader's transfer in the app-wide service, so it keeps going while minimized */
    public channelLibraryUploadHandler: UploadTransferHandler = (files, listener) =>
        this.channelLibraryUploads.startUploads(files, listener);

    /**
     * Runs the corner card's button: cancel asks first, Retry resends the failed files.
     *
     * @param action - The clicked action.
     */
    public onUploadCardAction(action: ChannelLibraryUploadCardAction): void {
        if (action === 'cancel') this.channelLibraryUploads.requestClose();
        else this.channelLibraryUploads.retryFailed();
    }

    /** Whether the "reloading cancels the upload" warning is shown */
    public showReloadWarning = signal<boolean>(false);

    /** Set once the user confirms the reload, so the browser's own prompt doesn't follow */
    private isReloadConfirmed: boolean = false;

    /**
     * Asks the browser to confirm a reload or tab close while uploads are running.
     *
     * @param event - The unload event.
     */
    public onBeforeUnload(event: BeforeUnloadEvent): void {
        if (this.isReloadConfirmed || !this.channelLibraryUploads.isUploading()) return;
        event.preventDefault();
    }

    /**
     * Swaps the reload shortcuts (F5, Ctrl/Cmd+R) for the in-app warning while uploads run.
     *
     * @param event - The key event.
     */
    public onReloadShortcut(event: KeyboardEvent): void {
        const isReload =
            event.key === 'F5' ||
            ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === 'r');
        if (!isReload || !this.channelLibraryUploads.isUploading()) return;

        event.preventDefault();
        this.showReloadWarning.set(true);
    }

    /** Cancels the running uploads and reloads the page */
    public confirmReload(): void {
        this.isReloadConfirmed = true;
        this.showReloadWarning.set(false);
        this.channelLibraryUploads.cancelAll();
        window.location.reload();
    }

    /** Closes the reload warning and keeps the uploads running */
    public cancelReload(): void {
        this.showReloadWarning.set(false);
    }

    /**
     * Signal to track the current URL.
     */
    private currentUrl = signal<string>(this.router.url);

    /**
     * Computed sub-navbar configuration based on the current URL.
     */
    private subNavbarConfig = computed(() => {
        const url = this.currentUrl();
        return SUB_NAVBAR_CONFIG.find((c) => url.includes(c.baseUrl));
    });

    /** Whether the dashboard, which renders its own page header, is showing. */
    private isDashboard = computed<boolean>(
        () => this.currentUrl().split('?')[0] === LAYOUT_ROUTES.DASHBOARD,
    );

    /**
     * Computed visibility of the sub-navbar component.
     */
    public showSubNavbar = computed(() => {
        const config = this.subNavbarConfig();
        if (!config) return false;
        if (this.isDashboard()) return false;
        const isDetailPage = !!(config.detailRegex && config.detailRegex.test(this.currentUrl()));
        return config.detailOnly ? isDetailPage : true;
    });

    /**
     * Computed selected module or navigation item.
     * Stores the label and parent label for breadcrumb and sub-navbar display.
     */
    public selectedModule = computed(() => {
        const url = this.currentUrl();
        const breadcrumbTitle = MainLayoutStore.breadcrumb();

        if (url.startsWith(LAYOUT_ROUTES.PROFILE_SETTINGS)) {
            return {
                label: breadcrumbTitle || 'Profile Settings',
                parent: 'Dashboard',
                url: LAYOUT_ROUTES.DASHBOARD,
            };
        }

        const config = this.subNavbarConfig();
        if (!config) {
            return { label: '', parent: '', url: '' };
        }

        const isDetailPage = !!(config.detailRegex && config.detailRegex.test(url));

        const breadcrumb = isDetailPage ? breadcrumbTitle || config.label : config.label;

        return {
            label: breadcrumb,
            parent: isDetailPage ? (config.parent ?? config.label) : '',
            url: config.baseUrl,
        };
    });

    /**
     * Holds the current selected module (when using the ACTUAL top navbar) since we're setting the selectedModule as well using the sub-page navigation
     * @description This primarily holds the value for main page navigation
     */
    public currentSelectedModule = signal<string>('');

    /** Shell overflow state driven by the active page. */
    public readonly overflowHidden = this.layoutService.overflowHidden;

    ngOnInit(): void {
        // Update sub-navbar on route changes
        this.router.events
            .pipe(filter((event) => event instanceof NavigationEnd))
            .subscribe((event: NavigationEnd) => {
                this.currentUrl.set(event.url);

                if (!event.url.includes('/dashboard')) {
                    this.layoutService.setOverflowHidden(false);
                }
            });
    }

    /**
     * Handles navigation and UI updates when a selection changes in the navbar.
     * Updates the selected module state and manages routing for specific items.
     * @param event The selection event containing label and optional parent.
     */
    public onSelectionChange(event: { label: string; parent?: string }): void {
        const config = SUB_NAVBAR_CONFIG.find((c) => c.label === event.label);
        if (config) {
            this.router.navigate([config.baseUrl]);
        }
    }
}
