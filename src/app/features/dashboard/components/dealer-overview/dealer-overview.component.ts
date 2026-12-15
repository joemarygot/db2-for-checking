/** Angular Imports */
import { DatePipe, NgTemplateOutlet } from '@angular/common';
import { Component, computed, DestroyRef, inject, signal } from '@angular/core';
import { rxResource, takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Router, RouterLink } from '@angular/router';
import { Observable } from 'rxjs';

/** Third Party Imports */
import { Modal, Skeleton } from '@ntv360/component-pantry';

/** Core Imports */
import { ApiDealerDashboard } from '@core/services/dashboard/dealer-dashboard.interfaces';
import { DealerDashboardService } from '@core/services/dashboard/dealer-dashboard.service';

/** Shared Imports */
import { StatsCardComponent, ToastService } from '@shared';
import { StatsData } from '@shared/interfaces';
import { createStatItem, formatShortDuration } from '@shared/utils';

/** Local Imports */
import { buildPiGaugeArcs, PI_GAUGE_TRACK } from '../../utils/pi-gauge.util';
import { DealerAdPlaysComponent } from './components/dealer-ad-plays/dealer-ad-plays.component';
import { DealerNetworkChartComponent } from './components/dealer-network-chart/dealer-network-chart.component';
import {
    OVERVIEW_CARD_STYLES,
    OVERVIEW_CONTENT_SHADES,
    OVERVIEW_SPRITE_PATH,
} from './constants/dealer-overview.constants';
import {
    DealerAttentionItem,
    DealerInsightCard,
    DealerLicenseSlice,
    DealerOfflineRow,
    DealerPanel,
    DealerPanelKey,
    DealerPanelRow,
    DealerRestartState,
} from './interfaces/dealer-overview.interfaces';
import { ModalCloseComponent } from '@shared/components/modal-close/modal-close.component';

/** Dealer landing page: screens, growth, open issues, ad plays and license status. */
@Component({
    selector: 'app-dealer-overview',
    standalone: true,
    imports: [ModalCloseComponent, 
        DatePipe,
        DealerAdPlaysComponent,
        DealerNetworkChartComponent,
        Modal,
        NgTemplateOutlet,
        RouterLink,
        Skeleton,
        StatsCardComponent,
    ],
    templateUrl: './dealer-overview.component.html',
    styleUrl: './dealer-overview.component.scss',
})
export class DealerOverviewComponent {
    /** Source of the dashboard data and actions. */
    private dealerDashboardService = inject(DealerDashboardService);

    /** Navigation to the linked pages. */
    private router = inject(Router);

    /** Success and error messages. */
    private toastService = inject(ToastService);

    /** Ends subscriptions with the component. */
    private destroyRef = inject(DestroyRef);

    /** Path of the shared icon sprite. */
    protected spritePath = OVERVIEW_SPRITE_PATH;

    /** Path of the empty license gauge. */
    protected gaugeTrack = PI_GAUGE_TRACK;

    /** Date shown in the page header. */
    protected today: Date = new Date();

    /** Restart progress by host id. */
    private restarts = signal<Record<string, DealerRestartState>>({});

    /** Which attention panel is open. */
    private openPanel = signal<DealerPanelKey | null>(null);

    /** Dashboard data. */
    private overview = rxResource<ApiDealerDashboard, void>({
        stream: () => this.dealerDashboardService.getOverview(),
    });

    /** Last loaded data, kept on screen while an action reloads it. */
    protected data = computed<ApiDealerDashboard | null>(() =>
        this.overview.hasValue() ? this.overview.value() : null,
    );

    /** Whether the first load is running. */
    protected isLoading = computed<boolean>(() => !this.data() && this.overview.isLoading());

    /** Whether loading failed. */
    protected hasError = computed<boolean>(() => !!this.overview.error());

    /** Screens playing, Hosts and Advertisers cards. */
    protected summaryCards = computed<StatsData[]>(() => {
        const summary = this.data()?.summary;
        if (!summary) return [];
        const { online, offline, pending } = summary.screens;
        const monthly = (total: number, lastMonth: number) => [
            { label: 'Last month', value: `${lastMonth}` },
            {
                label: 'This month',
                value: `${total >= lastMonth ? '+' : ''}${total - lastMonth}`,
                colorClass:
                    total >= lastMonth
                        ? 'rounded px-2 py-1 bg-success-main/[0.12] text-success-main'
                        : 'rounded px-2 py-1 bg-danger-550/[0.12] text-danger-550',
            },
        ];

        return [
            createStatItem({
                ...OVERVIEW_CARD_STYLES.screens,
                title: 'Screens playing',
                description: 'Assigned screens, right now.',
                total: `${online}/${online + offline + pending}`,
                stats: [
                    { label: 'Online', value: `${online}`, colorClass: 'text-success-500' },
                    { label: 'Offline', value: `${offline}`, colorClass: 'text-danger-main' },
                    { label: 'Pending', value: `${pending}`, colorClass: 'text-warning-400' },
                ],
            }),
            createStatItem({
                ...OVERVIEW_CARD_STYLES.hosts,
                title: 'Hosts',
                description: 'Venue partners hosting your screens.',
                total: summary.hosts.total,
                stats: monthly(summary.hosts.total, summary.hosts.lastMonth),
            }),
            createStatItem({
                ...OVERVIEW_CARD_STYLES.advertisers,
                title: 'Advertisers',
                description: 'Businesses with ads on your network.',
                total: summary.advertisers.total,
                stats: monthly(summary.advertisers.total, summary.advertisers.lastMonth),
            }),
        ];
    });

    /** Open issues, most urgent first. */
    protected attentionItems = computed<DealerAttentionItem[]>(() => {
        const data = this.data();
        if (!data) return [];
        const offline = data.summary.screens.offline;
        const hosts = data.offlineHosts.length;
        const items: DealerAttentionItem[] = [
            {
                key: 'offline',
                icon: 'wifi-slash',
                title: `${offline} license${offline === 1 ? '' : 's'} offline for 24h+`,
                description: `At ${hosts} host${hosts === 1 ? '' : 's'} · not playing ads`,
                actionLabel: 'View',
            },
            {
                key: 'unused',
                icon: 'images',
                title: `${data.unusedContent.total} unused content files`,
                description: 'Uploaded but not in any playlist',
                actionLabel: 'Manage',
            },
            {
                key: 'disabled',
                icon: 'lock',
                title: `${data.disabledLicenses.length} disabled licenses`,
                description: 'Turned off, so they can’t play content',
                actionLabel: 'Review',
            },
        ];
        const counts: Record<DealerPanelKey, number> = {
            offline,
            unused: data.unusedContent.total,
            disabled: data.disabledLicenses.length,
        };

        return items.filter((item) => counts[item.key] > 0);
    });

    /** Installations, Reports and Market Trend cards. */
    protected insightCards = computed<DealerInsightCard[]>(() => {
        const insights = this.data()?.insights;
        if (!insights) return [];
        const { installations, reports, market } = insights;

        return [
            {
                title: 'Installations',
                icon: 'calendar',
                headline: installations.headline,
                route: '/installations',
                metrics: [
                    { value: `${installations.overdue}`, label: 'Overdue', tone: 'danger' },
                    {
                        value: `${installations.dueThisWeek}`,
                        label: 'Due this week',
                        tone: 'warning',
                    },
                ],
            },
            {
                title: 'Reports',
                icon: 'reports',
                headline: reports.headline,
                route: null,
                metrics: [
                    { value: `${reports.complete}`, label: 'Complete', tone: 'default' },
                    {
                        value: `${reports.withMissingPlays}`,
                        label: 'With missing plays',
                        tone: 'warning',
                    },
                ],
            },
            {
                title: 'Market Trend',
                icon: 'trend-up',
                headline: market.headline,
                route: '/advertisers',
                metrics: [
                    {
                        value: `${market.changePercent > 0 ? '+' : ''}${market.changePercent}%`,
                        label: 'vs. last quarter',
                        tone: market.changePercent < 0 ? 'danger' : 'success',
                    },
                    {
                        value: `${market.previousAdvertisers} → ${market.currentAdvertisers}`,
                        label: 'Advertisers network-wide',
                        tone: 'default',
                    },
                ],
            },
        ];
    });

    /** Gauge arcs and legend tiles of the license card. */
    protected licenseSlices = computed<DealerLicenseSlice[]>(() => {
        const screens = this.data()?.summary.screens;
        if (!screens) return [];
        const slices: Omit<DealerLicenseSlice, 'path'>[] = [
            { key: 'online', label: 'Online', value: screens.online },
            { key: 'offline', label: 'Offline', value: screens.offline },
            { key: 'pending', label: 'Waiting to install', value: screens.pending },
        ];
        const arcs = buildPiGaugeArcs(slices.map((slice) => slice.value));

        return slices.map((slice, index) => ({
            ...slice,
            path: slice.value > 0 ? arcs[index] : '',
        }));
    });

    /** Total assigned licenses and the share that is playing. */
    protected licenseTotals = computed(() => {
        const screens = this.data()?.summary.screens;
        const total = screens ? screens.online + screens.offline + screens.pending : 0;

        return {
            total,
            percent: total && screens ? Math.round((screens.online / total) * 100) : 0,
        };
    });

    /** Offline hosts with their restart progress. */
    protected offlineRows = computed<DealerOfflineRow[]>(() =>
        (this.data()?.offlineHosts ?? []).map((host) => {
            const state = this.restarts()[host.hostLocationId];
            const count = host.licenses.length;

            return {
                key: host.hostLocationId,
                hostLocationId: host.hostLocationId,
                title: host.hostName,
                status:
                    state === 'restarting'
                        ? 'Restarting…'
                        : state === 'failed'
                          ? 'Restart didn’t work · needs a site visit'
                          : `${count} license${count > 1 ? 's' : ''} offline for ${host.offlineHours}h`,
                isRestarting: state === 'restarting',
                hasFailed: state === 'failed',
                actionLabel:
                    state === 'restarting'
                        ? 'Restarting…'
                        : state === 'failed'
                          ? 'Try again'
                          : 'Restart',
            };
        }),
    );

    /** Content Status card. */
    protected content = computed(() => {
        const content = this.data()?.content;
        if (!content) return null;

        return {
            total: content.groups.reduce((sum, group) => sum + group.count, 0),
            groups: content.groups.map((group, index) => ({
                ...group,
                shade: OVERVIEW_CONTENT_SHADES[index % OVERVIEW_CONTENT_SHADES.length],
            })),
            lengths: [
                { label: 'Average', value: formatShortDuration(content.averageSeconds) },
                { label: 'Longest', value: formatShortDuration(content.longestSeconds) },
                { label: 'Shortest', value: formatShortDuration(content.shortestSeconds) },
            ],
        };
    });

    /** The open attention panel. */
    protected panel = computed<DealerPanel | null>(() => {
        const key = this.openPanel();
        const data = this.data();
        if (!key || !data) return null;

        if (key === 'offline') {
            const rows: DealerPanelRow[] = data.offlineHosts.flatMap((host) => {
                const row = this.offlineRows().find(
                    (item) => item.hostLocationId === host.hostLocationId,
                )!;
                return host.licenses.map((license) => ({
                    key: license.licenseId,
                    id: host.hostLocationId,
                    title: `${license.label} · ${host.hostName}`,
                    description:
                        row.isRestarting || row.hasFailed
                            ? row.status
                            : `Offline for ${host.offlineHours}h`,
                    tone: row.isRestarting ? 'warning' : 'danger',
                    actionLabel: row.actionLabel,
                    isBusy: row.isRestarting,
                    needsSupport: row.hasFailed,
                }));
            });
            return {
                key,
                title: `${rows.length} license${rows.length === 1 ? '' : 's'} offline for 24h+`,
                description:
                    'These licenses haven’t played for over 24 hours. Restart them here, or open them in Licenses.',
                rows,
                footnote: rows.length ? '' : 'All licenses are back online.',
                linkLabel: 'Open in Licenses',
                route: '/licenses',
            };
        }

        if (key === 'unused') {
            const { total, items } = data.unusedContent;
            return {
                key,
                title: 'Unused content',
                description: `${total} uploads aren’t in any playlist, so they never play.`,
                rows: items.map((file) => ({
                    key: file.contentId,
                    id: file.contentId,
                    title: file.title,
                    description: 'Not in any playlist',
                    tone: 'muted',
                    actionLabel: 'Add to playlist',
                    isBusy: false,
                    needsSupport: false,
                })),
                footnote:
                    total > items.length
                        ? `And ${total - items.length} more in Media Library.`
                        : '',
                linkLabel: 'Open in Media Library',
                route: '/media-library',
            };
        }

        return {
            key,
            title: 'Disabled licenses',
            description:
                'These licenses are turned off, so they can’t play content. Turn on the ones you need.',
            rows: data.disabledLicenses.map((license) => ({
                key: license.licenseId,
                id: license.licenseId,
                title: `License ${license.label}`,
                description: 'Turned off · not assigned to a screen',
                tone: 'warning',
                actionLabel: 'Turn on',
                isBusy: false,
                needsSupport: false,
            })),
            footnote: data.disabledLicenses.length ? '' : 'No disabled licenses.',
            linkLabel: 'Open in Licenses',
            route: '/licenses',
        };
    });

    /**
     * Opens an attention panel.
     *
     * @param key - Panel to open.
     */
    protected showPanel(key: DealerPanelKey): void {
        this.openPanel.set(key);
    }

    /** Closes the attention panel. */
    protected closePanel(): void {
        this.openPanel.set(null);
    }

    /**
     * Closes the panel and opens the full page.
     *
     * @param route - Page address.
     */
    protected openPage(route: string): void {
        this.closePanel();
        void this.router.navigateByUrl(route);
    }

    /** Tells the dealer the Reports page does not exist yet. */
    protected onMissingPage(): void {
        this.toastService.info('Reports isn’t available yet');
    }

    /**
     * Runs the button of a panel row.
     *
     * @param key - Open panel.
     * @param row - Clicked row.
     */
    protected onPanelAction(key: DealerPanelKey, row: DealerPanelRow): void {
        if (key === 'offline') {
            this.restart(row.id);
        } else if (key === 'unused') {
            this.runAction(
                this.dealerDashboardService.addContentToPlaylist(row.id),
                `${row.title} added to the main playlist`,
            );
        } else {
            this.runAction(
                this.dealerDashboardService.enableLicense(row.id),
                `${row.title} turned on`,
            );
        }
    }

    /**
     * Restarts a host's offline licenses.
     *
     * @param hostLocationId - Host location id.
     */
    protected restart(hostLocationId: string): void {
        const name =
            this.data()?.offlineHosts.find((host) => host.hostLocationId === hostLocationId)
                ?.hostName ?? 'The host';
        this.setRestart(hostLocationId, 'restarting');
        this.dealerDashboardService
            .restartHost(hostLocationId)
            .pipe(takeUntilDestroyed(this.destroyRef))
            .subscribe({
                next: ({ isOnline }) => {
                    this.setRestart(hostLocationId, isOnline ? null : 'failed');
                    if (isOnline) {
                        this.toastService.success(`${name} is back online`);
                        this.overview.reload();
                    } else {
                        this.toastService.error(
                            'Contact support for a site visit.',
                            `${name} is still offline`,
                        );
                    }
                },
                error: () => {
                    this.setRestart(hostLocationId, 'failed');
                    this.toastService.error(`${name} could not be restarted`);
                },
            });
    }

    /**
     * Asks support to look at a host.
     *
     * @param hostLocationId - Host location id.
     */
    protected contactSupport(hostLocationId: string): void {
        this.runAction(
            this.dealerDashboardService.requestSupport(hostLocationId),
            'Support request sent to NTV360 tech support',
        );
    }

    /**
     * Runs a dashboard action, reports the result and reloads the data.
     *
     * @param action - Request to run.
     * @param message - Success message.
     */
    private runAction(action: Observable<void>, message: string): void {
        action.pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
            next: () => {
                this.toastService.success(message);
                this.overview.reload();
            },
            error: () => this.toastService.error('That didn’t work. Please try again.'),
        });
    }

    /**
     * Stores or clears the restart progress of a host.
     *
     * @param hostLocationId - Host location id.
     * @param state - Progress, or null to clear it.
     */
    private setRestart(hostLocationId: string, state: DealerRestartState | null): void {
        this.restarts.update((current) => {
            const next = { ...current };
            if (state) next[hostLocationId] = state;
            else delete next[hostLocationId];
            return next;
        });
    }
}
