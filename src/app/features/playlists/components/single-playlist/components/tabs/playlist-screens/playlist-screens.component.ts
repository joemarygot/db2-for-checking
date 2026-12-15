/** Angular Imports */
import {
    Component,
    computed,
    inject,
    input,
    linkedSignal,
    model,
    signal,
    viewChild,
} from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';

/** Third Party Imports */
import { Button, Checkbox, EmptyState } from '@ntv360/component-pantry';

/** Local Imports */
import {
    PlaylistScreenPreviewRequest,
    PlaylistScreensService,
    UiPlaylistHostGroup,
    UiPlaylistHostsPage,
    UiPlaylistScreen,
    UiPlaylistScreensPage,
    UiScreenPreview,
} from '@core';
import { ScreenPreviewComponent } from '@features/playlists/components/ui';
import {
    PLAYLIST_SCREEN_SORT_FIELDS,
    PLAYLIST_SCREEN_SORT_KEYS,
    PLAYLIST_SCREENS_COLUMNS,
    PLAYLIST_SCREENS_FILTER_GROUPS,
    PLAYLIST_SCREENS_SEARCH_PLACEHOLDER,
    SCREENS_HOSTS_PAGE_SIZE,
    SCREENS_TABLE_MIN_VISIBLE_COLUMNS,
    SCREENS_TABLE_PAGE_SIZE,
} from '@features/playlists/constants';
import {
    PlaylistScreenSort,
    PlaylistScreensRequest,
    ScreensTabViewMode,
} from '@features/playlists/interfaces';
import {
    FilterDropdownComponent,
    FilterOption,
    PaginationInfoComponent,
    SearchbarComponent,
    TableCellClickPayload,
    TableColumn,
    TableComponent,
    TableFilter,
} from '@shared';

/** Screens tab of the Single Playlist page: hosts panel, live preview and Assigned Screens table. */
@Component({
    selector: 'app-playlist-screens',
    imports: [
        Button,
        Checkbox,
        EmptyState,
        FilterDropdownComponent,
        PaginationInfoComponent,
        ScreenPreviewComponent,
        SearchbarComponent,
        TableComponent,
    ],
    templateUrl: './playlist-screens.component.html',
    styleUrl: './playlist-screens.component.scss',
})
export class PlaylistScreensComponent {
    /** Assigned hosts, screens and previews */
    private playlistScreensService = inject(PlaylistScreensService);

    /** Assigned Screens table, read for its skeleton state and reset by Refresh */
    private readonly assignedScreensTable = viewChild(TableComponent);

    /** Toolbar search field, emptied by Refresh */
    private readonly searchbar = viewChild(SearchbarComponent);

    /** List view's Filter by dropdown, cleared by Refresh */
    private readonly filterDropdown = viewChild(FilterDropdownComponent);

    /** Playlist whose assigned screens are listed */
    public readonly playlistId = input.required<string>();

    /** Checked screens, independent of the previewed row; Push Updates targets their licenses */
    public readonly checkedScreens = model<UiPlaylistScreen[]>([]);

    /** Assigned Screens table columns */
    protected readonly columns: TableColumn[] = PLAYLIST_SCREENS_COLUMNS;

    /** Type / Template groups for the list view's Filter by, display-only per the ticket */
    protected readonly filterGroups: FilterOption[] = PLAYLIST_SCREENS_FILTER_GROUPS;

    /** Minimum visible columns in the table's column settings panel */
    protected readonly minVisibleColumns: number = SCREENS_TABLE_MIN_VISIBLE_COLUMNS;

    /** Toolbar search placeholder */
    protected readonly searchPlaceholder: string = PLAYLIST_SCREENS_SEARCH_PLACEHOLDER;

    /** Layout the tab is showing */
    protected readonly viewMode = signal<ScreensTabViewMode>('grid');

    /** Settled search text from the toolbar */
    protected readonly searchTerm = signal<string>('');

    /** Row loaded into the preview panel, independent of the checkboxes */
    protected readonly activeScreen = signal<UiPlaylistScreen | null>(null);

    /** Host IDs the admin has opened in grid view */
    protected readonly expandedHostIds = signal<string[]>([]);

    /** Screen IDs the admin has collapsed in grid view; screens start open */
    protected readonly collapsedScreenIds = signal<string[]>([]);

    /** Column and direction the list view is sorted by */
    protected readonly listSort = signal<PlaylistScreenSort | null>(null);

    /** Hosts requested; Show More grows it, a playlist or search change rewinds it */
    private readonly hostsLimit = linkedSignal<[string, string], number>({
        source: () => [this.playlistId(), this.searchTerm()],
        computation: () => SCREENS_HOSTS_PAGE_SIZE,
    });

    /** Rows requested; Show More grows it, a playlist, search or sort change rewinds it */
    private readonly listLimit = linkedSignal<[string, string, PlaylistScreenSort | null], number>({
        source: () => [this.playlistId(), this.searchTerm(), this.listSort()],
        computation: () => SCREENS_TABLE_PAGE_SIZE,
    });

    /** Hosts request while grid view is showing; undefined keeps the resource idle */
    private readonly hostsRequest = computed<PlaylistScreensRequest | undefined>(() => {
        const playlistId = this.playlistId();
        if (!playlistId || this.viewMode() !== 'grid') return undefined;
        return {
            playlistId,
            query: { page: 1, limit: this.hostsLimit(), search: this.searchTerm() || undefined },
        };
    });

    /** Screens request while list view is showing; undefined keeps the resource idle */
    private readonly listRequest = computed<PlaylistScreensRequest | undefined>(() => {
        const playlistId = this.playlistId();
        if (!playlistId || this.viewMode() !== 'list') return undefined;
        const sort = this.listSort();
        return {
            playlistId,
            query: {
                page: 1,
                limit: this.listLimit(),
                search: this.searchTerm() || undefined,
                sortBy: sort ? PLAYLIST_SCREEN_SORT_KEYS[sort.field] : undefined,
                sortOrder: sort?.order,
            },
        };
    });

    /** Preview request for the active row, refetched after every push */
    private readonly previewRequest = computed<PlaylistScreenPreviewRequest | undefined>(() => {
        const screen = this.activeScreen();
        if (!screen) return undefined;
        return {
            playlistId: this.playlistId(),
            screenId: screen.screenId,
            pushVersion: this.playlistScreensService.pushVersion(),
        };
    });

    /** Hosts with their screens for the grid view */
    private readonly hostsResource = rxResource<
        UiPlaylistHostsPage,
        PlaylistScreensRequest | undefined
    >({
        params: () => this.hostsRequest(),
        stream: ({ params }) =>
            this.playlistScreensService.getPlaylistHosts(params.playlistId, params.query),
    });

    /** Assigned screens for the list view; Refresh reloads it in place */
    private readonly listResource = rxResource<
        UiPlaylistScreensPage,
        PlaylistScreensRequest | undefined
    >({
        params: () => this.listRequest(),
        stream: ({ params }) =>
            this.playlistScreensService.getPlaylistScreens(params.playlistId, params.query),
    });

    /** Live layout of the active row */
    private readonly previewResource = rxResource<
        UiScreenPreview,
        PlaylistScreenPreviewRequest | undefined
    >({
        params: () => this.previewRequest(),
        stream: ({ params }) => this.playlistScreensService.getScreenPreview(params),
    });

    /** Last hosts page fetched, kept on screen while the next one loads */
    private readonly hostsPage = linkedSignal<
        UiPlaylistHostsPage | undefined,
        UiPlaylistHostsPage | null
    >({
        source: () => (this.hostsResource.hasValue() ? this.hostsResource.value() : undefined),
        computation: (page, previous) => page ?? previous?.value ?? null,
    });

    /** Last screens page fetched, kept on screen while the next one loads */
    private readonly listPage = linkedSignal<
        UiPlaylistScreensPage | undefined,
        UiPlaylistScreensPage | null
    >({
        source: () => (this.listResource.hasValue() ? this.listResource.value() : undefined),
        computation: (page, previous) => page ?? previous?.value ?? null,
    });

    /** Grid view host rows */
    protected readonly hostGroups = computed<UiPlaylistHostGroup[]>(
        () => this.hostsPage()?.hosts ?? [],
    );

    /** Hosts matching the search across all pages */
    protected readonly hostsTotal = computed<number>(() => this.hostsPage()?.totalHosts ?? 0);

    /** True only while the hosts panel has nothing to show yet */
    protected readonly isHostsFirstLoad = computed<boolean>(
        () => this.hostsResource.isLoading() && !this.hostsPage(),
    );

    /** True while more hosts or a new search load over the rows already shown */
    protected readonly isHostsReloading = computed<boolean>(
        () => this.hostsResource.isLoading() && !!this.hostsPage(),
    );

    /** Hosts shown open: every match while searching, otherwise the admin's own choice */
    protected readonly openHostIds = computed<string[]>(() =>
        this.searchTerm() ? this.hostGroups().map((group) => group.hostId) : this.expandedHostIds(),
    );

    /** Assigned Screens rows fetched so far */
    protected readonly listRows = computed<UiPlaylistScreen[]>(
        () => this.listPage()?.screens ?? [],
    );

    /** Screens matching the search across all pages, for "Showing X of Y items" */
    protected readonly listTotal = computed<number>(() => this.listPage()?.totalScreens ?? 0);

    /** True only while the table has nothing to show yet */
    protected readonly isListFirstLoad = computed<boolean>(
        () => this.listResource.isLoading() && !this.listPage(),
    );

    /** True while the table shows its skeleton, which it holds for a minimum duration past the load itself */
    protected readonly isTableSkeletonVisible = computed<boolean>(
        () => this.assignedScreensTable()?.showSkeleton() ?? true,
    );

    /** True while Show More, a search, a sort or Refresh reloads rows already shown */
    protected readonly isListReloading = computed<boolean>(
        () => this.listResource.isLoading() && !!this.listPage(),
    );

    /** IDs of the checked screens */
    protected readonly checkedScreenIds = computed<string[]>(() =>
        this.checkedScreens().map((screen) => screen.id),
    );

    /** Preview of the active row, or null for the placeholder */
    protected readonly preview = computed<UiScreenPreview | null>(() =>
        this.activeScreen() && this.previewResource.hasValue()
            ? this.previewResource.value()
            : null,
    );

    /** True while the preview loads */
    protected readonly isPreviewLoading = computed<boolean>(() => this.previewResource.isLoading());

    /**
     * @protected
     * @description Stores the toolbar's debounced search text.
     * @param value - Latest search text
     */
    protected onSearchChange(value: string): void {
        this.searchTerm.set((value ?? '').trim());
    }

    /**
     * @protected
     * @description Switches between the grid and list layouts, clearing checkboxes the other layout cannot show.
     * @param mode - Layout to show
     */
    protected onViewModeChange(mode: ScreensTabViewMode): void {
        if (mode === this.viewMode()) return;
        this.viewMode.set(mode);
        this.checkedScreens.set([]);
    }

    /**
     * @protected
     * @description Opens a closed host row or closes an open one.
     * @param hostId - Host whose row was clicked
     */
    protected onHostToggle(hostId: string): void {
        this.expandedHostIds.update((ids) =>
            ids.includes(hostId) ? ids.filter((id) => id !== hostId) : [...ids, hostId],
        );
    }

    /**
     * @protected
     * @description Collapses an open screen's licenses or opens a collapsed one.
     * @param screenId - Screen whose chevron was clicked
     */
    protected onScreenToggle(screenId: string): void {
        this.collapsedScreenIds.update((ids) =>
            ids.includes(screenId) ? ids.filter((id) => id !== screenId) : [...ids, screenId],
        );
    }

    /**
     * @protected
     * @description Previews a row, or clears the preview when the active row is clicked again.
     * @param screen - Row that was clicked
     */
    protected onScreenRowClick(screen: UiPlaylistScreen): void {
        this.activeScreen.update((active) => (active?.id === screen.id ? null : screen));
    }

    /**
     * @protected
     * @description Ticks or unticks a screen without touching the preview.
     * @param screen - Screen whose checkbox was toggled
     */
    protected onToggleChecked(screen: UiPlaylistScreen): void {
        this.checkedScreens.update((screens) =>
            screens.some((checked) => checked.id === screen.id)
                ? screens.filter((checked) => checked.id !== screen.id)
                : [...screens, screen],
        );
    }

    /**
     * @protected
     * @description Summarizes a host as "n screens · n licenses".
     * @param group - Host row
     * @returns The summary text
     */
    protected hostSummary(group: UiPlaylistHostGroup): string {
        const screens = group.screens.length;
        const licenses = group.licenses.length;
        return `${screens} ${screens === 1 ? 'screen' : 'screens'} · ${licenses} ${licenses === 1 ? 'license' : 'licenses'}`;
    }

    /**
     * @protected
     * @description Lists the licenses of one screen within a host.
     * @param group - Host the screen belongs to
     * @param screen - Screen whose licenses are wanted
     * @returns The screen's license rows
     */
    protected licensesOfScreen(
        group: UiPlaylistHostGroup,
        screen: UiPlaylistScreen,
    ): UiPlaylistScreen[] {
        return group.licenses.filter((license) => license.screenId === screen.screenId);
    }

    /**
     * @protected
     * @description Whether every license of a screen is ticked.
     * @param licenses - The screen's license rows
     * @returns True when there is at least one license and all are ticked
     */
    protected isScreenChecked(licenses: UiPlaylistScreen[]): boolean {
        const ids = this.checkedScreenIds();
        return licenses.length > 0 && licenses.every((license) => ids.includes(license.id));
    }

    /**
     * @protected
     * @description Whether some, but not all, licenses of a screen are ticked.
     * @param licenses - The screen's license rows
     * @returns True when the screen's tick is partial
     */
    protected isScreenPartiallyChecked(licenses: UiPlaylistScreen[]): boolean {
        const ids = this.checkedScreenIds();
        const count = licenses.filter((license) => ids.includes(license.id)).length;
        return count > 0 && count < licenses.length;
    }

    /**
     * @protected
     * @description Ticks every license of a screen, or unticks them all when all are ticked.
     * @param licenses - The screen's license rows
     */
    protected onToggleScreen(licenses: UiPlaylistScreen[]): void {
        const ids = new Set(licenses.map((license) => license.id));
        this.checkedScreens.update((checked) =>
            this.isScreenChecked(licenses)
                ? checked.filter((row) => !ids.has(row.id))
                : [
                      ...checked,
                      ...licenses.filter(
                          (license) => !checked.some((row) => row.id === license.id),
                      ),
                  ],
        );
    }

    /**
     * @protected
     * @description Mirrors the table's checkbox selection into the checked screens.
     * @param rows - Rows currently selected in the table
     */
    protected onTableSelection(rows: UiPlaylistScreen[]): void {
        this.checkedScreens.set(rows);
    }

    /**
     * @protected
     * @description Applies a sort from the table header, ignoring columns that are not sortable.
     * @param state - Table state emitted by `app-table`
     */
    protected onTableStateChange(state: TableFilter): void {
        const field = PLAYLIST_SCREEN_SORT_FIELDS.find(
            (sortField) => sortField === state.sortField,
        );
        const current = this.listSort();
        if (current?.field === field && current?.order === state.sortOrder) return;
        if (!current && !field) return;
        this.listSort.set(field ? { field, order: state.sortOrder } : null);
    }

    /**
     * @protected
     * @description Opens the clicked Screen Name, Dealer, Host, or License's single page in a new tab.
     * @param event - Clicked cell and its row
     */
    protected onCellClick(event: TableCellClickPayload<string, UiPlaylistScreen>): void {
        const { row } = event;
        const routes: Record<string, string> = {
            screenName: `/screens/${row.screenId}`,
            dealer: row.dealerId ? `/dealers/${row.dealerId}` : '',
            host: row.hostId ? `/hosts/${row.hostId}` : '',
            licenseKey: row.licenseId ? `/licenses/${row.licenseId}` : '',
        };
        const url = routes[event.field];
        if (url) window.open(url, '_blank');
    }

    /**
     * @protected
     * @description Requests the next page of hosts.
     */
    protected onShowMoreHosts(): void {
        this.hostsLimit.update((limit) => limit + SCREENS_HOSTS_PAGE_SIZE);
    }

    /**
     * @protected
     * @description Requests the next page of list rows.
     */
    protected onShowMore(): void {
        this.listLimit.update((limit) => limit + SCREENS_TABLE_PAGE_SIZE);
    }

    /** Clears search, filter, sort, checked rows and Show More, then refetches; keeps columns */
    protected onRefresh(): void {
        this.searchbar()?.clear();
        this.filterDropdown()?.onClearAll();
        this.assignedScreensTable()?.resetToDefault();
        this.checkedScreens.set([]);
        this.searchTerm.set('');
        this.listSort.set(null);
        this.listLimit.set(SCREENS_TABLE_PAGE_SIZE);
        this.listResource.reload();
    }
}
