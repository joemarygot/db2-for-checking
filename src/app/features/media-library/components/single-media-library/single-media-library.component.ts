/** Angular Imports */
import { DatePipe } from '@angular/common';
import {
    afterRenderEffect,
    Component,
    computed,
    DestroyRef,
    ElementRef,
    inject,
    OnDestroy,
    OnInit,
    Signal,
    signal,
    viewChild,
} from '@angular/core';
import { takeUntilDestroyed, toObservable } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router } from '@angular/router';

/** Third Party Imports */
import { ErrorStates, Popover, Skeleton, Tabs } from '@ntv360/component-pantry';

/** Core Imports */
import { ExportService, MediaLibraryService } from '@core';
import {
    ApiContent,
    ApiContentFolder,
    ApiContentPlayingWhere,
    ApiContentPlaylist,
    ApiContentReport,
    ContentReportQueryParams,
} from '@core/services/media-library/media-library.interface';

/** Shared Imports */
import {
    ButtonComponent,
    ReportDateRangePickerComponent,
    SearchbarComponent,
    TableColumn,
    TableComponent,
} from '@shared';
import { truncateText, withLoading } from '@shared/utils';

/** Layout Imports */
import { MainLayoutStore } from '@layouts/main-layout';

/** Local Imports */
import {
    CONTENT_INFO_COUNTS,
    CONTENT_INFO_FIELDS,
    FOLDER_CHIP_LIMIT,
    FOLDER_LIST_SCROLL_THRESHOLD_PX,
    FOLDER_NAME_CHAR_LIMIT,
    MEDIA_LIBRARY_SEARCH_DEBOUNCE_MS,
    REPORT_DATE_RANGE_TABS,
    REPORT_EXPORT_LIMIT,
    REPORT_EXPORT_SEGMENTS,
    REPORTS_CARD_TABS,
    REPORTS_PAGE_SIZE,
    SINGLE_MEDIA_BACK_PATH,
    SINGLE_MEDIA_HOME_PATH,
    SINGLE_MEDIA_NOT_FOUND_STATE,
} from '@features/media-library/constants';
import {
    ContentCount,
    ContentInfo,
    PlayingWhere,
    Playlist,
    PlaylistHistory,
    PlaylistReports,
    ReportDateRange,
    Reports,
    SingleMediaLibraryTabs,
    UiMediaFolder,
} from '@features/media-library/interfaces';

import { catchError, debounceTime, distinctUntilChanged, EMPTY, map, Subscription } from 'rxjs';

@Component({
    selector: 'app-single-media-library',
    standalone: true,
    imports: [
        ButtonComponent,
        ErrorStates,
        Popover,
        ReportDateRangePickerComponent,
        SearchbarComponent,
        Skeleton,
        TableComponent,
        Tabs,
    ],
    providers: [DatePipe],
    templateUrl: './single-media-library.component.html',
    styleUrl: './single-media-library.component.scss',
})
export class SingleMediaLibraryComponent implements OnInit, OnDestroy {
    /** Reads the `:id` route param */
    private route = inject(ActivatedRoute);

    /** Leaves the page from the not-found state */
    private router = inject(Router);

    /** Content endpoints */
    private mediaLibraryService = inject(MediaLibraryService);

    /** Tears down the debounced folder search */
    private destroyRef = inject(DestroyRef);

    /** Formats the date fields of the Content Information card */
    private datePipe = inject(DatePipe);

    /** Saves the exported report file */
    private exportService = inject(ExportService);

    /** Path to the shared SVG sprite */
    public spritePath = 'assets/icons/icons-sprite.svg';

    /** Content Information field rows */
    public readonly contentInfoFields = CONTENT_INFO_FIELDS;

    /** Usage count rows shown below the folder chips */
    public readonly contentInfoCounts = CONTENT_INFO_COUNTS;

    /** Playlist Reports tabs, each carrying its own table columns */
    public readonly reportTabs = REPORTS_CARD_TABS;

    /** Identifier of the content being viewed, taken from the route */
    public contentId = signal<string | null>(null);

    /** The content being viewed, or `null` until it resolves */
    public content = signal<ApiContent | null>(null);

    /** Whether the content request is still in flight */
    public isLoadingContent = signal<boolean>(false);

    /**
     * Set when the content request fails or comes back empty — a deleted, missing or
     * malformed id alike. Covers the page with the fullscreen 404 state.
     */
    public contentNotFound = signal<boolean>(false);

    /** Copy for the not-found `<ntv-error-states>` */
    public readonly notFoundState = SINGLE_MEDIA_NOT_FOUND_STATE;

    /** Page the not-found state's Go Home button opens */
    public readonly homePath = SINGLE_MEDIA_HOME_PATH;

    /** First page of the folders the content belongs to, capped at {@link FOLDER_CHIP_LIMIT} */
    public folders = signal<UiMediaFolder[]>([]);

    /** Total number of folders the content belongs to, read off the first page's meta */
    public folderCount = signal<number>(0);

    /** Whether the folders request is still in flight */
    public isLoadingFolders = signal<boolean>(false);

    /**
     * Folders fetched for the All Folders popover, appended as it scrolls.
     *
     * @remarks
     * Without a search these are the pages after the first, since the chips hold page 1.
     * With one they are the matches from page 1 on.
     */
    public moreFolders = signal<UiMediaFolder[]>([]);

    /** Page of {@link moreFolders} last fetched, 1-indexed */
    private foldersPage = signal<number>(1);

    /** Whether another page of folders is worth asking for */
    public hasMoreFolders = signal<boolean>(false);

    /** Whether a page of {@link moreFolders} is still in flight */
    public isLoadingMoreFolders = signal<boolean>(false);

    /** Whether the last page of folders failed, so the next popover open retries it */
    private folderPageFailed = false;

    /** Search term the popover list was last fetched for, debounced off {@link folderSearch} */
    private appliedFolderSearch = signal<string>('');

    /** The page of folders in flight, cancelled when the search changes under it */
    private folderPageRequest: Subscription | null = null;

    /** Whether the All Folders popover is open, so its list is only measured while shown */
    private isFoldersPopoverOpen = signal<boolean>(false);

    /** Scrollable list inside the All Folders popover */
    private folderList = viewChild<ElementRef<HTMLElement>>('folderList');

    /** Playlists the content sits in, every page fetched so far */
    public playlists = signal<ApiContentPlaylist[]>([]);

    /** Whether the playlists request is still in flight */
    public isLoadingPlaylists = signal<boolean>(false);

    /** Page of playlists last asked for, 1-indexed */
    private playlistsPage = signal<number>(1);

    /** Playlists the content sits in across every page, as the API counts them */
    public playlistsTotal = signal<number>(0);

    /** Screens the content is playing on, every page fetched so far */
    public playingWhere = signal<ApiContentPlayingWhere[]>([]);

    /** Whether the playing-where request is still in flight */
    public isLoadingPlayingWhere = signal<boolean>(false);

    /** Page of playing-where rows last asked for, 1-indexed */
    private playingWherePage = signal<number>(1);

    /** Playing-where rows across every page, as the API counts them */
    public playingWhereTotal = signal<number>(0);

    /** Per-host play reports for the content, every page fetched so far */
    public reports = signal<ApiContentReport[]>([]);

    /** Whether the reports request is still in flight */
    public isLoadingReports = signal<boolean>(false);

    /** Page of reports last asked for, 1-indexed */
    private reportsPage = signal<number>(1);

    /** Per-host play reports across every page, as the API counts them */
    public reportsTotal = signal<number>(0);

    /** Search term typed into the All Folders popover */
    public folderSearch = signal<string>('');

    /** Tab headers passed to `<ntv-tabs>`. Derived from {@link reportTabs}. */
    public readonly tabs = REPORTS_CARD_TABS.map((tab) => ({ label: tab.label }));

    /** Applied reporting window of each dated Playlist Reports tab, keyed by tab id; kept until cleared or the page reloads */
    public appliedDateRanges = signal<Partial<Record<string, ReportDateRange>>>({});

    /** Search term of each Playlist Reports tab, keyed by tab id, trimmed; kept until changed or the page reloads */
    public reportSearches = signal<Partial<Record<string, string>>>({});

    /** Search term of the open tab */
    public reportSearch: Signal<string> = computed(
        () => this.reportSearches()[this.currentReportTab()] ?? '',
    );

    /** Placeholder of the search bar, naming what the open tab searches */
    public reportSearchPlaceholder: Signal<string> = computed(
        () => this.reportTabs[this.activeTab()]?.searchPlaceholder ?? 'Search',
    );

    /** Tabs whose rows have been loaded at least once; the rest load when first opened */
    private loadedReportTabs = new Set<string>();

    /** Reporting window the open tab was last generated for, or null for its default rows */
    public appliedDateRange: Signal<ReportDateRange | null> = computed(
        () => this.appliedDateRanges()[this.currentReportTab()] ?? null,
    );

    /** In-flight page requests of the Playlist Reports tabs, cancelled when the filter changes */
    private reportsRequest?: Subscription;
    private playlistsRequest?: Subscription;
    private playingWhereRequest?: Subscription;

    /** Whether a report export is in flight */
    public isExportingReport = signal<boolean>(false);

    /** Zero-based index of the selected Playlist Reports tab */
    public activeTab = signal<number>(0);

    /** Identifier of the selected Playlist Reports tab */
    public currentReportTab: Signal<string> = computed(
        () => this.reportTabs[this.activeTab()]?.id ?? SingleMediaLibraryTabs.REPORTS,
    );

    /** Label of the selected Playlist Reports tab */
    public currentReportTabLabel: Signal<string> = computed(
        () => this.reportTabs[this.activeTab()]?.label ?? '',
    );

    /** Whether the content renders as a `<video>` rather than an `<img>` */
    public isVideo: Signal<boolean> = computed(() => {
        const fileType = this.content()?.fileType ?? '';
        return fileType.includes('video') || fileType.includes('webm');
    });

    /** Folder chips currently rendered, capped at {@link FOLDER_CHIP_LIMIT} */
    public visibleFolders: Signal<UiMediaFolder[]> = computed(() =>
        this.folders().slice(0, FOLDER_CHIP_LIMIT),
    );

    /** How many folders sit behind the "+N More" chip */
    public hiddenFolderCount: Signal<number> = computed(() =>
        Math.max(this.folderCount() - this.visibleFolders().length, 0),
    );

    /** Whether more folders sit past the first page, which the chips hold */
    private hasFoldersPastChips: Signal<boolean> = computed(() => {
        const loaded = this.folders().length;
        return loaded === FOLDER_CHIP_LIMIT && loaded < this.folderCount();
    });

    /**
     * Folders behind the "+N More" chip — every folder past the first {@link FOLDER_CHIP_LIMIT}.
     *
     * @remarks
     * Grows a page at a time as the popover scrolls. Read off the first page as well, in
     * case the endpoint ignored the limit and sent every folder with it.
     */
    public hiddenFolders: Signal<UiMediaFolder[]> = computed(() =>
        [...this.folders(), ...this.moreFolders()].slice(FOLDER_CHIP_LIMIT),
    );

    /**
     * Folders listed by the All Folders popover.
     *

     */
    public searchedFolders: Signal<UiMediaFolder[]> = computed(() => {
        if (!this.appliedFolderSearch()) return this.hiddenFolders();

        const chipIds = new Set(this.visibleFolders().map((folder) => folder.folderId));
        return this.moreFolders().filter((folder) => !chipIds.has(folder.folderId));
    });

    /** Table columns belonging to the selected Playlist Reports tab */
    public reportTabColumns: Signal<TableColumn[]> = computed(
        () => this.reportTabs[this.activeTab()]?.columns ?? [],
    );

    /** Sprite icon key of the selected Playlist Reports tab, shown by its empty state */
    public reportTabIcon: Signal<string> = computed(
        () => this.reportTabs[this.activeTab()]?.iconKey ?? 'file-excel',
    );

    /** Heading shown in place of the table while the selected tab has no rows */
    public reportTabEmptyTitle: Signal<string> = computed(() => {
        if (this.reportSearch()) return 'No Matching Results';

        return this.reportTabs[this.activeTab()]?.emptyTitle ?? 'No Data Yet';
    });

    /** Copy shown under the empty heading while the selected tab has no rows */
    public reportTabEmptyMessage: Signal<string> = computed(() => {
        const search = this.reportSearch();
        if (search) return `Nothing in ${this.currentReportTabLabel()} matches “${search}”.`;

        return this.reportTabs[this.activeTab()]?.emptyMessage ?? 'No records to show yet';
    });

    /** Whether the open tab is filtered by a reporting window, so it shows the date range picker */
    public showsDateRange: Signal<boolean> = computed(() =>
        REPORT_DATE_RANGE_TABS.includes(this.currentReportTab()),
    );

    /** Whether the open tab is waiting on a reporting window before it has rows to show */
    public needsDateRange: Signal<boolean> = computed(
        () => this.showsDateRange() && !this.appliedDateRange(),
    );

    /** Report rows as the table renders them, built from every page fetched so far */
    public reportRows: Signal<Reports[]> = computed(() =>
        this.reports().map((report, index) => this.toReportRow(report, index)),
    );

    /** History rows as the table renders them. Empty until the history endpoint exists. */
    public readonly historyRows: PlaylistHistory[] = [];

    /** In Playlist rows as the table renders them, built from every page fetched so far */
    public playlistRows: Signal<Playlist[]> = computed(() =>
        this.playlists().map((playlist, index) => this.toPlaylistRow(playlist, index)),
    );

    /** Playing Where rows as the table renders them, built from every page fetched so far */
    public playingWhereRows: Signal<PlayingWhere[]> = computed(() =>
        this.playingWhere().map((entry, index) => this.toPlayingWhereRow(entry, index)),
    );

    /**
     * Rows belonging to the selected Playlist Reports tab.
     *
     */
    public reportTabData: Signal<PlaylistReports[]> = computed(() => {
        switch (this.currentReportTab()) {
            case SingleMediaLibraryTabs.IN_PLAYLIST:
                return this.playlistRows();
            case SingleMediaLibraryTabs.PLAYING_WHERE:
                return this.playingWhereRows();
            case SingleMediaLibraryTabs.HISTORY:
                return this.historyRows;
            case SingleMediaLibraryTabs.REPORTS:
            default:
                return this.reportRows();
        }
    });

    /** Whether Generate Report can run: the open tab has an export, its rows, and its window when it needs one */
    public canExportReport: Signal<boolean> = computed(
        () =>
            !this.needsDateRange() &&
            this.reportTabData().length > 0 &&
            !!REPORT_EXPORT_SEGMENTS[this.currentReportTab()] &&
            !this.isExportingReport(),
    );

    /** Whether the open tab is the one backed by the reports endpoint */
    public isReportsTab: Signal<boolean> = computed(
        () => this.currentReportTab() === SingleMediaLibraryTabs.REPORTS,
    );

    /** Whether the open tab is the one backed by the playlists endpoint */
    public isInPlaylistTab: Signal<boolean> = computed(
        () => this.currentReportTab() === SingleMediaLibraryTabs.IN_PLAYLIST,
    );

    /** Whether the open tab is the one backed by the playing-where endpoint */
    public isPlayingWhereTab: Signal<boolean> = computed(
        () => this.currentReportTab() === SingleMediaLibraryTabs.PLAYING_WHERE,
    );

    /** Whether the open tab is waiting on a page of its own rows */
    public isLoadingTabRows: Signal<boolean> = computed(() => {
        if (this.isReportsTab()) return this.isLoadingReports();
        if (this.isInPlaylistTab()) return this.isLoadingPlaylists();
        if (this.isPlayingWhereTab()) return this.isLoadingPlayingWhere();

        return false;
    });

    /** Whether to hold the open tab on a wait rather than on its empty state */
    public isLoadingFirstRows: Signal<boolean> = computed(
        () => this.isLoadingTabRows() && this.reportTabData().length === 0,
    );

    /** Rows the open tab holds across every page, which the table footer counts against */
    public reportTabTotal: Signal<number> = computed(() => {
        if (this.isReportsTab()) return this.reportsTotal();
        if (this.isInPlaylistTab()) return this.playlistsTotal();
        if (this.isPlayingWhereTab()) return this.playingWhereTotal();

        return this.reportTabData().length;
    });

    /** Whether the open tab has rows past the ones already fetched */
    public canSeeMore: Signal<boolean> = computed(
        () => this.reportTabData().length < this.reportTabTotal(),
    );

    /** Stand-in rows drawn while the first page of reports is still out */
    public readonly reportLoadingRows = Array.from({ length: 5 }, (_, index) => index);

    /**
     * Captures the content id from the route, keeps the All Folders list paging in, and
     * sends its search to the API once typing settles.
     */
    constructor() {
        this.contentId.set(this.route.snapshot.params['id'] ?? null);

        // Re-measure after every render of the list, so one too short to scroll — on
        // opening, or narrowed by a search — still pages in without a scroll event.
        afterRenderEffect(() => {
            this.searchedFolders();
            this.loadMoreFoldersNearEnd();
        });

        toObservable(this.folderSearch)
            .pipe(
                debounceTime(MEDIA_LIBRARY_SEARCH_DEBOUNCE_MS),
                map((term) => term.trim()),
                distinctUntilChanged(),
                takeUntilDestroyed(this.destroyRef),
            )
            .subscribe((term) => this.applyFolderSearch(term));
    }

    /** Seeds the breadcrumb and loads the content; the opening Reports tab waits for a window */
    public ngOnInit(): void {
        MainLayoutStore.setBreadcrumb('Fetching...');
        this.loadContent();
        this.loadFolders();
    }

    /**
     * Drops the breadcrumb owned by this page.
     */
    public ngOnDestroy(): void {
        MainLayoutStore.clearBreadcrumb();
    }

    /**
     * Sends the not-found state's Go Back button to the media library list.
     */
    public onNotFoundGoBack(): void {
        this.router.navigateByUrl(SINGLE_MEDIA_BACK_PATH);
    }

    /**
     * Applies the window picked in the date range picker to the open tab and reloads it.
     *
     * @param dates - The applied range, or null to clear it.
     */
    public onDatesChange(dates: ReportDateRange | null): void {
        if (!dates) {
            this.onDatesCleared();
            return;
        }

        if (this.isSameRange(dates, this.appliedDateRange())) return;

        const tab = this.currentReportTab();
        this.appliedDateRanges.update((ranges) => ({ ...ranges, [tab]: dates }));
        this.reloadReportTab(tab);
    }

    /** Drops the open tab's window and its rows, returning it to the select-a-range prompt */
    public onDatesCleared(): void {
        if (!this.appliedDateRange()) return;

        const tab = this.currentReportTab();
        this.appliedDateRanges.update((ranges) => {
            const next = { ...ranges };
            delete next[tab];
            return next;
        });
        this.reloadReportTab(tab);
    }

    /**
     * Selects a Playlist Reports tab and loads its rows the first time it is opened.
     *
     * @param index - Zero-based index of the tab that was clicked.
     */
    public onTabChange(index: number): void {
        if (index === this.activeTab()) return;

        this.activeTab.set(index);

        const tab = this.currentReportTab();
        if (!this.loadedReportTabs.has(tab)) this.reloadReportTab(tab);
    }

    /**
     * Narrows the open Playlist Reports tab by the typed term and reloads it; other tabs keep their own terms.
     *
     * @param term - The search term, as typed.
     */
    public onReportSearch(term: string): void {
        const search = term.trim();
        if (search === this.reportSearch()) return;

        const tab = this.currentReportTab();
        this.reportSearches.update((searches) => ({ ...searches, [tab]: search }));
        this.reloadReportTab(tab);
    }

    /** Exports the open report tab for its search term and window, when it has one, and saves the file */
    public onExportReport(): void {
        const contentId = this.contentId();
        const range = this.appliedDateRange();
        const segment = REPORT_EXPORT_SEGMENTS[this.currentReportTab()];
        if (!contentId || !segment || this.needsDateRange() || this.isExportingReport()) return;

        const startDate = range ? (this.datePipe.transform(range.start, 'yyyy-MM-dd') ?? '') : '';
        const endDate = range ? (this.datePipe.transform(range.end, 'yyyy-MM-dd') ?? '') : '';
        const tabLabel = this.reportTabs[this.activeTab()]?.label ?? 'Playlist';
        const fileName = range
            ? `${tabLabel} Reports ${startDate} to ${endDate}`
            : `${tabLabel} Reports`;

        this.mediaLibraryService
            .exportContentReport(contentId, segment, {
                page: 1,
                limit: REPORT_EXPORT_LIMIT,
                sortBy: 'createdAt',
                sortOrder: 'DESC',
                filters: {},
                search: this.reportSearch() || undefined,
                startDate: startDate || undefined,
                endDate: endDate || undefined,
                fileName,
            })
            .pipe(
                withLoading(this.isExportingReport),
                catchError(() => EMPTY),
                takeUntilDestroyed(this.destroyRef),
            )
            .subscribe((response) =>
                this.exportService.saveAttachment(response, `${fileName}.xlsx`),
            );
    }

    /**
     * Records the All Folders search as the user types; the API is asked once it settles.
     *
     * @param event - The `input` event raised by the search field.
     */
    public onFolderSearch(event: Event): void {
        this.folderSearch.set((event.target as HTMLInputElement).value);
    }

    /**
     * Starts measuring the All Folders list, which fetches the next page if it is short,
     * and resumes paging that a failed page stopped.
     */
    public onFoldersPopoverShown(): void {
        if (this.folderPageFailed) {
            this.folderPageFailed = false;
            this.hasMoreFolders.set(true);
        }

        this.isFoldersPopoverOpen.set(true);
    }

    /**
     * Fetches the next page of folders once the All Folders list is scrolled near its end.
     */
    public onFolderListScroll(): void {
        this.loadMoreFoldersNearEnd();
    }

    /**
     * Clears the search so the popover reopens on the hidden folders, without waiting out
     * the debounce.
     */
    public onFoldersPopoverHidden(): void {
        this.isFoldersPopoverOpen.set(false);
        this.folderSearch.set('');
        this.applyFolderSearch('');
    }

    /**
     * Reads a Content Information field off the loaded content.
     *
     * @param field - The field descriptor to resolve.
     * @returns The formatted value, or the empty-cell placeholder.
     */
    public resolveValue(field: ContentInfo): string {
        const content = this.content();
        if (!content || !field.key) return '—';

        const value = (content as unknown as Record<string, unknown>)[field.key];
        if (value === null || value === undefined || value === '') return '—';

        if (field.type === 'date') {
            return this.datePipe.transform(value as string, 'MMMM dd, yyyy') ?? '—';
        }

        return String(value);
    }

    /** Fetches the open tab's next page on Show More and adds it under the rows */
    public onSeeMore(): void {
        if (this.isLoadingTabRows() || !this.canSeeMore()) return;

        if (this.isReportsTab()) {
            this.reportsPage.update((page) => page + 1);
            this.loadReports();
            return;
        }

        if (this.isPlayingWhereTab()) {
            this.playingWherePage.update((page) => page + 1);
            this.loadPlayingWhere();
            return;
        }

        this.playlistsPage.update((page) => page + 1);
        this.loadPlaylists();
    }

    /**
     * Reads a usage count off the assignment counts of the loaded content.
     *
     * @param count - The count descriptor to resolve.
     * @returns The number of records the content is assigned to, or `0`.
     */
    public resolveCount(count: ContentCount): number {
        return this.content()?.assignmentCount?.[count.key] ?? 0;
    }

    /**
     * Shortens a folder name for its chip; the chip's `title` still carries the full name.
     *
     * @param name - The folder name.
     * @returns The first {@link FOLDER_NAME_CHAR_LIMIT} characters, with `...` when cut.
     */
    public truncateFolderName(name: string): string {
        return truncateText(name, FOLDER_NAME_CHAR_LIMIT);
    }

    /** ============================ Folder List ============================ */

    /**
     * Fetches the next page of folders when the All Folders list is open and scrolled
     * within {@link FOLDER_LIST_SCROLL_THRESHOLD_PX} of its end — or too short to scroll.
     */
    private loadMoreFoldersNearEnd(): void {
        const list = this.folderList()?.nativeElement;
        if (!list || !this.isFoldersPopoverOpen()) return;
        if (!this.hasMoreFolders() || this.isLoadingMoreFolders()) return;

        const remaining = list.scrollHeight - list.scrollTop - list.clientHeight;
        if (remaining <= FOLDER_LIST_SCROLL_THRESHOLD_PX) this.loadMoreFolders();
    }

    /**
     * Restarts the All Folders list for a new search term.
     *
     * @param term - The trimmed search term, or `''` to list the hidden folders again.
     *
     */
    private applyFolderSearch(term: string): void {
        if (term === this.appliedFolderSearch()) return;

        this.folderPageRequest?.unsubscribe();
        this.folderPageFailed = false;
        this.appliedFolderSearch.set(term);
        this.moreFolders.set([]);
        this.foldersPage.set(term ? 0 : 1);
        this.hasMoreFolders.set(term ? true : this.hasFoldersPastChips());
    }

    /** ========================== Report Filter ========================== */

    /**
     * Drops a tab's rows and fetches its first page again, unless it is a dated tab with no window yet.
     *
     * @param tab - Identifier of the Playlist Reports tab to reload.
     */
    private reloadReportTab(tab: string): void {
        this.loadedReportTabs.add(tab);
        const canLoad = !REPORT_DATE_RANGE_TABS.includes(tab) || !!this.appliedDateRanges()[tab];

        switch (tab) {
            case SingleMediaLibraryTabs.REPORTS:
                this.reportsRequest?.unsubscribe();
                this.reports.set([]);
                this.reportsPage.set(1);
                if (canLoad) this.loadReports();
                return;
            case SingleMediaLibraryTabs.IN_PLAYLIST:
                this.playlistsRequest?.unsubscribe();
                this.playlists.set([]);
                this.playlistsPage.set(1);
                if (canLoad) this.loadPlaylists();
                return;
            case SingleMediaLibraryTabs.PLAYING_WHERE:
                this.playingWhereRequest?.unsubscribe();
                this.playingWhere.set([]);
                this.playingWherePage.set(1);
                if (canLoad) this.loadPlayingWhere();
                return;
        }
    }

    /**
     * Reads a tab's search term and applied window as the query its endpoint takes.
     *
     * @param tab - Identifier of the Playlist Reports tab being fetched.
     * @returns `search`, plus `startDate` and `endDate` as `yyyy-MM-dd` when the tab has a window.
     */
    private reportFilterParams(tab: string): ContentReportQueryParams {
        const search = this.reportSearches()[tab] || undefined;
        const range = this.appliedDateRanges()[tab];
        if (!range) return { search };

        return {
            search,
            startDate: this.datePipe.transform(range.start, 'yyyy-MM-dd') ?? undefined,
            endDate: this.datePipe.transform(range.end, 'yyyy-MM-dd') ?? undefined,
        };
    }

    /**
     * Compares two reporting windows by calendar day.
     *
     * @param a - The first window.
     * @param b - The second window, or null.
     * @returns Whether both cover the same start and end day.
     */
    private isSameRange(a: ReportDateRange, b: ReportDateRange | null): boolean {
        if (!b) return false;

        return (
            a.start.toDateString() === b.start.toDateString() &&
            a.end.toDateString() === b.end.toDateString()
        );
    }

    /** ============================= API Calls ============================= */

    /**
     * Fetches the first {@link FOLDER_CHIP_LIMIT} folders the content belongs to, along
     * with the total the "+N More" chip counts the rest from.
     */
    private loadFolders(): void {
        const contentId = this.contentId();
        if (!contentId) return;

        this.mediaLibraryService
            .getContentFoldersPage(contentId, { page: 1, limit: FOLDER_CHIP_LIMIT })
            .pipe(
                withLoading(this.isLoadingFolders),
                catchError(() => {
                    return EMPTY;
                }),
            )
            .subscribe((response) => {
                const folders = response.data ?? [];
                const total = response.meta?.pagination?.totalCount ?? folders.length;

                this.folders.set(folders.map((folder) => this.mapFolder(folder)));
                this.folderCount.set(total);
                this.hasMoreFolders.set(this.hasFoldersPastChips());
            });
    }

    /**
     * Fetches the page of folders after {@link foldersPage}, matching the applied search,
     * and adds it under the ones already listed by the All Folders popover.
     *
     */
    private loadMoreFolders(): void {
        const contentId = this.contentId();
        if (!contentId) return;

        const search = this.appliedFolderSearch();
        const page = this.foldersPage() + 1;

        this.folderPageRequest = this.mediaLibraryService
            .getContentFoldersPage(contentId, {
                page,
                limit: FOLDER_CHIP_LIMIT,
                search: search || undefined,
            })
            .pipe(
                withLoading(this.isLoadingMoreFolders),
                catchError(() => {
                    this.hasMoreFolders.set(false);
                    this.folderPageFailed = true;
                    return EMPTY;
                }),
            )
            .subscribe((response) => {
                const rows = response.data ?? [];
                const total = response.meta?.pagination?.totalCount ?? rows.length;

                this.foldersPage.set(page);
                this.moreFolders.update((current) => [
                    ...current,
                    ...rows.map((folder) => this.mapFolder(folder)),
                ]);
                // `total` counts the matches while searching, so one check serves both lists.
                this.hasMoreFolders.set(
                    rows.length === FOLDER_CHIP_LIMIT && page * FOLDER_CHIP_LIMIT < total,
                );
            });
    }

    /**
     * Fetches the page of playlists named by {@link playlistsPage}.
     *
     * @remarks
     * Paged and recovered from the same way {@link loadReports} is — see the note
     * there for why a failed page is handed back rather than stepped over.
     */
    private loadPlaylists(): void {
        const contentId = this.contentId();
        if (!contentId) return;

        const page = this.playlistsPage();

        this.playlistsRequest = this.mediaLibraryService
            .getContentPlaylists(contentId, {
                page,
                limit: REPORTS_PAGE_SIZE,
                ...this.reportFilterParams(SingleMediaLibraryTabs.IN_PLAYLIST),
            })
            .pipe(
                withLoading(this.isLoadingPlaylists),
                catchError(() => {
                    if (page > 1) this.playlistsPage.set(page - 1);
                    return EMPTY;
                }),
            )
            .subscribe((response) => {
                const rows = response?.data ?? [];

                this.playlists.update((current) => (page === 1 ? rows : [...current, ...rows]));
                this.playlistsTotal.set(
                    response?.meta?.pagination?.totalCount ?? this.playlists().length,
                );
            });
    }

    /**
     * Fetches the page of playing-where rows named by {@link playingWherePage}.
     *
     */
    private loadPlayingWhere(): void {
        const contentId = this.contentId();
        if (!contentId) return;

        const page = this.playingWherePage();

        this.playingWhereRequest = this.mediaLibraryService
            .getContentPlayingWhere(contentId, {
                page,
                limit: REPORTS_PAGE_SIZE,
                ...this.reportFilterParams(SingleMediaLibraryTabs.PLAYING_WHERE),
            })
            .pipe(
                withLoading(this.isLoadingPlayingWhere),
                catchError(() => {
                    if (page > 1) this.playingWherePage.set(page - 1);
                    return EMPTY;
                }),
            )
            .subscribe((response) => {
                const rows = response.data ?? [];

                this.playingWhere.update((current) => (page === 1 ? rows : [...current, ...rows]));
                this.playingWhereTotal.set(
                    response.meta?.pagination?.totalCount ?? this.playingWhere().length,
                );
            });
    }

    /**
     * Fetches the page of per-host play reports named by {@link reportsPage}.
     *
     * @remarks
     * Appends rather than replaces, so `See More` grows the table instead of paging
     * it — the first page is the only one that starts from an empty list, and it is
     * the only one asked for with `reportsPage` at `1`.
     *
     * A failure leaves the rows already on screen alone and hands the page number
     * back, so `See More` stays put and a second press retries the page that failed.
     * A first page that fails leaves the card on its empty state, which is what the
     * folders and content reads on this page do with their own failures.
     */
    private loadReports(): void {
        const contentId = this.contentId();
        if (!contentId) return;

        const page = this.reportsPage();

        this.reportsRequest = this.mediaLibraryService
            .getContentReports(contentId, {
                page,
                limit: REPORTS_PAGE_SIZE,
                ...this.reportFilterParams(SingleMediaLibraryTabs.REPORTS),
            })
            .pipe(
                withLoading(this.isLoadingReports),
                catchError(() => {
                    // Give the page back, so pressing `See More` again asks for the
                    // one that failed rather than stepping over it.
                    if (page > 1) this.reportsPage.set(page - 1);
                    return EMPTY;
                }),
            )
            .subscribe((response) => {
                const rows = response?.data ?? [];

                this.reports.update((current) => (page === 1 ? rows : [...current, ...rows]));
                this.reportsTotal.set(
                    response?.meta?.pagination?.totalCount ?? this.reports().length,
                );
            });
    }

    /**
     * Maps a report from the API shape to the row the table renders.
     *
     * @param report - The report as the endpoint returns it.
     * @param index - Its position across every page fetched so far.
     * @returns The row, with an id of its own and its dates formatted.
     *
     * @remarks
     * The endpoint sends no id and nothing on the row is unique — one host can play
     * the same content from two playlists, over two different date ranges — so the
     * position is what the row is keyed by. Both dates are nullable, and a report
     * that has not been given a range prints the card's empty-cell dash rather than
     * the word `null`.
     */
    private toReportRow(report: ApiContentReport, index: number): Reports {
        return {
            id: String(index),
            hostName: report.hostName,
            playlist: report.playlist,
            totalPlay: report.totalPlay,
            totalDuration: this.formatReportDuration(report.totalDuration),
            startDate: this.formatReportDate(report.startDate),
            endDate: this.formatReportDate(report.endDate),
        };
    }

    /**
     * Maps a playlist from the API shape to the row the table renders.
     *
     * @param playlist - The playlist as the endpoint returns it.
     * @param index - Position of the playlist in the rows fetched so far.
     * @returns The row the In Playlist table renders.
     *
     * @remarks
     * The endpoint sends no id and a name is not unique across businesses, so the
     * position is what the row is keyed by — the same call {@link toReportRow} makes.
     */
    private toPlaylistRow(playlist: ApiContentPlaylist, index: number): Playlist {
        return {
            playlistId: String(index),
            playlistName: playlist.playlistName,
            businessName: playlist.businessName,
        };
    }

    /**
     * Maps a playing-where entry from the API shape to the row the table renders.
     *
     * @param entry - The entry as the endpoint returns it.
     * @param index - Position of the entry in the rows fetched so far.
     * @returns The row the Playing Where table renders.
     *
     * @remarks
     * The endpoint sends no id, so the position is what the row is keyed by — the same
     * call {@link toReportRow} makes.
     */
    private toPlayingWhereRow(entry: ApiContentPlayingWhere, index: number): PlayingWhere {
        return {
            id: String(index),
            licenseAlias: entry.licenseAlias || '—',
            hostName: entry.hostName || '—',
            screenName: entry.screenName || '—',
        };
    }

    /**
     * Formats a report's date the way the Content Information card formats its own.
     *
     * @param value - The date as the endpoint returns it, or `null`.
     * @returns The formatted date, or the empty-cell placeholder.
     */
    private formatReportDate(value: string | null): string {
        if (!value) return '—';

        return this.datePipe.transform(value, 'MMMM dd, yyyy') ?? '—';
    }

    /**
     * Formats a duration in seconds as `0h 0m 0s`.
     *
     * @param seconds - The duration in seconds.
     * @returns The formatted duration.
     */
    private formatReportDuration(seconds: number): string {
        const total = Math.max(Math.round(seconds || 0), 0);
        const hours = Math.floor(total / 3600);
        const minutes = Math.floor((total % 3600) / 60);

        return `${hours}h ${minutes}m ${total % 60}s`;
    }

    /**
     * Maps a folder from the API shape to the shape the folder chips render.
     *
     * @param folder - The folder as returned by the content-folders endpoint.
     * @returns The folder in its UI shape.
     */
    private mapFolder(folder: ApiContentFolder): UiMediaFolder {
        return {
            folderId: folder.folderId,
            name: folder.folderName,
            dateCreated: folder.createdAt,
            dateModified: folder.updatedAt,
        };
    }

    /**
     * Fetches the content behind the route param and names the breadcrumb after it.
     *
     * @remarks
     * Any failure, or a response without content, flips the page to the 404 state —
     * the API answers a deleted and a never-existing id alike.
     */
    private loadContent(): void {
        const contentId = this.contentId();
        if (!contentId) return;

        this.mediaLibraryService
            .getContentById(contentId)
            .pipe(
                withLoading(this.isLoadingContent),
                catchError(() => {
                    this.showNotFound();
                    return EMPTY;
                }),
            )
            .subscribe((response) => {
                if (!response?.data) {
                    this.showNotFound();
                    return;
                }

                this.content.set(response.data);
                // The title is what the library lists the content under; the file name
                // is whatever it was uploaded as, hashed prefix and all.
                MainLayoutStore.setBreadcrumb(
                    response.data.title || response.data.fileName || contentId,
                );
            });
    }

    /**
     * Swaps the page for the 404 state and drops the "Fetching..." breadcrumb.
     */
    private showNotFound(): void {
        MainLayoutStore.clearBreadcrumb();
        this.contentNotFound.set(true);
    }
}
