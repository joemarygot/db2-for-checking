/** Angular Imports */
import { isPlatformBrowser } from '@angular/common';
import { Component, computed, effect, inject, PLATFORM_ID, signal } from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router } from '@angular/router';

/** Third Party Imports */
import { Button, TabHeader, Tabs } from '@ntv360/component-pantry';
import { map } from 'rxjs/operators';

/** Core Imports */
import { AuthService } from '@core/services/auth/auth.service';
import { EnvironmentService } from '@core/services/environment/environment.service';

/** Shared Imports */
import { SVG_ICONS } from '@shared/constants';
import { Logger } from '@shared/utils';

/** Local Imports */
import { ChannelComponent } from './components/channel/tabs/channel/channel.component';
import { CollectionsComponent } from './components/channel/tabs/collections/collections.component';

/**
 * Channels page shell: header actions and the Channel/Collections tab bar.
import { Component } from '@angular/core';
import { RouterOutlet } from '@angular/router';

/**
 * Routing shell for the Channels feature. Child routes (currently the create-channel wizard)
 * render into its outlet.
 */
@Component({
    selector: 'app-channels',
    standalone: true,
    imports: [Button, Tabs, ChannelComponent, CollectionsComponent],
    templateUrl: './channels.component.html',
    styleUrl: './channels.component.scss',
    // Fills the layout's bounded <main>, so `.channels--viewport-fill` caps at screen height
    // and the tabs scroll internally instead of growing the page.
    host: { class: 'flex min-h-0 flex-1 flex-col' },
})
export class ChannelsComponent {
    private platformId = inject(PLATFORM_ID);
    private router = inject(Router);
    private route = inject(ActivatedRoute);
    private authService = inject(AuthService);
    private environmentService = inject(EnvironmentService);

    /** Sprite-based icon ids. */
    public svgIcons = SVG_ICONS;

    /** Relative path to the SVG sprite asset. */
    public spritePath: string = 'assets/icons/icons-sprite.svg';

    /**
     * Whether the full (non-dealer) channels UI is available.
     *
     * @remarks
     * The `isReady()` conjunct is deliberate — without it a dealer-scoped user briefly
     * sees the Create button and the Collections tab while auth resolves.
     */
    public showFullChannelsUi = computed(
        () => this.authService.isRoleReady() && !this.authService.isDealerScoped(),
    );

    /**
     * Whether the "Go to Showcase" button is shown.
     *
     * @remarks
     * Visible to dealer-scoped roles and to Super Admins.
     */
    public showShowcaseButton = computed(
        () =>
            this.authService.isRoleReady() &&
            (this.authService.isDealerScoped() || this.authService.isSuperAdmin()),
    );

    /** Tab headers; Collections is omitted for dealer-scoped roles */
    public tabHeaders = computed<TabHeader[]>(() => {
        const channelOnly: TabHeader[] = [{ label: 'Channel', value: 'channel' }];
        if (!this.showFullChannelsUi()) return channelOnly;

        return [...channelOnly, { label: 'Collections', value: 'collections' }];
    });

    /** Index of the active tab */
    public activeTabIndex = signal<number>(0);

    /** Set once the user opens Collections, so its data only loads on demand */
    public hasVisitedCollectionsTab = signal<boolean>(false);

    /** Whether the Collections tab reports it has scrolled down from its top */
    public isCollectionsScrolled = signal<boolean>(false);

    /** Whether the page title, actions and tab bar fold away — Collections, scrolled down only */
    public isHeadCollapsed = computed<boolean>(
        () => this.activeTabIndex() === 1 && this.isCollectionsScrolled(),
    );

    /**
     * Current `tab` query param as a signal.
     *
     * @remarks
     * Tracked reactively so the desired tab can be re-applied once auth becomes ready —
     * a fresh `?tab=collections` load resolves before the role is known.
     */
    private tabQueryParam = toSignal(
        this.route.queryParamMap.pipe(map((params) => params.get('tab') ?? '')),
        { initialValue: '' },
    );

    constructor() {
        /**
         * Keeps the active tab in sync with the `tab` query param. Re-runs when the param
         * or `showFullChannelsUi()` changes so a deep link still lands correctly once auth
         * resolves, and strips the param for dealer-scoped users.
         */
        effect(() => {
            const currentTab = this.tabQueryParam();
            const showFull = this.showFullChannelsUi();
            if (!this.authService.isRoleReady()) return;

            if (currentTab === 'collections' && showFull) {
                this.activeTabIndex.set(1);
                this.hasVisitedCollectionsTab.set(true);
                return;
            }

            this.activeTabIndex.set(0);

            if (!showFull && currentTab === 'collections') {
                this.router.navigate([], {
                    relativeTo: this.route,
                    queryParams: { tab: null },
                    queryParamsHandling: 'merge',
                    replaceUrl: true,
                });
                return;
            }

            const snapshotParams = this.route.snapshot.queryParams;
            if (
                snapshotParams['channelId'] ||
                snapshotParams['collectionId'] ||
                currentTab === 'channel'
            ) {
                this.router.navigate([], {
                    relativeTo: this.route,
                    queryParams: { channelId: null, collectionId: null, tab: null },
                    queryParamsHandling: 'merge',
                    replaceUrl: true,
                });
            }
        });
    }

    /**
     * Handles a tab change, clamping dealer-scoped users to the Channel tab.
     *
     * @param index - The requested tab index.
     */
    public onTabChange(index: number): void {
        const safeIndex = !this.showFullChannelsUi() && index > 0 ? 0 : index;
        this.activeTabIndex.set(safeIndex);
        if (safeIndex === 1) this.hasVisitedCollectionsTab.set(true);

        const queryParams: Record<string, string | null> = {
            tab: safeIndex === 0 ? null : 'collections',
        };
        if (safeIndex === 0) {
            queryParams['collectionId'] = null;
            queryParams['channelId'] = null;
        }

        this.router.navigate([], {
            relativeTo: this.route,
            queryParams,
            queryParamsHandling: 'merge',
        });
    }

    /**
     * Navigates to the create page matching the active tab.
     */
    public onCreate(): void {
        if (this.activeTabIndex() === 0 || !this.showFullChannelsUi()) {
            this.router.navigate(['/channels/create-channel']);
            return;
        }
        this.router.navigate(['/channels/create-collection']);
    }

    /**
     * Opens the public showcase site in a new tab.
     *
     * @remarks
     * The URL comes from runtime config (`/api/config` → `showcaseUrl`) rather than being
     * hardcoded per environment.
     */
    public goToShowcase(): void {
        if (!isPlatformBrowser(this.platformId)) return;

        let showcaseUrl = '';
        try {
            showcaseUrl = this.environmentService.config.showcaseUrl;
        } catch (err: unknown) {
            Logger.error('ChannelsComponent', 'Showcase URL unavailable:', err);
            return;
        }

        if (!showcaseUrl) {
            Logger.warn('ChannelsComponent', 'Showcase URL is not configured.');
            return;
        }

        window.open(showcaseUrl, '_blank');
    }
}
