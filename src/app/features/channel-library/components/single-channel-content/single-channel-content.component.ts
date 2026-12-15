/** Angular Imports */
import { DatePipe } from '@angular/common';
import {
    ChangeDetectionStrategy,
    Component,
    computed,
    DestroyRef,
    inject,
    OnDestroy,
    OnInit,
    Signal,
    signal,
} from '@angular/core';
import { rxResource, takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ActivatedRoute, Router } from '@angular/router';
import { catchError, EMPTY, map, of } from 'rxjs';

/** Third Party Imports */
import { Skeleton, Tabs } from '@ntv360/component-pantry';

/** Core Imports */
import {
    ApiContentChannel,
    ChannelApiContent,
    ChannelContentReportParams,
    ChannelLibraryService,
    ChannelService,
    ExportService,
} from '@core';

/** Shared Imports */
import {
    ButtonComponent,
    ChannelGalleryComponent,
    ChannelGallerySourceItem,
    ReportDateRangePickerComponent,
    SearchbarComponent,
    TableColumn,
    TableComponent,
} from '@shared';
import { SVG_ICONS } from '@shared/constants';
import { UIChannelLibraryItem } from '@shared/interfaces';
import { formatDateOnly, getContentType, toMediaThumbnailUrl, withLoading } from '@shared/utils';

/**
 * Cross-Feature Imports — In Channel cards resolve their genre tag colors the same way the
 * Channels list does, off the same API-provided `GenreObject[]`.
 */
import { GenreObject } from '@features/channels/components/channel/channels-list/channels-list.interfaces';
import { resolveGenreTagStyle } from '@features/channels/components/channel/channels-list/channels-list.utils';

/** Layout Imports */
import { MainLayoutStore, SubNavbarService } from '@layouts/main-layout';

/** Local Imports */
import { toReportRows } from '../../channel-library.utils';
import {
    CHANNEL_REPORTS_TABS,
    DEFAULT_GALLERY_COLUMNS,
    DUMMY_CONTENT_COUNTS,
    DUMMY_MEDIA_ITEMS,
    DUMMY_UPLOADED_BY,
    EMPTY_CONTENT_COUNTS,
    IN_CHANNEL_CATEGORY_COLORS,
    IN_CHANNEL_DEFAULT_CATEGORY_COLORS,
    USE_DUMMY_DATA,
} from '../../constants';
import { ChannelReportTab, ChannelReportView, ContentCount } from '../../interfaces';

@Component({
    selector: 'app-single-channel-content',
    imports: [
        ButtonComponent,
        ChannelGalleryComponent,
        DatePipe,
        ReportDateRangePickerComponent,
        SearchbarComponent,
        Skeleton,
        TableComponent,
        Tabs,
    ],
    templateUrl: './single-channel-content.component.html',
    styleUrl: './single-channel-content.component.scss',
    changeDetection: ChangeDetectionStrategy.OnPush,
})
export class SingleChannelContentComponent implements OnInit, OnDestroy {
    /** Channel library BFF client — single content fetch */
    private channelLibraryService = inject(ChannelLibraryService);

    /** Fetches the API's genre catalogue so In Channel cards can color their genre tags */
    private channelService = inject(ChannelService);

    /** Provides the `:id` route param */
    private route = inject(ActivatedRoute);

    /** Router used to open a channel's own page from an In Channel card */
    private router = inject(Router);

    /** Cleans up subscriptions on destroy */
    private destroyRef = inject(DestroyRef);

    /** Controls the sub-navbar right slot — used here to suppress the default date */
    private subNavbarService = inject(SubNavbarService);

    /** Saves the downloaded report file */
    private exportService = inject(ExportService);

    /** Icon sprite lookup */
    public icons = SVG_ICONS;

    /** Path to the shared SVG icon sprite */
    public spritePath = 'assets/icons/icons-sprite.svg';

    /** Content id, extracted from the route param */
    public contentId = signal<string | null>(null);

    /** The loaded content item, or null before it resolves */
    public content = signal<ChannelApiContent | null>(null);

    /** Whether the content detail request is in flight */
    public isLoading = signal<boolean>(false);

    /** Uploader display name */
    public uploadedBy = signal<string>('—');

    /** Usage counts shown in the Content Information card */
    public counts = signal<ContentCount[]>(EMPTY_CONTENT_COUNTS);

    /** Reporting window applied in the date range picker, or null when the picker is empty */
    public selectedDateRange = signal<{ start: Date; end: Date } | null>(null);

    /** Whether a complete reporting window is applied, which loads the Reports tab */
    public hasReportRange: Signal<boolean> = computed(() => this.selectedDateRange() !== null);

    /** Search term of each Channel Reports tab, keyed by tab id, trimmed */
    public reportSearches = signal<Partial<Record<string, string>>>({});

    /** Search term of the open tab */
    public reportSearch: Signal<string> = computed(
        () => this.reportSearches()[this.activeReportTab()?.id ?? ''] ?? '',
    );

    /** Placeholder of the search bar, naming what the open tab searches */
    public reportSearchPlaceholder: Signal<string> = computed(
        () => this.activeReportTab()?.searchPlaceholder ?? 'Search',
    );

    /** Search term of the table tab, which the report request sends */
    private reportsTabSearch: Signal<string> = computed(() => this.searchOfView('table'));

    /** Search term of the cards tab, which narrows the In Channel cards */
    private inChannelSearch: Signal<string> = computed(() => this.searchOfView('cards'));

    /** The query the Reports tab loads with: the applied window and search, or null until a window is applied */
    private reportRequest: Signal<ChannelContentReportParams | null> = computed(() => {
        const range = this.selectedDateRange();
        if (!range) return null;

        return {
            startDate: formatDateOnly(range.start),
            endDate: formatDateOnly(range.end),
            search: this.reportsTabSearch() || undefined,
        };
    });

    /** Whether a report download is in flight */
    public isExportingReport = signal<boolean>(false);

    /** Whether the report request is in flight */
    public readonly isReportLoading: Signal<boolean> = computed(() =>
        this.reportResource.isLoading(),
    );

    /** Whether the report request failed */
    public readonly hasReportError: Signal<boolean> = computed(
        () => this.reportResource.status() === 'error',
    );

    /** Channel Reports tabs */
    public reportTabs = CHANNEL_REPORTS_TABS;

    /** Zero-based index of the currently selected Channel Reports tab */
    public currentReportTab = signal<number>(0);

    /** The active Channel Reports tab config */
    private activeReportTab: Signal<ChannelReportTab | undefined> = computed(
        () => this.reportTabs[this.currentReportTab()],
    );

    /** Table columns for the active report tab */
    public reportColumns: Signal<TableColumn[]> = computed(
        () => this.activeReportTab()?.columns ?? [],
    );

    /** Table rows for the Reports tab, from the last generated report */
    public reportData: Signal<Record<string, string>[]> = computed(() =>
        this.reportResource.hasValue() ? toReportRows(this.reportResource.value()) : [],
    );

    /** How the active report tab renders its body — a table or a channel card grid */
    public reportView: Signal<ChannelReportView> = computed(
        () => this.activeReportTab()?.view ?? 'table',
    );

    /** Whether the active tab is filtered by a reporting window, so it shows the date range picker */
    public showsDateRange: Signal<boolean> = computed(() => this.reportView() === 'table');

    /** Whether Generate Report can download: the Reports tab is loaded with rows and nothing is in flight */
    public canExportReport: Signal<boolean> = computed(
        () =>
            this.showsDateRange() &&
            this.hasReportRange() &&
            this.reportData().length > 0 &&
            !this.isReportLoading() &&
            !this.isExportingReport(),
    );

    /** Heading of the Reports tab's empty state once a window is applied and nothing came back */
    public reportEmptyTitle: Signal<string> = computed(() =>
        this.reportsTabSearch() ? 'No Matching Results' : 'No Reports Data Yet',
    );

    /** Copy under {@link reportEmptyTitle} */
    public reportEmptyMessage: Signal<string> = computed(() => {
        const search = this.reportsTabSearch();
        return search
            ? `Nothing in Reports matches “${search}”.`
            : 'There’s no reports data available for this content yet.';
    });

    /** Genre catalogue fetched from the API, keyed by name for {@link inChannelCards}'s tag colors */
    public genres = signal<GenreObject[]>([]);

    /** Channels this content sits in, from `GET /api/channel-library/{id}/channels` */
    public contentChannels = signal<ApiContentChannel[]>([]);

    /** Whether the In Channel request is in flight */
    public isInChannelLoading = signal<boolean>(false);

    /**
     * {@link contentChannels} as gallery tiles on the In Channel tab. Each card's genre tag is
     * colored from {@link genres} — the same API `GenreObject[]` the Channels list colors its own
     * genre chips from. A genre the API has no colors for falls back to the design palette.
     */
    public inChannelCards: Signal<ChannelGallerySourceItem[]> = computed(() => {
        const genreObjects = this.genres();
        const search = this.inChannelSearch().toLowerCase();
        return this.contentChannels()
            .filter((channel) => !search || channel.channelName.toLowerCase().includes(search))
            .map((channel) => this.mapInChannelCard(channel, genreObjects));
    });

    /**
     * Columns in the In Channel grid.
     *
     * @remarks Flat 9 across breakpoints, matching the Channel Library gallery, which also holds
     * one column count at every width.
     */
    public readonly inChannelColumns = DEFAULT_GALLERY_COLUMNS;

    /**
     * Tile width in the In Channel grid — the Channel Card width in Figma.
     *
     * @remarks The card resizes to Fill in the design, so this is a ceiling rather than a fixed
     * width: the pantry applies it as `max-width`, leaving the tile to stretch to its `1fr` track
     * and only cap once a track is wider than the design.
     */
    public readonly inChannelTileWidth = '186.67px';

    ngOnInit(): void {
        this.contentId.set(this.route.snapshot.params['id'] ?? null);
        MainLayoutStore.setBreadcrumb('Fetching...');
        this.subNavbarService.setHideDate(true);
        this.loadContent();
        this.loadContentChannels();
        this.loadGenres();
    }

    ngOnDestroy(): void {
        MainLayoutStore.clearBreadcrumb();
        this.subNavbarService.setHideDate(false);
    }

    /**
     * @public
     * @description Whether the loaded content is a video (drives the preview element).
     * @returns True when the content is a video.
     */
    public getContentTypeIsVideo(): boolean {
        const item = this.content();
        return !!item && getContentType(item.fileType) === 'video';
    }

    /** Longest filename shown in the Content Information card before it is cut with an ellipsis */
    private readonly fileNameMaxLength = 30;

    /** Filename for the Content Information card, cut to {@link fileNameMaxLength} characters */
    public fileNameLabel: Signal<string> = computed(() => {
        const name = this.content()?.title;
        if (!name) return '—';
        return name.length > this.fileNameMaxLength
            ? `${name.slice(0, this.fileNameMaxLength)}…`
            : name;
    });

    /**
     * @public
     * @description Human-readable file type label, e.g. `Video (mp4)`.
     * @returns The formatted filetype string.
     */
    public fileTypeLabel(): string {
        const item = this.content();
        if (!item) return '—';
        const kind = getContentType(item.fileType) === 'video' ? 'Video' : 'Image';
        const ext = item.fileName.split('.').pop()?.toLowerCase() ?? '';
        return ext ? `${kind} (${ext})` : kind;
    }

    /**
     * @public
     * @description Selects a Channel Reports tab.
     * @param index - Zero-based index of the tab to activate.
     */
    public setReportTab(index: number): void {
        this.currentReportTab.set(index);
    }

    /**
     * Applies the window picked in the date range picker, which loads the Reports tab for it; applying the same window again retries it.
     *
     * @param dates - The applied range, or null when cleared.
     */
    public onDatesChange(dates: { start: Date; end: Date } | null): void {
        this.selectedDateRange.set(dates);
    }

    /** Drops the reporting window when the picker's own clear button empties it */
    public onDatesCleared(): void {
        this.onDatesChange(null);
    }

    /**
     * Narrows the open tab by the typed term; the other tab keeps its own.
     *
     * @param term - The search term, as typed.
     */
    public onReportSearch(term: string): void {
        const tab = this.activeReportTab()?.id;
        if (!tab) return;

        this.reportSearches.update((searches) => ({ ...searches, [tab]: term.trim() }));
    }

    /**
     * Reads the search term of the tab that renders as the given view.
     *
     * @param view - The tab's view: `table` for Reports, `cards` for In Channel.
     * @returns The tab's trimmed search term, or `''`.
     */
    private searchOfView(view: ChannelReportView): string {
        const tab = this.reportTabs.find((reportTab) => reportTab.view === view);
        return tab ? (this.reportSearches()[tab.id] ?? '') : '';
    }

    /** Opens the clicked In Channel card's own channel page.
     * @param item - The card that was clicked.
     */
    public onChannelCardClick(item: { id?: string | number }): void {
        const channelId = String(item?.id ?? '');
        if (!channelId) return;

        this.router.navigate(['/channels', channelId]);
    }

    /** Downloads the Reports tab for its applied window and search term, and saves the file */
    public exportReport(): void {
        const id = this.contentId();
        const request = this.reportRequest();
        if (!id || !request || !this.canExportReport()) return;

        const fileName = `Channel Reports ${request.startDate} to ${request.endDate}`;

        this.channelLibraryService
            .exportContentReport(id, { ...request, fileName })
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
     * @private
     * @description Loads the content item by route id, or a dummy item while {@link USE_DUMMY_DATA} is on.
     */
    private loadContent(): void {
        const id = this.contentId();
        if (!id) return;

        if (USE_DUMMY_DATA) {
            const dummy = DUMMY_MEDIA_ITEMS.find((item) => item.id === id) ?? DUMMY_MEDIA_ITEMS[0];
            this.content.set(this.mapDummyItem(dummy));
            this.uploadedBy.set(DUMMY_UPLOADED_BY);
            this.counts.set(DUMMY_CONTENT_COUNTS);
            MainLayoutStore.setBreadcrumb(dummy.title);
            return;
        }

        this.channelLibraryService
            .getContentById(id)
            .pipe(
                withLoading(this.isLoading),
                catchError(() => {
                    MainLayoutStore.setBreadcrumb(id);
                    return EMPTY;
                }),
                takeUntilDestroyed(this.destroyRef),
            )
            .subscribe((res) => {
                this.content.set(res.data);
                this.uploadedBy.set(res.data.ownerName || '—');
                MainLayoutStore.setBreadcrumb(res.data.fileName);
            });
    }

    /**
     * @private
     * @description Fetches the channels this content sits in, feeding {@link inChannelCards}.
     */
    private loadContentChannels(): void {
        const id = this.contentId();
        if (!id) return;

        this.channelLibraryService
            .getContentsInChannels(id)
            .pipe(
                withLoading(this.isInChannelLoading),
                catchError(() => of([])),
                takeUntilDestroyed(this.destroyRef),
            )
            .subscribe((channels) => this.contentChannels.set(channels));
    }

    /**
     * @private
     * @description Maps an API channel to an In Channel gallery tile with its first genre as the
     * cover tag.
     * @param channel - The channel record from the API.
     * @param genreObjects - The API genre catalogue used for tag colors.
     * @returns A tile ready for `app-channel-gallery`.
     */
    private mapInChannelCard(
        channel: ApiContentChannel,
        genreObjects: GenreObject[],
    ): ChannelGallerySourceItem {
        const firstGenreId = channel.genreIds?.[0];
        const genreById = firstGenreId
            ? genreObjects.find((g) => g.genreId === firstGenreId)
            : undefined;
        const genre = genreById?.genreName ?? channel.genreNames?.split(',')[0]?.trim() ?? '';

        const apiGenre =
            genreById ??
            genreObjects.find((g) => g.genreName.toLowerCase() === genre.toLowerCase());
        const style =
            apiGenre?.bgColor && apiGenre.textColor
                ? resolveGenreTagStyle(apiGenre.genreName, genreObjects)
                : null;
        const palette = IN_CHANNEL_CATEGORY_COLORS[genre] ?? IN_CHANNEL_DEFAULT_CATEGORY_COLORS;

        return {
            id: channel.channelId,
            name: channel.channelName,
            type: 'image',
            thumbnail: toMediaThumbnailUrl(channel.thumbnailUrl ?? ''),
            metadata: { genre },
            showThumbnailInfoTag: false,
            showGenreTag: !!genre,
            genreTagText: genre,
            genreTagBackgroundColor: style?.['backgroundColor'] ?? palette.bg,
            genreTagTextColor: style?.['color'] ?? palette.text,
        };
    }

    /**
     * @private
     * @description Loads the API's genre catalogue so {@link inChannelCards} can color each card's
     * genre tag from its real `bgColor`/`textColor` instead of a hardcoded palette.
     */
    private loadGenres(): void {
        this.channelService
            .getGenres()
            .pipe(
                map((response) => {
                    const res = response as { data?: GenreObject[] };
                    return res.data ?? (Array.isArray(response) ? (response as GenreObject[]) : []);
                }),
                catchError(() => of([])),
                takeUntilDestroyed(this.destroyRef),
            )
            .subscribe((genres) => this.genres.set(genres));
    }

    /**
     * @private
     * @description Synthesizes an {@link ChannelApiContent} from a dummy gallery item for the detail view.
     * @param item - The dummy gallery item.
     * @returns A content record shaped like the API response.
     */
    private mapDummyItem(item: UIChannelLibraryItem): ChannelApiContent {
        const isVideo = item.mediaType === 'video';
        return {
            contentId: item.id,
            title: item.title,
            fileName: `${item.title}.${isVideo ? 'mp4' : 'jpg'}`,
            fileType: isVideo ? 'video/mp4' : 'image/jpeg',
            fileSize: 0,
            url: item.thumbnailUrl,
            thumbnail: item.thumbnailUrl,
            duration: item.duration,
            isConverted: item.isConverted ?? true,
            createdAt: '2025-09-25T00:00:00Z',
        };
    }

    /** The Channel Reports rows, from `GET /api/channel-library/{id}/reports`; idle until a window is applied */
    private reportResource = rxResource({
        params: () => {
            const id = this.contentId();
            const request = this.reportRequest();
            return id && request ? { id, ...request } : undefined;
        },
        stream: ({ params: { id, ...window } }) =>
            this.channelLibraryService.getContentReports(id, window),
        defaultValue: [],
    });
}
