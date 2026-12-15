import {
    afterNextRender,
    ChangeDetectionStrategy,
    Component,
    DestroyRef,
    effect,
    inject,
    signal,
    TemplateRef,
    untracked,
    viewChild,
} from '@angular/core';
import { takeUntilDestroyed, toSignal } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router } from '@angular/router';
import { catchError, EMPTY, map, OperatorFunction } from 'rxjs';

import { ApiPlaylistStats, ApiSingleResponse, PlaylistsService } from '@core';
import { Tabs } from '@ntv360/component-pantry';
import { ButtonComponent, StatsCardComponent, StatsData } from '@shared';
import { computeTrend, createStatItem, createTrendStat, withLoading } from '@shared/utils';

import { SubNavbarService } from '@layouts/main-layout';
import { BLOCKS_TAB_QUERY_VALUE, PLAYLISTS_MODULE_TABS, PLAYLISTS_STATS } from './constants';
import { BlocksTabComponent, PlaylistTabComponent } from './tabs';

/**
 * Playlists module shell.
 *
 * @description
 * Owns the stats cards (shown above the tab switcher regardless of which tab is active) and the
 * tab switcher itself between the "Playlists" and "Blocks" tabs. Only the table section below the
 * tabs changes per tab: the Playlists tab's search toolbar, table, and row-action modals were
 * extracted into {@link PlaylistTabComponent}; the "Blocks" tab is an empty placeholder
 * ({@link BlocksTabComponent}) pending its own ticket.
 */
@Component({
    selector: 'app-playlists',
    imports: [StatsCardComponent, Tabs, PlaylistTabComponent, BlocksTabComponent, ButtonComponent],
    templateUrl: './playlists.component.html',
    changeDetection: ChangeDetectionStrategy.Eager,
    styleUrl: './playlists.component.scss',
})
export class PlaylistsComponent {
    /** Manages content projection for the sub-navbar. */
    private subNavbarService = inject(SubNavbarService);

    /** Manages playlist data operations and API interactions. */
    private playlistsService = inject(PlaylistsService);

    /** Clean up subscriptions and resources when the component is destroyed. */
    private destroyRef = inject(DestroyRef);

    /** Handles navigation and reading/writing the `tab` query param. */
    private router = inject(Router);

    /** Access to the current route's query params. */
    private route = inject(ActivatedRoute);

    /** Template reference to be projected into the sub-navbar component */
    private subNavBarContent = viewChild<TemplateRef<any>>('subNavBarContent');

    /** The active Playlists tab, when rendered, so Create Playlist can delegate to it. */
    private playlistTab = viewChild(PlaylistTabComponent);

    /** Tab headers rendered by `ntv-tabs`. */
    protected tabs = PLAYLISTS_MODULE_TABS;

    /** Zero-based index of the active tab: 0 = Playlists, 1 = Blocks. */
    protected activeTabIndex = signal<number>(0);

    /**
     * Current `tab` query param as a signal, so a deep link (or the browser back/forward
     * buttons) can re-apply the desired tab reactively.
     */
    private tabQueryParam = toSignal(
        this.route.queryParamMap.pipe(map((params) => params.get('tab') ?? '')),
        { initialValue: '' },
    );

    /** Playlists stats signal for holding live and initial data */
    protected playlistsStats = signal<StatsData[]>(PLAYLISTS_STATS);

    /** True while the stats cards are (re)loading. */
    protected isLoadingPlaylistStats = signal<boolean>(false);

    /** Set by {@link onCreatePlaylist}; opens the Create Playlist modal once the Playlists
     * tab (re)mounts, since switching to it from the Blocks tab tears it down first. */
    private pendingOpenCreatePlaylistModal = signal<boolean>(false);

    constructor() {
        // Keeps the active tab in sync with the `tab` query param, so refreshing the
        // page — or a deep link — lands back on the tab it names instead of always Playlists.
        effect(() => {
            const currentTab = this.tabQueryParam();
            this.activeTabIndex.set(currentTab === BLOCKS_TAB_QUERY_VALUE ? 1 : 0);
        });

        // Load stats once on init.
        effect(() => {
            untracked(() => this.loadPlaylistStats());
        });

        // Opens the Create Playlist modal once the Playlists tab is mounted — immediately if
        // it already is, or as soon as switching tabs mounts it.
        effect(() => {
            const tab = this.playlistTab();
            if (!tab || !this.pendingOpenCreatePlaylistModal()) return;

            untracked(() => {
                tab.openCreatePlaylistModal();
                this.pendingOpenCreatePlaylistModal.set(false);
            });
        });

        // Handles projecting content into the sub-navbar component after view is initialized
        afterNextRender(() => {
            const content = this.subNavBarContent();
            if (content) {
                this.subNavbarService.setContent(content);
            }
        });

        this.destroyRef.onDestroy(() => {
            this.subNavbarService.clearContent();
        });
    }

    /**
     * Opens the Create Playlist modal (NTV-460), switching to the Playlists tab first if
     * another tab is active.
     */
    protected onCreatePlaylist(): void {
        this.pendingOpenCreatePlaylistModal.set(true);

        if (this.activeTabIndex() !== 0) this.onTabChange(0);
    }

    /**
     * Switches which tab's content is rendered.
     * @param index - Zero-based index of the newly selected tab, emitted by `ntv-tabs`.
     */
    protected onTabChange(index: number): void {
        this.activeTabIndex.set(index);

        this.router.navigate([], {
            relativeTo: this.route,
            queryParams: { tab: index === 1 ? BLOCKS_TAB_QUERY_VALUE : null },
            queryParamsHandling: 'merge',
            replaceUrl: true,
        });
    }

    /**
     * Loads playlist stats and maps the API response into stats cards via
     * {@link createStatItem}, reusing the shared {@link computeTrend}/{@link createTrendStat}
     * helpers so the "New this week" / "New last week" cards render their trend chips.
     *
     * @param showLoading - An optional flag whether or not to show a loading indicator
     * I intentionally made this optional so that when cloning or deleting, it would just look or feel
     * optimistic for the user.
     */
    protected loadPlaylistStats(showLoading = true): void {
        const loadingOperator: OperatorFunction<
            ApiSingleResponse<ApiPlaylistStats>,
            ApiSingleResponse<ApiPlaylistStats>
        > = showLoading ? withLoading(this.isLoadingPlaylistStats) : (source) => source;

        this.playlistsService
            .getPlaylistsStats()
            .pipe(
                loadingOperator,
                catchError(() => EMPTY),
                takeUntilDestroyed(this.destroyRef),
            )
            .subscribe({
                next: (res) => {
                    const stats = res.data?.totalPlaylists;
                    if (!stats) return;

                    const thisWeekTrend = computeTrend(stats.thisWeek ?? 0, stats.lastWeek ?? 0);
                    const lastWeekTrend = computeTrend(stats.lastWeek ?? 0, stats.twoWeeksAgo ?? 0);

                    this.playlistsStats.set([
                        createStatItem({
                            title: 'Playlist(s)',
                            description: 'Current count of playlists',
                            iconKey: 'play',
                            total: stats.overall ?? 0,
                            stats: [
                                {
                                    label: 'Active',
                                    value: (stats.active ?? 0).toString(),
                                    colorClass: 'text-success-main',
                                },
                                {
                                    label: 'Inactive',
                                    value: (stats.inactive ?? 0).toString(),
                                    colorClass: 'text-danger-main',
                                },
                            ],
                        }),
                        createStatItem({
                            title: 'New this week',
                            description: 'Playlist(s)',
                            iconKey: 'sparkles',
                            total: stats.thisWeek ?? 0,
                            showIcon: false,
                            stats: [
                                createTrendStat(
                                    'This Week',
                                    String(thisWeekTrend.value),
                                    thisWeekTrend.direction,
                                ),
                            ],
                        }),
                        createStatItem({
                            title: 'Last week',
                            description: 'Playlist(s)',
                            iconKey: 'sparkles',
                            total: stats.lastWeek ?? 0,
                            showIcon: false,
                            stats: [
                                createTrendStat(
                                    'Last Week',
                                    String(lastWeekTrend.value),
                                    lastWeekTrend.direction,
                                ),
                            ],
                        }),
                    ]);
                },
            });
    }
}
