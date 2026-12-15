/** Angular Imports */
import {
    Component,
    computed,
    effect,
    ElementRef,
    inject,
    input,
    linkedSignal,
    signal,
    viewChild,
} from '@angular/core';
import { rxResource } from '@angular/core/rxjs-interop';
import { RouterLink } from '@angular/router';
import { catchError, forkJoin, map, Observable, of, switchMap } from 'rxjs';

/** Core imports */
import {
    ApiBlock,
    ApiBlockContent,
    BlocksService,
    ChannelService,
    FilestackUploadService,
    LicensesService,
    PlaylistsService,
    TemplatesService,
    TemplateZonesService,
} from '@core';
import { ApiTemplateZone } from '@core/services/template-zones/template-zones.interface';

/** Component imports */
import {
    Button,
    Card,
    Playlist,
    ScreenTemplate,
    Skeleton,
    ThumbnailItem,
    ThumbnailItemComponent,
    ToggleButton,
    ZoneData,
} from '@ntv360/component-pantry';

/** Local Imports */
import { mapChannelContentRowToUi } from '@features/channels/components/channel/tabs/channel/components/single-channel/single-channel.utils';
import { toChannelContentRows } from '@features/channels/components/channel/tabs/collections/collections.utils';
import {
    CHANNEL_PREVIEW_LIMIT,
    LICENSE_CONTENT_ALL_PLAYLISTS,
    LICENSE_CONTENT_CANVAS_HEIGHT,
    LICENSE_CONTENT_CANVAS_WIDTH,
    PLAYLIST_CARD_GAP,
    PLAYLIST_CARD_MIN_WIDTH,
    PLAYLIST_CONTENT_PAGE_SIZE,
    PLAYLIST_CONTENT_SEARCH_DEBOUNCE_MS,
    PLAYLIST_GRID_MAX_COLUMNS,
    PLAYLIST_GRID_MIN_COLUMNS,
} from '@features/licenses/constants';
import {
    UiLicensePlaylistBucket,
    UiLicensePlaylistPage,
    UiZoneLabel,
} from '@features/licenses/interfaces';
import { ContentPreviewModalComponent, DemoScreenSetupModalComponent } from '@features/licenses/ui';
import { buildZoneIds, zoneKeyOf } from '@features/licenses/utils/zone-map.util';
import {
    PLAYLIST_CONTENT_TYPE_FILTER_ID,
    PLAYLIST_FILTERS_GROUP,
} from '@features/playlists/constants';
import type {
    UiPlaylistBlockCard,
    UiPlaylistBlockDetails,
    UiPlaylistCard,
    UiPlaylistGridCell,
    UiPlaylistSingleCard,
} from '@features/playlists/interfaces';
import {
    buildPlaylistGridCells,
    isBlockPlaylistContent,
    mapPlaylistContentsToCards,
} from '@features/playlists/utils/playlist-card.util';
import {
    getScheduleTone,
    SCHEDULE_TONE_COLORS,
} from '@features/playlists/utils/schedule-status.util';
import { BaseQueryParams, FilterOption, ICONS_SPRITE_PATH } from '@shared';
import {
    BlockCardColor,
    BlockCardComponent,
    DonutBreakdownComponent,
    DonutBreakdownItem,
    FilterDropdownComponent,
    MediaDetailsModalComponent,
    PaginationInfoComponent,
    SearchbarComponent,
} from '@shared/components';
import { SVG_ICONS } from '@shared/constants';
import { formatShortDuration, getFileTypes } from '@shared/utils';

@Component({
    selector: 'app-license-content',
    imports: [
        BlockCardComponent,
        Button,
        Card,
        ContentPreviewModalComponent,
        DemoScreenSetupModalComponent,
        DonutBreakdownComponent,
        FilterDropdownComponent,
        MediaDetailsModalComponent,
        PaginationInfoComponent,
        RouterLink,
        SearchbarComponent,
        ScreenTemplate,
        Skeleton,
        ThumbnailItemComponent,
        ToggleButton,
    ],
    templateUrl: './license-content.component.html',
    styleUrl: './license-content.component.scss',
})
export class LicenseContentComponent {
    /** Manages licenses data and API calls */
    private readonly licensesService = inject(LicensesService);

    /** Manages playlist contents API calls */
    private readonly playlistsService = inject(PlaylistsService);

    /** Manages block API calls, used to name the Blocks inside a playlist */
    private readonly blocksService = inject(BlocksService);

    /** Loads a Channel's contents, so the media details modal can play them */
    private readonly channelService = inject(ChannelService);

    /** Manages template lookups, used to find the zones of the screen's template */
    private readonly templatesService = inject(TemplatesService);

    /** Manages template zone lookups, used to draw the zone map */
    private readonly templateZonesService = inject(TemplateZonesService);

    /** Resizes image thumbnails to tile size, so the grid does not decode full-size originals */
    private readonly filestackUploadService = inject(FilestackUploadService);

    /** Path of the shared SVG sprite. */
    protected readonly spritePath = ICONS_SPRITE_PATH;

    /** Icon lookup for the sprite. */
    protected readonly icons = SVG_ICONS;

    /** The Playlist Content grid, watched for its width to pick {@link gridColumns}. */
    private contentGrid = viewChild<ElementRef<HTMLElement>>('contentGrid');

    /** Id of the license whose screen playlists are shown. */
    public readonly licenseId = input<string>('');

    /**
     * "Filter by" options of the Playlist Content card: the single playlist page's Content Type
     * group (All / Block / Image / Video). Its Content Schedule Status group is left out — the
     * contents endpoint does not filter on it yet.
     */
    protected readonly contentFiltersGroup: FilterOption[] = structuredClone(
        PLAYLIST_FILTERS_GROUP.filter((group) =>
            group.children?.some((option) => option.id === PLAYLIST_CONTENT_TYPE_FILTER_ID),
        ),
    );

    /** Debounced time for search to trigger */
    protected readonly searchDebounceMs = PLAYLIST_CONTENT_SEARCH_DEBOUNCE_MS;

    /** Gallery tile of each single card, built once so a tile is not handed a new object per render */
    private thumbnailItems = new WeakMap<UiPlaylistSingleCard, ThumbnailItem>();

    /** Block items with a tile-sized image thumbnail, kept per item so Block cards keep their tiles between grid rebuilds */
    private resizedBlockItems = new WeakMap<UiPlaylistSingleCard, UiPlaylistSingleCard>();

    /** Search term applied to the Playlist Content card */
    protected searchTerm = signal<string>('');

    /** Selected Content Type filter value (`all` applies no filter). */
    protected contentTypeFilter = signal<string>('all');

    /** Columns the Playlist Content grid lays its cards out in, from its width. */
    protected gridColumns = signal<number>(4);

    /** Index of the Block card the pointer is on, so every piece of a wrapped Block lights up. */
    protected hoveredBlockIndex = signal<number | null>(null);

    /** Key of the Block piece the pointer is on, which shows the overlay's name and counts. */
    private hoveredSegmentKey = signal<string | null>(null);

    /** Whether the media details modal is visible */
    protected showMediaDetailsModal = signal<boolean>(false);

    /** Whether the preview of how the screen plays is open. */
    protected showPreviewModal = signal<boolean>(false);

    /** The currently selected media item for the modal */
    protected selectedItem = signal<ThumbnailItem | null>(null);

    /** Block or Channel items whose tiles the media details modal is previewing, once asked for. */
    private previewRequest = signal<
        { items: UiPlaylistSingleCard[]; keyPrefix: string } | undefined
    >(undefined);

    /** Name of the template the screen is laid out with, shown above the zone map. */
    protected screenTemplateName = computed<string>(() =>
        this.screenPlaylistsResource.hasValue()
            ? (this.screenPlaylistsResource.value()?.data?.screenTemplate ?? '')
            : '',
    );

    /** Whether the license plays a demo screen instead of a real screen. */
    protected isDemoScreen = computed<boolean>(
        () =>
            this.screenPlaylistsResource.hasValue() &&
            !!this.screenPlaylistsResource.value()?.data?.isDemoScreen,
    );

    /** Whether the Demo Screen Setup modal is open. */
    protected showDemoSetup = signal<boolean>(false);

    /** Zones of the screen's template, empty until they load. */
    protected templateZones = computed<ApiTemplateZone[]>(() =>
        this.templateZonesResource.hasValue() ? (this.templateZonesResource.value() ?? []) : [],
    );

    /** Unique ids of the template's zones, in template order. */
    private zoneIds = computed(() => buildZoneIds(this.templateZones()));

    /** Id of the zone the zone map has selected; none until one is clicked, so every playlist shows. */
    protected selectedZone = signal<string | null>(null);

    /** Playlist of the selected zone; null while no zone is selected, or when the zone has none. */
    protected selectedPlaylistId = linkedSignal<string | null>(() => {
        const zone = this.selectedZone();

        return zone ? this.playlistIdOfZone(zone) : null;
    });

    /** Name of the selected zone's playlist, shown in the link above the zone map. */
    protected selectedPlaylistName = computed<string>(() => {
        const id = this.selectedPlaylistId();
        return this.zonePlaylists().find((playlist) => playlist.id === id)?.name ?? '';
    });

    /** Ids of every distinct playlist the screen has, in zone order. */
    private screenPlaylistIds = computed<string[]>(() =>
        this.zonePlaylists().map((playlist) => playlist.id),
    );

    /**
     * Playlists the Playlist Content card loads: the selected one, none for a zone that has no
     * playlist, and every playlist of the screen while no zone is selected.
     */
    private scopePlaylistIds = computed<string[]>(() => {
        const playlistId = this.selectedPlaylistId();
        if (playlistId) return [playlistId];

        return this.selectedZone() ? [] : this.screenPlaylistIds();
    });

    /** Key the loaded contents are filed under: the selected playlist's id, or `all` for every playlist. */
    private scopeKey = computed<string>(
        () => this.selectedPlaylistId() ?? LICENSE_CONTENT_ALL_PLAYLISTS,
    );

    /** Whether the template has a background zone, which decides if the Background Contents toggle is offered. */
    protected hasBackground = computed<boolean>(() =>
        this.templateZones().some((zone) => zoneKeyOf(zone.name) === 'background'),
    );

    /** Id of the template's background zone, or null when the template has none. */
    private backgroundZoneId = computed<string | null>(() => {
        const index = this.templateZones().findIndex(
            (zone) => zoneKeyOf(zone.name) === 'background',
        );

        return index >= 0 ? (this.zoneIds()[index]?.id ?? null) : null;
    });

    /** Whether the background contents are shown, switched on the Background Contents toggle. */
    protected showBackground = signal<boolean>(false);

    /** Zones in the pantry's zone format, each carrying the playlist it plays; the background only while its toggle is on. */
    protected zoneData = computed<ZoneData[]>(() => this.toZoneData(this.showBackground()));

    /** Every zone of the screen, background included, for the preview of how the screen plays. */
    protected previewZones = computed<ZoneData[]>(() => this.toZoneData(true));

    /** Item count of every playlist the screen plays, keyed by playlist id. */
    private readonly playlistCountsResource = rxResource({
        params: () => {
            const ids = this.zonePlaylists().map((playlist) => playlist.id);
            return ids.length ? ids : undefined;
        },
        stream: ({ params }) => this.loadPlaylistCounts(params),
    });

    /** The screen's playlists in the pantry's format, one per playlist, for the zone map to name. */
    protected zonePlaylists = computed<Playlist[]>(() => {
        const playlists = this.screenPlaylistsResource.hasValue()
            ? (this.screenPlaylistsResource.value()?.data?.screenPlaylists ?? [])
            : [];
        const unique = new Map<string, Playlist>();

        for (const playlist of playlists) {
            if (!playlist.playlistId || unique.has(playlist.playlistId)) continue;
            unique.set(playlist.playlistId, {
                id: playlist.playlistId,
                name: playlist.playlistName,
                contents: [],
            });
        }

        return [...unique.values()];
    });

    /** Labels drawn over the zone map: each zone's playlist name and item count. */
    protected zoneLabels = computed<UiZoneLabel[]>(() => {
        const counts = this.playlistCountsResource.hasValue()
            ? (this.playlistCountsResource.value() ?? {})
            : {};
        const names = new Map(this.zonePlaylists().map((playlist) => [playlist.id, playlist.name]));

        return this.templateZones().flatMap((zone, index) => {
            const id = this.zoneIds()[index]?.id;
            if (!id || zoneKeyOf(zone.name) === 'background') return [];

            const playlistId = this.playlistIdOfZone(id);
            const count = playlistId ? counts[playlistId] : undefined;

            return [
                {
                    id,
                    left: (zone.xPos / LICENSE_CONTENT_CANVAS_WIDTH) * 100,
                    top: (zone.yPos / LICENSE_CONTENT_CANVAS_HEIGHT) * 100,
                    width: (zone.width / LICENSE_CONTENT_CANVAS_WIDTH) * 100,
                    height: (zone.height / LICENSE_CONTENT_CANVAS_HEIGHT) * 100,
                    title: (playlistId && names.get(playlistId)) || zone.name,
                    subtitle: count === undefined ? '' : `${count} items`,
                },
            ];
        });
    });

    /** Asset and play-time breakdown of the license's whitelisted contents. */
    private readonly contentStatsResource = rxResource({
        params: () => {
            const licenseId = this.licenseId();
            if (!licenseId || (this.selectedZone() && !this.selectedPlaylistId())) return undefined;

            return { licenseId, playlistId: this.selectedPlaylistId() };
        },
        stream: ({ params }) =>
            this.licensesService.getContentStats(params.licenseId, params.playlistId ?? undefined),
    });

    /** The breakdown once it has loaded, undefined until then. */
    private contentStats = computed(() =>
        this.contentStatsResource.hasValue() ? this.contentStatsResource.value() : undefined,
    );

    /** Asset count per category, the slices of the Assets Breakdown donut. */
    protected assetItems = computed<DonutBreakdownItem[]>(() =>
        (this.contentStats()?.categories ?? []).map((category) => ({
            key: category.key,
            label: category.label,
            value: category.assetCount,
        })),
    );

    /** Play time in seconds per category, the slices of the Duration Breakdown donut. */
    protected durationItems = computed<DonutBreakdownItem[]>(() =>
        (this.contentStats()?.categories ?? []).map((category) => ({
            key: category.key,
            label: category.label,
            value: category.durationSeconds,
        })),
    );

    /** Turns seconds into the compact play time the Duration Breakdown donut shows. */
    protected readonly formatDuration: (seconds: number) => string = formatShortDuration;

    /** Name of the zone the donuts cover: the selected zone's, or `All Zones` before zones load. */
    protected breakdownZoneName = computed<string>(() => {
        const index = this.zoneIds().findIndex((zone) => zone.id === this.selectedZone());
        return (index >= 0 ? this.templateZones()[index]?.name : undefined) ?? 'All Zones';
    });

    /** Page and page size asked for; back to the first page on a new playlist, search or filter. */
    private pagination = linkedSignal<unknown[], Required<Pick<BaseQueryParams, 'page' | 'limit'>>>(
        {
            source: () => [this.scopeKey(), this.searchTerm(), this.contentTypeFilter()],
            computation: () => ({ page: 1, limit: PLAYLIST_CONTENT_PAGE_SIZE }),
        },
    );

    /** The page of contents the request last returned, for the selected playlist or every playlist. */
    private currentPage = computed<UiLicensePlaylistPage | undefined>(() =>
        this.pageResource.hasValue() ? this.pageResource.value() : undefined,
    );

    /** Ids of the distinct Blocks the current page points to. */
    private blockIds = computed<string[]>(() => [
        ...new Set(
            (this.currentPage()?.contents ?? [])
                .filter((item) => isBlockPlaylistContent(item) && item.blockId)
                .map((item) => item.blockId as string),
        ),
    ]);

    /**
     * The selected playlist's pages loaded so far: "Show More" appends to it, a new playlist,
     * search or filter replaces it, and a page that is on its way, or still waiting for its
     * Blocks, leaves it as it is.
     */
    private bucket = linkedSignal<
        {
            page: UiLicensePlaylistPage | undefined;
            blocks: Map<string, UiPlaylistBlockDetails> | undefined;
            isMore: boolean;
        },
        UiLicensePlaylistBucket | null
    >({
        source: () => {
            const page = this.currentPage();
            const blocks = this.blocksResource.hasValue() ? this.blocksResource.value() : undefined;
            const isReady = !!page && this.blockIds().every((id) => blocks?.has(id));

            return { page: isReady ? page : undefined, blocks, isMore: this.pagination().page > 1 };
        },
        computation: ({ page, blocks, isMore }, previous) => {
            const loaded = previous?.value ?? null;
            if (!page) return isMore ? loaded : null;

            const next: UiLicensePlaylistBucket = {
                playlistId: page.playlistId,
                cards: mapPlaylistContentsToCards(page.contents, blocks),
                page: page.page,
                loaded: page.contents.length,
                total: page.total,
                hasNextPage: page.hasNextPage,
            };

            if (next.page > 1 && loaded?.playlistId === next.playlistId) {
                if (next.page <= loaded.page) return loaded;

                return {
                    ...next,
                    cards: [...loaded.cards, ...next.cards],
                    loaded: loaded.loaded + next.loaded,
                };
            }

            return next;
        },
    });

    /**
     * Tiles of the Block or Channel being previewed, or null while the modal shows the playlist's
     * single contents instead — see {@link onBlockView} and {@link onEyeIconClick}.
     */
    protected previewItems = computed<ThumbnailItem[] | null>(() => {
        const tiles = this.previewResource.hasValue() ? this.previewResource.value() : undefined;
        return tiles?.length ? tiles : null;
    });

    /** Whether a preview's Channel contents are still loading; further clicks wait for it */
    protected isLoadingPreview = computed<boolean>(() => this.previewResource.isLoading());

    /** Whether a search or filter narrows the Playlist Content card. */
    protected isNarrowed = computed<boolean>(
        () => !!this.searchTerm() || this.contentTypeFilter() !== 'all',
    );

    /** The bucket the card shows: the selected playlist's, or every playlist's, or none before it is loaded. */
    protected visibleBuckets = computed<UiLicensePlaylistBucket[]>(() => {
        const bucket = this.bucket();
        return bucket && bucket.playlistId === this.scopeKey() ? [bucket] : [];
    });

    /** Whether the screen's playlists or the first page of the contents are still loading. */
    protected isLoadingContent = computed<boolean>(
        () =>
            this.screenPlaylistsResource.isLoading() ||
            (this.scopePlaylistIds().length > 0 &&
                this.pagination().page === 1 &&
                !this.pageResource.error() &&
                !this.visibleBuckets().length),
    );

    /** Whether a "Show More" page request is currently in flight. */
    protected isLoadingMoreContent = computed<boolean>(
        () =>
            this.pagination().page > 1 &&
            !this.pageResource.error() &&
            (this.bucket()?.page ?? 0) < this.pagination().page,
    );

    /** The boxes the Playlist Content grid draws, with Blocks cut where they wrap a row. */
    protected gridCells = computed<UiPlaylistGridCell[]>(() =>
        buildPlaylistGridCells(
            this.visibleBuckets().flatMap((bucket) => bucket.cards),
            this.gridColumns(),
        ).map((cell) =>
            cell.kind === 'block'
                ? { ...cell, items: cell.items.map((item) => this.withTileThumbnail(item)) }
                : cell,
        ),
    );

    /** The pieces of every Block on the grid, keyed by the Block's index, grouped once per grid change. */
    private blockSegments = computed<Map<number, (UiPlaylistGridCell & { kind: 'block' })[]>>(
        () => {
            const segments = new Map<number, (UiPlaylistGridCell & { kind: 'block' })[]>();
            for (const cell of this.gridCells()) {
                if (cell.kind !== 'block') continue;
                const group = segments.get(cell.index);
                if (group) group.push(cell);
                else segments.set(cell.index, [cell]);
            }
            return segments;
        },
    );

    /**
     * Each visible card's schedule colour, worked out once when the cards change rather than on
     * every check — a Block hover re-checks the whole grid.
     */
    private scheduleColors = computed<Map<UiPlaylistCard, BlockCardColor>>(() => {
        const now = new Date();
        return new Map(
            this.visibleBuckets()
                .flatMap((bucket) => bucket.cards)
                .map((card) => [card, SCHEDULE_TONE_COLORS[getScheduleTone(card.schedule, now)]]),
        );
    });

    /** Playlist contents loaded so far in the visible playlists. A Block counts as one. */
    protected playlistContentShown = computed<number>(() =>
        this.visibleBuckets().reduce((sum, bucket) => sum + bucket.loaded, 0),
    );

    /** Playlist contents the visible playlists hold across every page, as reported by the API. */
    protected playlistContentTotal = computed<number>(() =>
        this.visibleBuckets().reduce((sum, bucket) => sum + bucket.total, 0),
    );

    /** Tiles of the single cards on screen, in order — what the media details modal steps through. */
    protected playlistContent = computed<ThumbnailItem[]>(() =>
        this.gridCells()
            .filter(
                (cell) =>
                    cell.kind === 'single' &&
                    (cell.card as UiPlaylistSingleCard).type !== 'channel',
            )
            .map((cell) => this.thumbnailOf(cell.card as UiPlaylistSingleCard, cell.key)),
    );

    /** What the media details modal steps through: the preview's items, else the single contents on screen */
    protected mediaDetailsContents = computed<ThumbnailItem[]>(
        () => this.previewItems() ?? this.playlistContent(),
    );

    constructor() {
        effect((onCleanup) => {
            const element = this.contentGrid()?.nativeElement;
            if (!element || typeof ResizeObserver === 'undefined') return;

            const observer = new ResizeObserver(([entry]) =>
                this.gridColumns.set(this.columnsFor(entry.contentRect.width)),
            );
            observer.observe(element);
            onCleanup(() => observer.disconnect());
        });

        effect(() => {
            const tiles = this.previewItems();
            if (!tiles) return;

            this.selectedItem.set(tiles[0]);
            this.showMediaDetailsModal.set(true);
        });
    }

    /**
     * Colour a card is painted in for its schedule, the same way the Single Playlist page does,
     * for Blocks and single contents alike: gray when it plays by default, green on an active
     * custom schedule, orange while queued, red for Do Not Play or an ended schedule.
     *
     * @param card - The card to colour.
     * @returns The card's schedule colour.
     */
    protected scheduleColorOf(card: UiPlaylistCard): BlockCardColor {
        return (
            this.scheduleColors().get(card) ?? SCHEDULE_TONE_COLORS[getScheduleTone(card.schedule)]
        );
    }

    /**
     * The template's zones in the pantry's zone format, each carrying the playlist it plays.
     *
     * @param includeBackground - Whether the background zone is part of the result.
     * @returns The zones to draw.
     */
    private toZoneData(includeBackground: boolean): ZoneData[] {
        return this.templateZones().flatMap((zone, index) => {
            const id = this.zoneIds()[index]?.id ?? zone.name;
            if (zoneKeyOf(zone.name) === 'background' && !includeBackground) return [];

            return [
                {
                    id,
                    name: zone.name,
                    backgroundColor: zone.background || '#4a6fa5',
                    xPos: zone.xPos,
                    yPos: zone.yPos,
                    width: zone.width,
                    height: zone.height,
                    zIndex: zone.order,
                    containerWidth: LICENSE_CONTENT_CANVAS_WIDTH,
                    containerHeight: LICENSE_CONTENT_CANVAS_HEIGHT,
                    playlistId: this.playlistIdOfZone(id) ?? undefined,
                },
            ];
        });
    }

    /**
     * A Block item whose image thumbnail is resized to tile size.
     *
     * @param item - The Block item to draw.
     * @returns The item itself when it is not an image or its thumbnail does not change, otherwise
     * a copy built once per item.
     */
    private withTileThumbnail(item: UiPlaylistSingleCard): UiPlaylistSingleCard {
        if (item.type !== 'image') return item;

        let resized = this.resizedBlockItems.get(item);
        if (!resized) {
            const thumbnail = this.filestackUploadService.resizeThumbnailUrl(item.thumbnail);
            resized = thumbnail === item.thumbnail ? item : { ...item, thumbnail };
            this.resizedBlockItems.set(item, resized);
        }
        return resized;
    }

    /**
     * The gallery tile (`ntv-thumbnail-item`) data for a single card.
     *
     * @param card - The single card to render as a tile.
     * @param key - The card's grid cell key, unique even when cards share a playlist-content id.
     * @returns The tile, built once per card.
     */
    protected thumbnailOf(card: UiPlaylistSingleCard, key: string): ThumbnailItem {
        let item = this.thumbnailItems.get(card);
        if (!item) {
            item = {
                id: key,
                name: card.name,
                type: card.type === 'video' ? 'video' : 'image',
                src: card.mediaUrl || card.thumbnail,
                thumbnail:
                    card.type === 'image'
                        ? this.filestackUploadService.resizeThumbnailUrl(card.thumbnail)
                        : card.thumbnail,
                url: card.mediaUrl || undefined,
                duration: card.duration != null ? String(card.duration) : undefined,
            } as ThumbnailItem;
            this.thumbnailItems.set(card, item);
        }
        return item;
    }

    /**
     * Opens the media details modal for the tile whose eye icon was clicked, as Assign Playlist
     * does. An image or video steps through the single contents on screen; a Channel plays its
     * own contents instead (see {@link openPreview}).
     *
     * @param card - The clicked tile's card.
     * @param key - The tile's grid cell key.
     */
    protected onEyeIconClick(card: UiPlaylistSingleCard, key: string): void {
        if (card.type === 'channel') {
            this.openPreview([card], key);
            return;
        }

        this.previewRequest.set(undefined);
        this.selectedItem.set(this.thumbnailOf(card, key));
        this.showMediaDetailsModal.set(true);
    }

    /**
     * Whether a Block has anything to preview — any item, a Channel included, since a Channel
     * plays its own contents.
     *
     * @param card - The Block.
     * @returns True when it holds at least one item.
     */
    protected canPreviewBlock(card: UiPlaylistBlockCard): boolean {
        return card.items.length > 0;
    }

    /**
     * Opens the media details modal on a Block's first item, stepping through the whole Block in
     * the order it plays — each Channel expanded into its contents.
     *
     * @param card - The Block whose eye button was clicked.
     */
    protected onBlockView(card: UiPlaylistBlockCard): void {
        this.openPreview(card.items, card.id);
    }

    /** Closes the media details modal, dropping any Block or Channel it was previewing. */
    protected onMediaDetailsClose(): void {
        this.showMediaDetailsModal.set(false);
        this.previewRequest.set(undefined);
    }

    /** Opens the preview of how the screen's zones play their contents. */
    protected onPreviewOpen(): void {
        this.showPreviewModal.set(true);
    }

    /** Closes the screen preview. */
    protected onPreviewClose(): void {
        this.showPreviewModal.set(false);
    }

    /**
     * Records the pointer entering or leaving one piece of a Block, so every piece of the Block
     * lights up together while only one shows the overlay's details.
     *
     * @param hovered - Whether the pointer is on this piece.
     * @param cell - The grid cell for this piece.
     */
    protected onBlockHover(hovered: boolean, cell: UiPlaylistGridCell): void {
        this.hoveredBlockIndex.set(hovered ? cell.index : null);

        if (hovered) this.hoveredSegmentKey.set(cell.key);
        else if (this.hoveredSegmentKey() === cell.key) this.hoveredSegmentKey.set(null);
    }

    /**
     * Key of the piece of a Block that shows the overlay's name and counts: the hovered piece,
     * unless it holds a single item and another piece holds more.
     *
     * @param cell - Any piece of the Block.
     * @returns The key of the piece to show the details on, or null when the Block is not hovered.
     */
    protected blockDetailsKey(cell: UiPlaylistGridCell): string | null {
        const segments = this.blockSegments().get(cell.index) ?? [];
        if (segments.length <= 1) return segments[0]?.key ?? null;

        const hovered = segments.find((segment) => segment.key === this.hoveredSegmentKey());
        if (!hovered) return null;

        const fullest = segments.reduce((a, b) => (b.items.length > a.items.length ? b : a));
        return hovered.items.length <= 1 ? fullest.key : hovered.key;
    }

    /**
     * Applies the Playlist Content search, refetching the selected playlist with it.
     *
     * @param value - The search term, once the searchbar's {@link searchDebounceMs} debounce settles.
     */
    /**
     * Filters the Playlist Content card and the donuts to the playlist of the zone clicked on the
     * zone map, or back to every playlist when the zone is deselected.
     *
     * @param id - Id of the zone clicked, or null when it was deselected.
     */
    protected onZoneSelect(id: string | null): void {
        this.showBackground.set(false);
        this.selectedZone.set(id);
    }

    /**
     * Switches the Playlist Content card between the background contents and every playlist.
     *
     * @param checked - Whether the background is selected.
     */
    protected onBackgroundToggle(checked: boolean): void {
        this.showBackground.set(checked);
        this.selectedZone.set(checked ? this.backgroundZoneId() : null);
    }

    /** Selects the background in the zone map like any other zone, or clears it when it is already selected. */
    protected onBackgroundSelect(): void {
        if (!this.hasBackground()) return;
        this.onBackgroundToggle(!this.showBackground());
    }

    /**
     * Id of the playlist a zone plays, read from the screen's playlists. Zones sharing a name
     * take their playlists in order: the second `Main` zone gets the second `Main` playlist.
     *
     * @param id - Id of the zone.
     * @returns The playlist id, or null when the zone has no playlist.
     */
    private playlistIdOfZone(id: string): string | null {
        const zone = this.zoneIds().find((item) => item.id === id);
        if (!zone) return null;

        const playlists = this.screenPlaylistsResource.hasValue()
            ? (this.screenPlaylistsResource.value()?.data?.screenPlaylists ?? [])
            : [];
        const matching = playlists.filter(
            (playlist) => zoneKeyOf(playlist.zone) === zone.key && !!playlist.playlistId,
        );

        return matching[zone.occurrence - 1]?.playlistId ?? null;
    }

    protected onSearchValueChange(value: string): void {
        const term = (value ?? '').trim();
        if (term === this.searchTerm()) return;

        this.searchTerm.set(term);
    }

    /**
     * Applies the Content Type radio; "All", or nothing checked, applies no filter.
     *
     * @param checked - Checked groups emitted by the filter dropdown, options nested under them.
     */
    protected onFilterChange(checked: FilterOption[]): void {
        const flatten = (options: FilterOption[]): FilterOption[] =>
            options.flatMap((option) => [option, ...flatten(option.children ?? [])]);
        const contentType =
            flatten(checked).find(
                (option) => option.id === PLAYLIST_CONTENT_TYPE_FILTER_ID && option.checked,
            )?.value ?? 'all';

        if (contentType === this.contentTypeFilter()) return;

        this.contentTypeFilter.set(contentType);
    }

    /** Loads the next page of the playlists on show */
    protected loadMorePlaylistContent(): void {
        if (this.isLoadingMoreContent()) return;

        const bucket = this.visibleBuckets().find((entry) => entry.hasNextPage);
        if (!bucket) return;

        const nextPage = bucket.page + 1;
        if (this.pagination().page === nextPage) {
            this.pageResource.reload();
            return;
        }

        this.pagination.update((pagination) => ({ ...pagination, page: nextPage }));
    }

    /**
     * Columns the Playlist Content grid fits at the given width.
     *
     * @param width - Inner width of the grid, in pixels.
     * @returns The column count, between the grid's minimum and maximum.
     */
    private columnsFor(width: number): number {
        const fits = Math.floor(
            (width + PLAYLIST_CARD_GAP) / (PLAYLIST_CARD_MIN_WIDTH + PLAYLIST_CARD_GAP),
        );
        return Math.min(PLAYLIST_GRID_MAX_COLUMNS, Math.max(PLAYLIST_GRID_MIN_COLUMNS, fits));
    }

    /**
     * The `filters` the contents request sends for the Content Type filter, the same way the
     * single playlist page sends them: a Block is a playlist row of its own type, an Image or
     * Video is a `media` row whose media has that file type.
     *
     * @returns The filters, or undefined when every type is shown.
     */
    private buildContentFilters(): BaseQueryParams['filters'] | undefined {
        const type = this.contentTypeFilter();

        if (type === 'block') return { contentType: { _eq: 'block' } };
        if (type === 'image' || type === 'video') {
            return {
                contentType: { _eq: 'media' },
                'playlistContents.contents.fileType': {
                    _in: getFileTypes(type === 'video' ? 'videos' : 'images'),
                },
            };
        }

        return undefined;
    }

    /**
     * Query params for one page of the selected playlist's contents, carrying the active search
     * and Content Type filter.
     *
     * @param pagination - The page to fetch and how many contents it holds.
     * @returns The params for `getPlaylistContents`.
     */
    private buildContentParams(
        pagination: Required<Pick<BaseQueryParams, 'page' | 'limit'>>,
    ): BaseQueryParams {
        const search = this.searchTerm();
        const filters = this.buildContentFilters();

        return {
            ...pagination,
            ...(search ? { search } : {}),
            ...(filters ? { filters } : {}),
        };
    }

    /**
     * Opens the media details modal on the given items, in order: an image or video as itself,
     * a Channel as its contents, fetched first. A Channel that fails to load, or holds nothing,
     * is left out; when nothing at all is left, the modal stays closed.
     *
     * @param items - The items to preview.
     * @param keyPrefix - Prefix that keeps the tiles' ids unique within the preview.
     */
    private openPreview(items: UiPlaylistSingleCard[], keyPrefix: string): void {
        if (!items.length || this.isLoadingPreview()) return;

        this.previewRequest.set({ items, keyPrefix });
    }

    /** =============================== API Calls ===================================== */

    /** The license's screen playlists, read once the license id is known. */
    private readonly screenPlaylistsResource = rxResource({
        params: () => this.licenseId() || undefined,
        stream: ({ params }) => this.licensesService.getPlaylistScreensByLicenseId(params),
    });

    /** Closes the Demo Screen Setup and reloads the screen the license now plays. */
    protected onDemoScreenApplied(): void {
        this.showDemoSetup.set(false);
        this.licensesService.clearCache(this.licenseId());
        this.selectedZone.set(null);
        this.screenPlaylistsResource.reload();
    }

    /** The zones of the screen's template, read once its template name is known. */
    private readonly templateZonesResource = rxResource({
        params: () => this.screenTemplateName() || undefined,
        stream: ({ params }) => this.loadTemplateZones(params),
    });

    /**
     * Loads how many items each playlist holds, from the total of a one-item page of its contents.
     *
     * @param ids - The playlist ids to count.
     * @returns The item count of every playlist, keyed by id; zero for one that fails to load.
     */
    private loadPlaylistCounts(ids: string[]): Observable<Record<string, number>> {
        return forkJoin(
            ids.map((id) =>
                this.playlistsService.getPlaylistContents(id, { page: 1, limit: 1 }).pipe(
                    map(
                        (res) =>
                            [
                                id,
                                res.meta?.pagination?.totalCount ??
                                    res.data?.playlistContents?.length ??
                                    0,
                            ] as const,
                    ),
                    catchError(() => of([id, 0] as const)),
                ),
            ),
        ).pipe(map((pairs) => Object.fromEntries(pairs)));
    }

    /**
     * Loads the live zones of the template with the given name, for the zone map.
     *
     * @param templateName - The screen template name, as the screen info reports it.
     * @returns The template's zones, or an empty list when they cannot be resolved.
     */
    private loadTemplateZones(templateName: string): Observable<ApiTemplateZone[]> {
        return this.templatesService.getAll({ filters: { name: { _eq: templateName } } }).pipe(
            map((templates) => templates[0]?.templateId),
            switchMap((templateId) =>
                templateId
                    ? this.templateZonesService.getAll({
                          filters: { templateId: { _eq: templateId } },
                      })
                    : of([]),
            ),
            map((zones: ApiTemplateZone[]) => zones.filter((zone) => !zone.deletedAt)),
            catchError(() => of([])),
        );
    }

    /** The preview's tiles, with every Channel expanded into its contents. */
    private readonly previewResource = rxResource({
        params: () => this.previewRequest(),
        stream: ({ params }) => this.loadPreviewTiles(params.items, params.keyPrefix),
    });

    /**
     * Loads the contents of the selected playlist, or of every playlist the screen has while no
     * zone is selected, merged into one page.
     */
    private readonly pageResource = rxResource({
        params: () => {
            const playlistIds = this.scopePlaylistIds();

            return playlistIds.length
                ? {
                      playlistIds,
                      scopeKey: this.scopeKey(),
                      query: this.buildContentParams(this.pagination()),
                  }
                : undefined;
        },
        stream: ({ params }): Observable<UiLicensePlaylistPage> =>
            this.loadScopePage(params.playlistIds, params.scopeKey, params.query),
    });

    /**
     * Fetches one page of each given playlist and merges them: the playlists' contents back to
     * back, their totals added, and another page offered while any of them has one. With several
     * playlists, one that fails to load is left empty so the rest still show.
     *
     * @param playlistIds - The playlists to read.
     * @param scopeKey - Key the merged page is filed under.
     * @param query - Page, search and filters, sent to every playlist.
     * @returns The merged page.
     */
    private loadScopePage(
        playlistIds: string[],
        scopeKey: string,
        query: BaseQueryParams,
    ): Observable<UiLicensePlaylistPage> {
        const page = query.page ?? 1;
        const isMerged = playlistIds.length > 1;

        return forkJoin(
            playlistIds.map((playlistId) => {
                const request = this.playlistsService.getPlaylistContents(playlistId, query).pipe(
                    map((res): UiLicensePlaylistPage => {
                        const contents = res.data?.playlistContents ?? [];
                        const pagination = res.meta?.pagination;

                        return {
                            playlistId,
                            page,
                            contents,
                            total: pagination?.totalCount ?? contents.length,
                            hasNextPage: !!pagination?.hasNextPage,
                        };
                    }),
                );

                return isMerged
                    ? request.pipe(
                          catchError(() =>
                              of<UiLicensePlaylistPage>({
                                  playlistId,
                                  page,
                                  contents: [],
                                  total: 0,
                                  hasNextPage: false,
                              }),
                          ),
                      )
                    : request;
            }),
        ).pipe(
            map((pages) => ({
                playlistId: scopeKey,
                page,
                contents: pages.flatMap((entry) => entry.contents),
                total: pages.reduce((sum, entry) => sum + entry.total, 0),
                hasNextPage: pages.some((entry) => entry.hasNextPage),
            })),
        );
    }

    /** The Blocks the current page points to, with their saved entries, keyed by `blockId`. */
    private readonly blocksResource = rxResource({
        params: () => (this.blockIds().length ? this.blockIds() : undefined),
        stream: ({ params }) => this.loadBlocks(params),
    });

    /**
     * Fetches the given Blocks, with their saved entries
     * (for the duration each one plays). Either side that fails to load is left empty, so the
     * card falls back to what the playlist content itself carries.
     *
     * @param blockIds - The Blocks to fetch.
     * @returns The Blocks and their entries keyed by `blockId`.
     */
    private loadBlocks(blockIds: string[]): Observable<Map<string, UiPlaylistBlockDetails>> {
        return forkJoin(
            blockIds.map((blockId) =>
                forkJoin({
                    block: this.blocksService.getBlockById(blockId).pipe(
                        map((res): ApiBlock | null => res.data),
                        catchError(() => of(null)),
                    ),
                    entries: this.blocksService
                        .getBlockContents(blockId)
                        .pipe(catchError(() => of<ApiBlockContent[]>([]))),
                }).pipe(map((details) => [blockId, details] as const)),
            ),
        ).pipe(map((blocks) => new Map<string, UiPlaylistBlockDetails>(blocks)));
    }

    /**
     * Fetches the tiles of the given items, in order: an image or video as itself, a Channel as
     * its contents. A Channel that fails to load, or holds nothing, is left out.
     *
     * @param items - The items to preview.
     * @param keyPrefix - Prefix that keeps the tiles' ids unique within the preview.
     * @returns The tiles of every item, flattened.
     */
    private loadPreviewTiles(
        items: UiPlaylistSingleCard[],
        keyPrefix: string,
    ): Observable<ThumbnailItem[]> {
        return forkJoin(
            items.map((item, index) =>
                item.type === 'channel'
                    ? this.loadChannelTiles(item.contentId, `${keyPrefix}-${index}`)
                    : of([this.thumbnailOf(item, `${keyPrefix}-${index}`)]),
            ),
        ).pipe(map((groups) => groups.flat()));
    }

    /**
     * Fetches a Channel's contents, in the order it plays them, as media details tiles.
     *
     * @param channelId - The Channel to load.
     * @param keyPrefix - Prefix that keeps the tiles' ids unique within the preview.
     * @returns The tiles; empty when the Channel fails to load.
     */
    private loadChannelTiles(channelId: string, keyPrefix: string): Observable<ThumbnailItem[]> {
        if (!channelId) return of([]);

        return this.channelService
            .getChannelContents(channelId, {
                page: 1,
                limit: CHANNEL_PREVIEW_LIMIT,
                sortBy: 'sequenceOrder',
                sortOrder: 'ASC',
            })
            .pipe(
                map((res) =>
                    toChannelContentRows(res).map((row, index): ThumbnailItem => {
                        const content = mapChannelContentRowToUi(row);
                        return {
                            id: `${keyPrefix}-${index}-${content.id}`,
                            name: content.title,
                            type: content.mediaType,
                            src: content.url || content.thumbnailUrl,
                            thumbnail: content.thumbnailUrl,
                            url: content.url || undefined,
                            duration:
                                content.duration != null ? String(content.duration) : undefined,
                        } as ThumbnailItem;
                    }),
                ),
                catchError(() => of<ThumbnailItem[]>([])),
            );
    }
}
