/** Angular Imports */
import { isPlatformBrowser } from '@angular/common';
import {
    Component,
    computed,
    DestroyRef,
    effect,
    ElementRef,
    inject,
    PLATFORM_ID,
    signal,
    untracked,
    viewChild,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { catchError, EMPTY, forkJoin, map, of } from 'rxjs';

/** Third Party Imports */
import {
    AutocompleteChangeEvent,
    AutocompleteConfig,
    AutocompleteOption,
    Button,
    Playlist,
    PlaylistContent,
    ThumbnailItem,
    UploadFile,
} from '@ntv360/component-pantry';

/** Core Imports */
import {
    ApiBlock,
    ApiTemplateZone,
    ApiBlockContent,
    ApiPlaylist,
    ApiPlaylistContent,
    BlocksService,
    CreateHostStateService,
    CreateHostStepsService,
    DealerService,
    LOCAL_PLAYLIST_ID_PREFIX,
    NewScreenSelectedContent,
    PendingUpload,
    PlaylistsService,
} from '@core';

/** Shared Imports */
import {
    AsyncAutocompleteComponent,
    AsyncAutocompleteFetcher,
    AsyncAutocompleteResolver,
    BaseQueryParams,
} from '@shared';
import {
    BlockCardColor,
    BlockCardComponent,
    BlockCardItem,
    BlockCardPart,
    MediaDetailsModalComponent,
    ReservedUploadName,
    UploaderComponent,
} from '@shared/components';
import { SVG_ICONS } from '@shared/constants';

import { FileSizePipe } from '@shared/pipes';
import {
    getContentType,
    getMediaType,
    getThumbnailToShow,
    getVideoThumbnail,
    Logger,
    normalizeFileType,
} from '@shared/utils';
import { v4 as uuidv4 } from 'uuid';

/** Local Imports */
import {
    DEALER_PLAYLISTS_PAGE_LIMIT,
    NEW_PLAYLIST_OPTION_TAG,
    PLAYLIST_CONTENTS_PAGE_LIMIT,
} from '@features/hosts/constants/assign-playlist.constant';
import {
    BACKGROUND_ZONE_NAME,
    TEMPLATE_CANVAS_HEIGHT,
    TEMPLATE_CANVAS_WIDTH,
} from '@features/hosts/constants/create-screen.constant';
import {
    DisplayPlaylist,
    GridEntry,
    ScreenContent,
    ThumbnailEntry,
    CanvasZone,
} from '@features/hosts/interface';
import {
    getScheduleTone,
    SCHEDULE_TONE_COLORS,
} from '@features/playlists/utils/schedule-status.util';
// Imported by its direct path — `@shared/components` deliberately doesn't re-export it (NG0919).
import { AddContentComponent } from '@shared/components/modals/add-content/add-content.component';
import {
    CreatePlaylistForm,
    CreatePlaylistModalComponent,
} from './components/create-playlist-modal/create-playlist-modal.component';

/**
 * Step 2 sub-step 1 — Assign Playlist.
 *
 * @description
 * Draws the chosen template as a canvas of clickable zones (plus a Background zone when the
 * template has one); clicking a zone selects it, and the picker below assigns a playlist to it. The right
 * panel lists the assigned playlist's contents. Assignments are written straight
 * into the shared screen draft (`zonePlaylists`), and the step is complete once
 * every zone has a playlist.
 *
 * @remarks
 * Playlists come from `GET /api/dealers/:id/playlists` (scoped to the wizard's
 * dealer), paged into the picker a page at a time with server-side search; the list
 * endpoint carries no content items, so each assigned playlist's contents are fetched
 * separately via `GET /api/playlists/:id/contents` — they back both the contents panel
 * and the zone covers. Uploaded content is
 * held as pending blobs in wizard state (shown in the grid) and only pushed to
 * Filestack/media-library on final submit; create-new-playlist also lands in a later phase.
 *
 * @example
 * <app-assign-playlist />
 */
@Component({
    selector: 'app-assign-playlist',
    imports: [
        AddContentComponent,
        AsyncAutocompleteComponent,
        BlockCardComponent,
        Button,
        CreatePlaylistModalComponent,
        FormsModule,
        MediaDetailsModalComponent,
        UploaderComponent,
    ],
    templateUrl: './assign-playlist.component.html',
    styleUrl: './assign-playlist.component.scss',
})
export class AssignPlaylistComponent {
    /** Shared wizard draft store. */
    private state = inject(CreateHostStateService);

    /** Sidebar step engine — receives this sub-step's completed/error status. */
    private stepsService = inject(CreateHostStepsService);

    /** Dealer API used to fetch the playlists that back the picker. */
    private dealerService = inject(DealerService);

    /** Playlists API used to fetch a selected playlist's contents. */
    private playlistsService = inject(PlaylistsService);

    /** Blocks API used to resolve a block-type playlist-content row's name and totals. */
    private blocksService = inject(BlocksService);

    /** Teardown handle for the dealer-playlists subscription. */
    private destroyRef = inject(DestroyRef);

    /** True in the browser — the Filestack uploader must not render during SSR. */
    protected isBrowser = isPlatformBrowser(inject(PLATFORM_ID));

    /** Controls the visibility of the media uploader. */
    protected showUploader = signal<boolean>(false);

    /** Dealer the wizard is creating a host for — scopes uploaded content. */
    protected dealerId = computed(() => this.state.hostDetails().dealerId || null);

    /**
     * Names already claimed by held blobs, across every playlist, handed to the uploader so
     * a second pick of the same name is flagged.
     *
     * @remarks
     * The uploader resolves duplicates through `GET /api/media-library/suggest-name`, which
     * only knows persisted rows — a blob this wizard is holding is invisible to it. Nor does
     * the uploader's own batch state survive the modal closing, so without this a name could
     * be picked once per session, or once per playlist, and land twice in the media library
     * on submit. `fileName` carries the extension so a manual rename onto a held blob is
     * caught as well, not just a second pick of the same file.
     */
    protected reservedUploadNames = computed<ReservedUploadName[]>(() =>
        Object.values(this.state.pendingUploads())
            .flat()
            .map((upload) => ({
                name: upload.title,
                mimeType: upload.fileType,
                fileName: upload.fileName,
            })),
    );

    /** Shared SVG icon lookup + sprite path for inline icons. */
    protected icons = SVG_ICONS;
    protected spritePath = 'assets/icons/icons-sprite.svg';

    /** The chosen template's zone assignments from the draft. */
    protected zones = computed(() => this.state.screenDetails().zonePlaylists);

    /** Chosen template display name (empty when no template picked yet). */
    protected templateName = computed(() => this.state.screenDetails().templateName);

    /** Page size for the picker's paged playlist fetch. */
    protected readonly playlistPageSize = DEALER_PLAYLISTS_PAGE_LIMIT;

    /**
     * Fetches a page of the wizard dealer's playlists for the picker, filtered by playlist
     * name when searching.
     *
     * @remarks
     * The dealer is picked in Step 1, so it is already known here; an unset one yields an
     * empty page rather than an unscoped request.
     */
    protected fetchPlaylists: AsyncAutocompleteFetcher = ({ page, limit, search }) => {
        const dealerId = this.dealerId();
        if (!dealerId) return of({ options: [], hasNextPage: false });

        const params: BaseQueryParams = { page, limit };
        if (search) params.filters = { playlistName: { _ilike: search } };
        return this.dealerService.getDealerPlaylists(dealerId, params).pipe(
            map((response) => ({
                options: (response.data ?? []).map((playlist) => this.toPlaylistOption(playlist)),
                hasNextPage: response.meta?.pagination?.hasNextPage ?? false,
            })),
            catchError((error: unknown) => {
                Logger.error('AssignPlaylistComponent', 'error loading dealer playlists', error);
                return of({ options: [], hasNextPage: false });
            }),
        );
    };

    /**
     * Recovers a selected playlist's option by id, for a selection the loaded pages don't
     * carry (a zone restored from the draft, or a playlist sitting past the first page).
     *
     * @remarks
     * Resolved from wizard state rather than the network: every assignment stores the chosen
     * playlist's name alongside its id, and an inline-created draft has no server row to
     * fetch at all.
     */
    protected resolvePlaylist: AsyncAutocompleteResolver = (playlistId) => {
        const created = this.state.createdPlaylists()[playlistId];
        if (created) {
            return of({
                label: created.name,
                value: playlistId,
                group: NEW_PLAYLIST_OPTION_TAG,
            });
        }
        const assigned = this.zones().find((zone) => zone.playlistId === playlistId);
        return of(
            assigned?.playlistName ? { label: assigned.playlistName, value: playlistId } : null,
        );
    };

    /**
     * Picker options for the playlists created inline during this wizard (newest last),
     * pinned above the dealer's paged playlists.
     *
     * @remarks
     * Pinned rather than fetched — they live only in wizard state, so no page of the dealer's
     * library can return them. All of them are offered, not just the selected zone's: they
     * are drafts of the wizard, not of one zone, so creating a second one must not make the
     * first unreachable. Each carries {@link NEW_PLAYLIST_OPTION_TAG} on `group`, which the
     * pantry renders next to the option label and the SCSS paints as a "New" badge — a draft
     * playlist reads apart from the dealer's existing ones at a glance.
     */
    protected readonly createdPlaylistOptions = computed<AutocompleteOption[]>(() =>
        Object.values(this.state.createdPlaylists()).map((playlist) => ({
            label: playlist.name,
            value: playlist.id,
            group: NEW_PLAYLIST_OPTION_TAG,
        })),
    );

    /** Zone name the user last clicked in the preview (empty until first click). */
    private clickedZoneName = signal<string>('');

    /** The zone currently receiving assignments — defaults to the first zone that is not the background. */
    protected selectedZoneName = computed(() => {
        const zones = this.zones();
        const clicked = this.clickedZoneName();
        if (clicked && zones.some((zone) => zone.zoneName === clicked)) return clicked;
        const first = zones.find((zone) => zone.zoneName !== BACKGROUND_ZONE_NAME) ?? zones[0];
        return first?.zoneName ?? '';
    });

    /** The selected zone's draft assignment, or `null` when no zones exist. */
    protected selectedAssignment = computed(
        () => this.zones().find((zone) => zone.zoneName === this.selectedZoneName()) ?? null,
    );

    /**
     * Fetched playlist contents mapped for the grid, keyed by playlist id.
     *
     * @remarks
     * Sourced from the wizard store rather than a local signal: the sub-stepper destroys
     * this component on every step change, so a component-held cache would refetch every
     * zone's contents each time the user returns.
     */
    private playlistContents = computed<Record<string, ScreenContent[]>>(() => {
        const mapped: Record<string, ScreenContent[]> = {};
        for (const [playlistId, cached] of Object.entries(this.state.playlistContents())) {
            mapped[playlistId] = cached.items.map((content) => this.mapPlaylistContent(content));
        }
        return mapped;
    });

    /** Playlist ids requested during this component's life (dedupes in-flight fetches). */
    private requestedContentIds = new Set<string>();

    /** Block ids requested during this component's life (dedupes in-flight fetches). */
    private requestedBlockIds = new Set<string>();

    /** Playlist ids whose contents are in flight, so each zone tracks its own fetch. */
    private loadingContentIds = signal<ReadonlySet<string>>(new Set());

    /** Playlist ids whose next contents page is in flight (Show More), keyed per zone's playlist. */
    private loadingMoreContentIds = signal<ReadonlySet<string>>(new Set());

    /** True while the selected zone's playlist contents are being fetched. */
    protected contentsLoading = computed<boolean>(() => {
        const playlistId = this.selectedAssignment()?.playlistId;
        return !!playlistId && this.loadingContentIds().has(playlistId);
    });

    /** True while the selected zone's next contents page is being fetched. */
    protected loadingMoreContents = computed<boolean>(() => {
        const playlistId = this.selectedAssignment()?.playlistId;
        return !!playlistId && this.loadingMoreContentIds().has(playlistId);
    });

    /**
     * True when the selected zone's playlist has another contents page to pull — drives the
     * Show More button under the contents grid.
     *
     * @remarks
     * Inline-created playlists have no server contents, so their (local) id is never cached
     * and the button stays hidden.
     */
    protected hasMoreContents = computed<boolean>(() => {
        const playlistId = this.selectedAssignment()?.playlistId;
        if (!playlistId) return false;
        return !!this.state.playlistContents()[playlistId]?.pagination?.hasNextPage;
    });

    /**
     * The playlist assigned to the selected zone with its fetched contents, or `null` when
     * the zone is unassigned or holds an inline-created draft ({@link createdPlaylist}
     * covers those).
     *
     * @remarks
     * Built from the assignment itself, which stores the chosen playlist's name next to its
     * id — the picker only holds a page of the dealer's library at a time, so the assigned
     * playlist need not be among the loaded rows.
     */
    protected selectedPlaylist = computed<Playlist | null>(() => {
        const assignment = this.selectedAssignment();
        if (!assignment?.playlistId) return null;

        const playlistId = assignment.playlistId;
        if (playlistId.startsWith(LOCAL_PLAYLIST_ID_PREFIX)) return null;
        return {
            id: playlistId,
            name: assignment.playlistName,
            description: '',
            contents: this.playlistContents()[playlistId] ?? [],
        };
    });

    /**
     * The selected zone's assigned playlist when that playlist is an inline-created one
     * (name + empty contents), sourced from wizard state so it survives step navigation.
     * Takes over the contents panel so the user sees it and can add content; falls away
     * once the zone is pointed at a real playlist.
     */
    protected createdPlaylist = computed<Pick<Playlist, 'name' | 'contents'> | null>(() => {
        const playlistId = this.selectedAssignment()?.playlistId;
        const created = playlistId ? this.state.createdPlaylists()[playlistId] : undefined;
        return created ? { name: created.name, contents: [] } : null;
    });

    /**
     * True only when the displayed playlist is a newly (inline-)created one. Add Content
     * and Upload Content are limited to these — pre-existing dealer playlists are read-only here.
     */
    protected isNewPlaylist = computed<boolean>(() => !!this.createdPlaylist());

    /** The playlist id assigned to the selected zone, or empty when unassigned. */
    private selectedPlaylistId = computed<string>(
        () => this.selectedAssignment()?.playlistId ?? '',
    );

    /** Pending (not-yet-uploaded) content blobs for the selected playlist, mapped for the grid. */
    protected pendingForSelectedPlaylist = computed<ScreenContent[]>(() =>
        this.pendingForPlaylist(this.selectedPlaylistId()),
    );

    /** Media-library contents added via the Add Content modal for the selected playlist. */
    protected selectedForSelectedPlaylist = computed<ScreenContent[]>(() =>
        this.selectedForPlaylist(this.selectedPlaylistId()),
    );

    /**
     * The playlist shown in the contents panel — the created one wins over the zone's —
     * with that playlist's added contents and pending uploads appended.
     */
    protected displayPlaylist = computed<DisplayPlaylist | null>(() => {
        const base = this.createdPlaylist() ?? this.selectedPlaylist();
        if (!base) return null;
        return {
            name: base.name,
            contents: [
                ...base.contents,
                ...this.selectedForSelectedPlaylist(),
                ...this.pendingForSelectedPlaylist(),
            ],
        };
    });

    /** Name of the full-screen background zone, for the template bindings. */
    protected readonly backgroundZoneName = BACKGROUND_ZONE_NAME;

    /** Whether the chosen template has a background zone that can take a playlist. */
    protected hasBackground = computed<boolean>(() =>
        this.zones().some((zone) => zone.zoneName === BACKGROUND_ZONE_NAME),
    );

    /** Whether the background zone is the one receiving assignments. */
    protected isBackgroundSelected = computed<boolean>(
        () => this.selectedZoneName() === BACKGROUND_ZONE_NAME,
    );

    /** Number of zones that already have a playlist. */
    protected assignedCount = computed<number>(
        () => this.zones().filter((zone) => !!zone.playlistId).length,
    );

    /** Number of zones the chosen template defines. */
    protected zoneCount = computed<number>(() => this.zones().length);

    /** Label of the selected zone for the picker caption, ending in "Zone". */
    protected zoneLabel = computed<string>(() => {
        const name = this.selectedZoneName();
        if (!name) return 'Zone';
        return /zone$/i.test(name) ? name : `${name} Zone`;
    });

    /**
     * Cover image of a zone's playlist — the first content that has a picture.
     *
     * @param playlistId - The zone's assigned playlist id.
     * @returns The image URL, or an empty string when the playlist shows nothing yet.
     */
    private coverOf(playlistId: string): string {
        if (!playlistId) return '';
        const contents = [
            ...(this.playlistContents()[playlistId] ?? []),
            ...this.selectedForPlaylist(playlistId),
            ...this.pendingForPlaylist(playlistId),
        ];
        for (const content of contents) {
            const blockImage = content.blockItems?.find((item) => item.thumbnail || item.mediaUrl);
            const image =
                content.thumbnail ||
                (content.type === 'IMAGE' ? content.src : '') ||
                blockImage?.thumbnail ||
                blockImage?.mediaUrl ||
                '';
            if (image) return image;
        }
        return '';
    }

    /**
     * One canvas zone for a template zone, positioned as percentages of the screen.
     *
     * @param zone - The template zone to draw.
     * @returns The zone with its assignment, cover and selection state.
     */
    private toCanvasZone(zone: ApiTemplateZone): CanvasZone {
        const playlistId =
            this.zones().find((assignment) => assignment.zoneName === zone.name)?.playlistId ?? '';
        return {
            name: zone.name,
            left: (zone.xPos / TEMPLATE_CANVAS_WIDTH) * 100,
            top: (zone.yPos / TEMPLATE_CANVAS_HEIGHT) * 100,
            width: (zone.width / TEMPLATE_CANVAS_WIDTH) * 100,
            height: (zone.height / TEMPLATE_CANVAS_HEIGHT) * 100,
            assigned: !!playlistId,
            image: this.coverOf(playlistId),
            selected: this.selectedZoneName() === zone.name,
        };
    }

    /** Zones drawn on the canvas — every template zone except the background. */
    protected canvasZones = computed<CanvasZone[]>(() =>
        this.state
            .screenDetails()
            .templateZones.filter((zone) => zone.name !== BACKGROUND_ZONE_NAME)
            .map((zone) => this.toCanvasZone(zone)),
    );

    /** The background zone as drawn behind the others, or null when the template has none. */
    protected background = computed<CanvasZone | null>(() => {
        const zone = this.state
            .screenDetails()
            .templateZones.find((candidate) => candidate.name === BACKGROUND_ZONE_NAME);
        return zone ? this.toCanvasZone(zone) : null;
    });

    /** Whether unassigned-zone errors are revealed (after a blocked Next). */
    protected revealErrors = signal<boolean>(false);

    /** Whether the Create New Playlist modal is open. */
    protected showCreatePlaylistModal = signal<boolean>(false);

    /** Whether the Add Content modal is open. */
    protected showAddContentModal = signal<boolean>(false);

    /** Whether the Media Details modal is open. */
    protected showMediaDetailsModal = signal<boolean>(false);

    /** The content currently shown in the Media Details modal, or `null`. */
    protected selectedMediaItem = signal<ThumbnailItem | null>(null);

    /**
     * The displayed playlist's contents mapped to {@link ThumbnailItem} for the media-details
     * modal (lower-cased type so its video/image preview resolves correctly). Backs the
     * modal's prev/next navigation across the grid.
     */
    protected mediaItems = computed<ThumbnailItem[]>(() =>
        (this.displayPlaylist()?.contents ?? [])
            .filter((content) => !content.pending && !content.isBlock && !content.isChannel)
            .map((content) => this.toMediaItem(content)),
    );

    /**
     * Contents-grid entries: each displayed content paired with its {@link ThumbnailItem}
     * mapping, so `ntv-thumbnail-item` gets a stable pantry-shaped object per row while
     * click handlers keep the original {@link ScreenContent}.
     */
    protected thumbnailEntries = computed<ThumbnailEntry[]>(() =>
        (this.displayPlaylist()?.contents ?? []).map((content) => ({
            content,
            item: this.toMediaItem(content),
        })),
    );

    /** Grid container, observed to compute {@link columnCount} as the panel is resized. */
    private gridContainerRef = viewChild<ElementRef>('contentsGrid');

    /**
     * Number of columns the contents grid currently renders, updated on resize so Blocks split
     * across rows correctly.
     */
    protected columnCount = signal<number>(1);

    /** Id ({@link ScreenContent.id}) of the Block currently hovered, so every row-piece it was
     *  split into dims together rather than just the one piece under the pointer. */
    protected hoveredBlockId = signal<string | null>(null);

    /**
     * The contents grid's render list, laid out across {@link columnCount} columns with each Block
     * split into one piece per row it spans.
     */
    protected gridEntries = computed<GridEntry[]>(() =>
        this.groupThumbnailEntries(this.thumbnailEntries(), this.columnCount()),
    );

    /** Stable autocomplete config for the zone playlist picker. */
    protected readonly playlistConfig: Partial<AutocompleteConfig> = {
        placeholder: 'Select a playlist',
        searchable: true,
        clearable: false,
        maxDisplayItems: 10000,
    };

    /** Validation-tick value at mount — earlier blocks must not pre-redden this view. */
    private readonly baselineTick = this.stepsService.validationTick();

    constructor() {
        /**
         * Fetch contents for every assigned zone playlist that the wizard hasn't already
         * cached — the preview renders all zones at once, not just the selected one.
         */
        effect(() => {
            const playlistIds = new Set(
                this.zones()
                    .map((zone) => zone.playlistId)
                    // Skip locally-created playlists — they have no server contents to fetch.
                    .filter(
                        (playlistId): playlistId is string =>
                            !!playlistId && !playlistId.startsWith(LOCAL_PLAYLIST_ID_PREFIX),
                    ),
            );
            // Read the cache untracked so appending a Show More page doesn't re-run this.
            untracked(() => {
                const cached = this.state.playlistContents();
                for (const playlistId of playlistIds) {
                    if (this.requestedContentIds.has(playlistId) || cached[playlistId]) continue;
                    this.fetchPlaylistContents(playlistId);
                }
            });
        });

        /**
         * Fetch Block detail for every block-type row across every cached playlist's
         * contents that hasn't been resolved yet — a block's own entries already arrive
         * inline on its row (see {@link mapBlockContent}), so this only fills in its
         * authoritative name and totals, and the Duration each entry is set to play for.
         */
        effect(() => {
            const cache = this.state.playlistContents();
            const blockIds = new Set<string>();
            for (const cached of Object.values(cache)) {
                for (const item of cached.items) {
                    if (this.isBlockContent(item) && item.blockId) blockIds.add(item.blockId);
                }
            }
            untracked(() => {
                const known = this.state.blockDetails();
                const knownEntries = this.state.blockEntries();
                for (const blockId of blockIds) {
                    if (this.requestedBlockIds.has(blockId)) continue;
                    if (known[blockId] && knownEntries[blockId]) continue;
                    this.fetchBlockDetail(blockId);
                }
            });
        });

        /**
         * Observes the contents grid and recomputes {@link columnCount} on resize, so
         * {@link gridEntries}'s row-packing always matches the columns the CSS grid is
         * actually drawing.
         */
        effect((onCleanup) => {
            const container = this.gridContainerRef()?.nativeElement;
            if (!container) return;

            const recompute = () => {
                // Read the column count off the rendered grid itself: the SCSS sets it with
                // viewport breakpoints, so estimating it from the panel's width disagrees and
                // splits Blocks across the wrong columns.
                const tracks = window
                    .getComputedStyle(container)
                    .gridTemplateColumns.split(' ')
                    .filter(Boolean).length;
                const safeCols = Math.max(1, tracks);

                untracked(() => {
                    if (this.columnCount() !== safeCols) this.columnCount.set(safeCols);
                });
            };

            const observer = new ResizeObserver(recompute);
            observer.observe(container);
            recompute();
            onCleanup(() => observer.disconnect());
        });

        /** Mirror assignment completeness into the sidebar stepper's `create-screen` status. */
        effect(() => {
            const zones = this.zones();
            const complete = zones.length > 0 && zones.every((zone) => !!zone.playlistId);
            this.stepsService.setStepCompleted('create-screen', complete);
            this.stepsService.setStepError('create-screen', !complete && this.revealErrors());
        });

        /** Reveal the unassigned-zone alert when Next blocks here. */
        effect(() => {
            const tick = this.stepsService.validationTick();
            if (tick <= this.baselineTick) return;
            this.revealErrors.set(true);

        });
    }

    /**
     * Fetches a page of a playlist's contents into the wizard store's cache, flagging it as
     * in flight so the zone's spinner (first page) or the Show More button's loading label
     * (later pages) shows while it lands.
     *
     * @param playlistId - The real (non-local) playlist id to load.
     * @param page - 1-indexed contents page; pages past the first are appended.
     * @returns {void}
     */
    private fetchPlaylistContents(playlistId: string, page = 1): void {
        const append = page > 1;
        this.requestedContentIds.add(playlistId);
        this.setContentsLoading(playlistId, !append);
        this.setLoadingMoreContents(playlistId, append);

        this.playlistsService
            .getPlaylistContents(playlistId, { page, limit: PLAYLIST_CONTENTS_PAGE_LIMIT })
            .pipe(
                catchError((error: unknown) => {
                    Logger.error(
                        'AssignPlaylistComponent',
                        'error loading playlist contents',
                        error,
                    );
                    // Only a failed first page is worth retrying — a failed Show More keeps
                    // what already landed so the effect doesn't refetch the whole playlist.
                    if (!append) this.requestedContentIds.delete(playlistId);
                    this.setContentsLoading(playlistId, false);
                    this.setLoadingMoreContents(playlistId, false);
                    return EMPTY;
                }),
                takeUntilDestroyed(this.destroyRef),
            )
            .subscribe((res) => {
                this.state.setPlaylistContents(
                    playlistId,
                    res.data?.playlistContents ?? [],
                    res.meta?.pagination ?? null,
                    append,
                );
                this.setContentsLoading(playlistId, false);
                this.setLoadingMoreContents(playlistId, false);
            });
    }

    /**
     * Fetches a Block's name and totals, and its saved entries, into wizard state. No loading flag
     * is needed, since the card already renders from the entries on its own row.
     *
     * @remarks
     * The saved entries carry the Duration each item is set to play for inside the Block — the
     * entries inline on the playlist row are the media and channel records themselves, so a
     * channel there reports its full length (see {@link mapBlockContent}).
     *
     * @param blockId - The block to resolve.
     * @returns {void}
     */
    private fetchBlockDetail(blockId: string): void {
        this.requestedBlockIds.add(blockId);

        forkJoin({
            block: this.blocksService.getBlockById(blockId).pipe(
                map((res): ApiBlock | null => res.data ?? null),
                catchError(() => of(null)),
            ),
            entries: this.blocksService
                .getBlockContents(blockId)
                .pipe(catchError(() => of<ApiBlockContent[]>([]))),
        })
            .pipe(takeUntilDestroyed(this.destroyRef))
            .subscribe(({ block, entries }) => {
                if (block) this.state.setBlockDetails({ [blockId]: block });
                this.state.setBlockEntries({ [blockId]: entries });
            });
    }

    /**
     * Whether a playlist-content row is a Block rather than a single media or channel entry.
     *
     * @param content - The playlist-content row.
     * @returns Whether the row's `contentType` is `block`.
     */
    private isBlockContent(content: ApiPlaylistContent): boolean {
        return String(content.contentType).toLowerCase() === 'block';
    }

    /**
     * Lays entries out across `totalCols` columns. A plain item takes one column; a Block takes one
     * per item (two for a channel) and is split into a new piece whenever the row runs out of
     * space.
     *
     * @param entries - {@link thumbnailEntries}, in playlist order.
     * @param totalCols - The grid's current column count ({@link columnCount}).
     * @returns One entry per plain content item, and one per Block row-piece.
     */
    private groupThumbnailEntries(entries: ThumbnailEntry[], totalCols: number): GridEntry[] {
        const cols = Math.max(1, totalCols);
        const result: GridEntry[] = [];
        let track = 1;

        for (const entry of entries) {
            const { content } = entry;

            if (!content.isBlock) {
                track = track > cols ? 1 : track;

                result.push({ kind: 'content', key: content.id, content, item: entry.item });
                track = track >= cols ? 1 : track + 1;
                continue;
            }

            const blockItems = content.blockItems ?? [];
            if (!blockItems.length) {
                track = track > cols ? 1 : track;
                result.push({
                    kind: 'block',
                    key: `${content.id}-${result.length}`,
                    content,
                    items: [],
                    part: 'whole',
                    columns: 1,
                });
                track = track >= cols ? 1 : track + 1;
                continue;
            }

            let groupItems: BlockCardItem[] = [];
            let rowSpan = 0;
            let isFirstPart = true;

            blockItems.forEach((subItem, index) => {
                let itemSpan = subItem.type === 'channel' ? 2 : 1;
                if (itemSpan > cols) itemSpan = cols;

                if (track + itemSpan - 1 > cols) {
                    // Nothing placed on this row yet: wrap the whole Block to the next row
                    // rather than emitting an empty piece.
                    if (groupItems.length) {
                        result.push({
                            kind: 'block',
                            key: `${content.id}-${result.length}`,
                            content,
                            items: groupItems,
                            part: isFirstPart ? 'start' : 'middle',
                            columns: rowSpan,
                        });
                        isFirstPart = false;
                    }
                    track = 1;
                    groupItems = [];
                    rowSpan = 0;
                }

                groupItems.push(subItem);
                rowSpan += itemSpan;
                track += itemSpan;

                if (index === blockItems.length - 1) {
                    result.push({
                        kind: 'block',
                        key: `${content.id}-${result.length}`,
                        content,
                        items: groupItems,
                        part: isFirstPart ? 'whole' : 'end',
                        columns: rowSpan,
                    });
                }
            });

            if (track > cols) track = 1;
        }

        return result;
    }

    /**
     * Pulls the next contents page for the selected zone's playlist and appends it to the grid.
     *
     * @returns {void}
     */
    protected loadMoreContents(): void {
        const playlistId = this.selectedAssignment()?.playlistId;
        if (!playlistId || this.loadingMoreContentIds().has(playlistId)) return;
        const pagination = this.state.playlistContents()[playlistId]?.pagination;
        if (!pagination?.hasNextPage) return;
        this.fetchPlaylistContents(playlistId, pagination.page + 1);
    }

    /**
     * Marks a playlist's contents fetch as in flight or settled.
     *
     * @param playlistId - The playlist being fetched.
     * @param loading - True while the request is in flight.
     * @returns {void}
     */
    private setContentsLoading(playlistId: string, loading: boolean): void {
        this.loadingContentIds.update((ids) => this.toggleId(ids, playlistId, loading));
    }

    /**
     * Marks a playlist's Show More fetch as in flight or settled.
     *
     * @param playlistId - The playlist whose next page is being fetched.
     * @param loading - True while the request is in flight.
     * @returns {void}
     */
    private setLoadingMoreContents(playlistId: string, loading: boolean): void {
        this.loadingMoreContentIds.update((ids) => this.toggleId(ids, playlistId, loading));
    }

    /**
     * Returns a copy of an id set with one id added or removed.
     *
     * @param ids - The current set.
     * @param id - The id to toggle.
     * @param present - True to include the id, false to drop it.
     * @returns The updated set.
     */
    private toggleId(ids: ReadonlySet<string>, id: string, present: boolean): ReadonlySet<string> {
        const next = new Set(ids);
        if (present) next.add(id);
        else next.delete(id);
        return next;
    }

    /**
     * Pending (not-yet-uploaded) content blobs held against a playlist, mapped for display.
     *
     * @param playlistId - The playlist whose held uploads to map.
     * @returns The playlist's pending uploads as contents-grid items.
     */
    private pendingForPlaylist(playlistId: string): ScreenContent[] {
        const pending = playlistId ? (this.state.pendingUploads()[playlistId] ?? []) : [];
        return pending.map((upload) => ({
            id: upload.id,
            title: upload.title,
            type: upload.type,
            src: upload.previewUrl,
            // A video's object URL can't render in the thumbnail's <img>, so videos preview
            // from their captured poster frame and fall through to the pantry's placeholder
            // until it lands (or when the frame couldn't be captured at all).
            thumbnail: upload.type === 'VIDEO' ? upload.thumbnailUrl : upload.previewUrl,
            pending: true,
        }));
    }

    /**
     * Media-library contents added via the Add Content modal against a playlist.
     *
     * @param playlistId - The playlist whose added contents to map.
     * @returns The playlist's added contents as contents-grid items.
     */
    private selectedForPlaylist(playlistId: string): ScreenContent[] {
        const selected = playlistId ? (this.state.selectedContents()[playlistId] ?? []) : [];
        return selected.map((content) => ({
            // The per-entry id, not the content id — the same content may appear twice,
            // and the grid's `track` and remove button both key off this.
            id: content.instanceId,
            title: content.title,
            type: content.type as PlaylistContent['type'],
            src: content.src,
            thumbnail: content.thumbnail,
            ownerName: content.ownerName,
            createdByClientType: content.createdByClientType,
            size: content.size,
            durationText: content.duration,
            createdAt: content.createdAt,
        }));
    }

    /**
     * Selects the zone the user clicked in the template preview.
     *
     * @param zoneId - The clicked zone's id (the zone name).
     * @returns {void}
     */
    protected onZoneSelected(zoneId: string): void {
        this.clickedZoneName.set(zoneId);
    }

    /**
     * Writes the selected zone's playlist choice into the draft.
     *
     * @remarks
     * Reads the name off the picked option rather than looking it up: the picker holds only
     * the pages loaded so far, so there is no full list to resolve against. Inline-created
     * drafts still resolve from wizard state, whose name is authoritative over the label.
     *
     * @param event - The picker's selection change (carries the id and the picked option).
     * @returns {void}
     */
    protected onPlaylistSelected(event: AutocompleteChangeEvent): void {
        const zoneName = this.selectedZoneName();
        if (!zoneName) return;

        const option = Array.isArray(event.option) ? event.option[0] : event.option;
        const playlistId = event.value ? String(event.value) : '';
        const playlistName = playlistId
            ? (this.state.createdPlaylists()[playlistId]?.name ?? option?.label ?? '')
            : '';
        this.state.assignZonePlaylist(zoneName, playlistId, playlistName);
    }

    /**
     * Opens the Create New Playlist modal.
     *
     * @returns {void}
     */
    protected openCreatePlaylistModal(): void {
        this.showCreatePlaylistModal.set(true);
    }

    /**
     * Closes the Create New Playlist modal.
     *
     * @returns {void}
     */
    protected onCreatePlaylistModalClose(): void {
        this.showCreatePlaylistModal.set(false);
    }

    /**
     * Handles a confirmed new playlist from the modal.
     *
     * @remarks
     * Persisting via the playlists API lands in a later phase (see class `@remarks`); for
     * now the playlist is added to wizard state under a synthetic local id so it survives
     * step navigation, then assigned to the selected zone so the picker autofills it and
     * the zone counts as done. Adding is additive — every playlist created during the
     * wizard stays in the picker, whichever zone it was created from.
     *
     * @param form - The name/description entered in the modal.
     * @returns {void}
     */
    protected onCreatePlaylist(form: CreatePlaylistForm): void {
        const zoneName = this.selectedZoneName();
        if (zoneName) {
            const id = `${LOCAL_PLAYLIST_ID_PREFIX}${uuidv4()}`;
            this.state.setCreatedPlaylist({
                id,
                name: form.name,
                description: form.description,
            });
            this.state.assignZonePlaylist(zoneName, id, form.name);
        }
        this.showCreatePlaylistModal.set(false);
    }

    /**
     * Opens the Add Content modal.
     *
     * @returns {void}
     */
    protected openAddContentModal(): void {
        this.showAddContentModal.set(true);
    }

    /**
     * Closes the Add Content modal.
     *
     * @returns {void}
     */
    protected onAddContentModalClose(): void {
        this.showAddContentModal.set(false);
    }

    /**
     * Holds the media-library contents chosen in the Add Content modal against the
     * selected zone's playlist so they render in the contents grid; the actual
     * assignment is deferred to final submit (Phase 9).
     *
     * @param contents - The selected media-library contents.
     * @returns {void}
     */
    protected onContentsAdded(contents: NewScreenSelectedContent[]): void {
        this.state.addSelectedContents(this.selectedPlaylistId(), contents);
        this.showAddContentModal.set(false);
    }

    /**
     * Removes a content item from the newly-created playlist's contents grid.
     *
     * @remarks
     * Front-end only — the item is dropped from the wizard draft (a held blob or a
     * media-library pick); nothing is deleted server-side, and media already in the
     * library is left untouched. Removal is playlist-wide: every zone showing this
     * playlist loses the item, which is the same playlist in each of them.
     *
     * @param content - The grid content item to remove.
     * @returns {void}
     */
    protected removeContent(content: ScreenContent): void {
        const playlistId = this.selectedPlaylistId();
        if (!playlistId) return;
        if (content.pending) {
            this.state.removePendingUpload(playlistId, content.id);
            return;
        }
        this.state.removeSelectedContent(playlistId, content.id);
    }

    /**
     * Tracks which Block is hovered, by its {@link ScreenContent.id}, so every row-piece it was
     * split into (see {@link groupThumbnailEntries}) dims together via `app-block-card`'s `active`
     * input, rather than just the one piece the pointer happens to be over.
     *
     * @param blockContentId - The hovered Block row's id, i.e. `entry.content.id`.
     * @param hovered - Whether the pointer entered (`true`) or left (`false`) that piece.
     * @returns {void}
     */
    protected onBlockHover(blockContentId: string, hovered: boolean): void {
        this.hoveredBlockId.set(hovered ? blockContentId : null);
    }

    /**
     * Maps a contents-grid item to a {@link ThumbnailItem} for the media-details modal,
     * lower-casing the type so its image/video preview resolves and mirroring `title`
     * onto `name` for the details panel.
     *
     * @param content - The grid content item.
     * @returns The thumbnail-item shape consumed by the modal.
     */
    private toMediaItem(content: ScreenContent): ThumbnailItem {
        return {
            ...content,
            name: content.title,
            type: String(content.type ?? 'image').toLowerCase() as ThumbnailItem['type'],
            duration:
                content.durationText ??
                (content.duration != null ? String(content.duration) : undefined),
        } as ThumbnailItem;
    }

    /**
     * Opens the media-details modal for the clicked content.
     *
     * @param content - The clicked grid content item.
     * @returns {void}
     */
    protected openMediaDetails(content: ScreenContent): void {
        // Pending uploads aren't in the media library yet, and a Block or Channel card has
        // no single-asset detail view to show.
        if (content.pending || content.isBlock || content.isChannel) return;
        this.selectedMediaItem.set(this.toMediaItem(content));
        this.showMediaDetailsModal.set(true);
    }

    /**
     * Switches the media-details modal to a prev/next item.
     *
     * @param item - The item navigated to.
     * @returns {void}
     */
    protected onMediaNavigate(item: ThumbnailItem): void {
        this.selectedMediaItem.set(item);
    }

    /**
     * Closes the media-details modal.
     *
     * @returns {void}
     */
    protected onMediaModalClose(): void {
        this.showMediaDetailsModal.set(false);
    }

    /**
     * Opens the media uploader (deferred mode — files are held as blobs, not uploaded).
     *
     * @returns {void}
     */
    protected openUploader(): void {
        this.showUploader.set(true);
    }

    /**
     * Holds the files chosen in the uploader as pending blobs against the selected zone's
     * playlist, so they render in the contents grid immediately. The physical upload is
     * deferred to final submit (Phase 9) — see the class `@remarks`.
     *
     * @param files - The selected files (each carrying its local blob).
     * @returns {void}
     */
    protected onFilesDeferred(files: UploadFile[]): void {
        const playlistId = this.selectedPlaylistId();
        if (!playlistId || files.length === 0) return;
        const uploads = files
            .filter((file) => !!file.file)
            .map((file) => this.toPendingUpload(file));
        this.state.addPendingUploads(playlistId, uploads);
        this.captureVideoThumbnails(playlistId, uploads);
    }

    /**
     * Captures a poster frame for each deferred video and patches it onto its pending upload.
     *
     * @remarks
     * Deliberately fire-and-forget: the uploads are already in the grid, and each poster
     * fills in as its capture resolves. A video that can't be decoded simply keeps the
     * placeholder.
     *
     * @param playlistId - The playlist the uploads were added to.
     * @param uploads - The pending uploads just added.
     * @returns {void}
     */
    private captureVideoThumbnails(playlistId: string, uploads: PendingUpload[]): void {
        for (const upload of uploads) {
            if (upload.type !== 'VIDEO') continue;
            getVideoThumbnail(upload.file)
                .then((thumbnailUrl) => {
                    if (thumbnailUrl) {
                        this.state.setPendingUploadThumbnail(playlistId, upload.id, thumbnailUrl);
                    }
                })
                .catch((error: unknown) =>
                    Logger.warn(
                        'AssignPlaylistComponent',
                        'unable to capture video thumbnail',
                        error,
                    ),
                );
        }
    }

    /**
     * Maps a selected upload file to a {@link PendingUpload}, minting a preview object URL.
     *
     * @remarks
     * `fileName` is built from the uploader's sanitized stem, not `File.name` — matching
     * what the Media Library sends so the resulting S3 key stays URL-safe. `fileType` gets
     * the same normalization the uploader applies on its non-deferred path.
     *
     * @param file - The selected file with its local blob.
     * @returns The pending upload descriptor held in wizard state.
     */
    private toPendingUpload(file: UploadFile): PendingUpload {
        return {
            id: uuidv4(),
            title: file.currentName,
            fileName: file.extension ? `${file.currentName}.${file.extension}` : file.currentName,
            fileType: normalizeFileType(file.mimeType, file.extension),
            type: getMediaType(file) === 'video' ? 'VIDEO' : 'IMAGE',
            file: file.file,
            previewUrl: URL.createObjectURL(file.file),
        };
    }

    /**
     * Maps a dealer playlist row to a picker option.
     *
     * @param playlist - The playlist row from `GET /api/dealers/:id/playlists`.
     * @returns The mapped autocomplete option.
     */
    private toPlaylistOption(playlist: ApiPlaylist): AutocompleteOption {
        return {
            label: playlist.playlistName,
            value: playlist.playlistId,
        };
    }

    /**
     * Maps an API playlist-content row to the grid's {@link ScreenContent} shape,
     * carrying the full media details (owner, size, upload date) from its first content
     * so the media-details modal can display them.
     *
     * @param content - The playlist-content row from `GET /api/playlists/:id/contents`.
     * @returns The mapped content item.
     */
    private mapPlaylistContent(content: ApiPlaylistContent): ScreenContent {
        if (this.isBlockContent(content) && content.blockId) {
            return this.mapBlockContent(content);
        }

        const media = content.contents?.[0];
        const isChannel = !!content.channelId;
        const durationSeconds = content.duration ?? media?.duration;
        return {
            id: content.playlistContentId,
            title: media?.title ?? '',
            type: isChannel ? 'FEED' : this.resolvePlaylistContentType(content, media),
            src: media?.url ?? '',
            // Same rule as every content page — no poster while the video is still converting
            thumbnail: media ? getThumbnailToShow(media) : '',
            duration: durationSeconds,
            ownerName: media?.ownerName,
            createdByClientType: media?.createdByClientType,
            size:
                media?.fileSize != null ? new FileSizePipe().transform(media.fileSize) : undefined,
            durationText: durationSeconds != null ? `${durationSeconds}s` : undefined,
            createdAt: media?.createdAt,
            isChannel,
            scheduleColor: this.scheduleColorOf(content),
        };
    }

    /**
     * Colour a playlist-content row is painted in for its schedule, the same way the Single
     * Playlist Page works it out: gray for Default Play, green for Active, orange for a future
     * schedule, red for Do Not Play or an ended schedule.
     *
     * @param content - The playlist-content row.
     * @returns The colour, as the Block card's colour presets name it.
     */
    private scheduleColorOf(content: ApiPlaylistContent): BlockCardColor {
        return SCHEDULE_TONE_COLORS[getScheduleTone(content.schedules?.[0])];
    }

    /**
     * Groups a Block's saved entry durations by the media or channel they play, in play order, so
     * an item listed twice takes each of its durations in turn.
     *
     * @param entries - The Block's saved entries.
     * @returns The positive durations, keyed by media or channel id.
     */
    private toSavedDurations(entries: ApiBlockContent[]): Map<string, number[]> {
        const durations = new Map<string, number[]>();

        [...entries]
            .sort((a, b) => a.sequence - b.sequence)
            .forEach((entry) => {
                const id = entry.channelId || entry.contentId;
                const duration = Number(entry.duration);
                if (!id || !(duration > 0)) return;
                durations.set(id, [...(durations.get(id) ?? []), duration]);
            });

        return durations;
    }

    /**
     * Maps a `block`-type playlist-content row to a grid card, using its first entry as the
     * thumbnail and `GET /api/blocks/{id}`'s own `totalDuration` as the total — it already
     * accounts for the channel's set duration and each entry's default, unlike summing the
     * entries' own `duration` fields client-side, which undercounts images that have none set.
     *
     * Each item plays for its saved entry's Duration, as on the Single Playlist Page — the
     * entries inline on the row are the media and channel records themselves, so a channel's
     * `duration` there is the whole channel's length.
     *
     * @param content - The block-type playlist-content row.
     * @returns The mapped content item.
     */
    private mapBlockContent(content: ApiPlaylistContent): ScreenContent {
        const entries = content.contents ?? [];
        const representative = entries[0];
        const block = this.state.blockDetails()[content.blockId as string];
        const savedDurations = this.toSavedDurations(
            this.state.blockEntries()[content.blockId as string] ?? [],
        );
        const metadataName = content.metadata?.['name'];
        const items = entries.map((entry) => {
            const item = this.toBlockCardItem(entry);
            const saved = savedDurations.get(item.id)?.shift();
            return saved ? { ...item, duration: saved } : item;
        });
        const entriesDuration = items.reduce((sum, item) => sum + (item.duration ?? 0), 0);
        const durationSeconds = block?.totalDuration ?? (entriesDuration || content.duration);

        return {
            id: content.playlistContentId,
            title:
                block?.blockName ||
                (typeof metadataName === 'string' && metadataName
                    ? metadataName
                    : 'Untitled Block'),
            type: this.resolvePlaylistContentType(content, representative),
            src: representative?.url ?? '',
            thumbnail: representative?.thumbnail ?? representative?.url ?? '',
            duration: durationSeconds,
            durationText: durationSeconds != null ? `${durationSeconds}s` : undefined,
            createdAt: representative?.createdAt,
            isBlock: true,
            blockId: content.blockId as string,
            blockItemCount: items.length || block?.totalContent || 0,
            blockItems: items,
            scheduleColor: this.scheduleColorOf(content),
        };
    }

    /**
     * Maps one of a Block's own entries — image, video or channel — to the
     * `app-block-card` item shape.
     *
     * @param entry - The media or channel entry (`content.contents[n]`).
     * @returns The entry as a {@link BlockCardItem}.
     */
    private toBlockCardItem(entry: ApiPlaylistContent['contents'][number]): BlockCardItem {
        const channelEntry = entry as {
            channelId?: string;
            name?: string;
            channelName?: string;
            thumbnailUrl?: string;
        };
        const channelId = channelEntry.channelId;
        const isChannelEntry = !!channelId;
        return {
            id: entry.contentId || channelId || '',
            name:
                entry.title ||
                entry.fileName ||
                channelEntry.name ||
                channelEntry.channelName ||
                (isChannelEntry ? 'Untitled' : ''),
            type: isChannelEntry
                ? 'channel'
                : getContentType(entry.fileType ?? entry.fileName) === 'video'
                  ? 'video'
                  : 'image',
            thumbnail: isChannelEntry
                ? (entry.thumbnail ?? channelEntry.thumbnailUrl ?? '')
                : getThumbnailToShow(entry),
            mediaUrl: entry.url,
            duration: entry.duration,
        };
    }

    /**
     * Resolves a playlist-content row's pantry type from its media file.
     *
     * The API `contentType` is a coarse `media` bucket, so videos would otherwise fall
     * through to `IMAGE`. We inspect the underlying media's `fileType`/`fileName` to detect
     * videos, and only fall back to the `contentType` switch for feed/text/filler/image.
     *
     * @param content - The playlist-content row.
     * @param media - Its first underlying media content (if any).
     * @returns The matching pantry type.
     */
    private resolvePlaylistContentType(
        content: ApiPlaylistContent,
        media: ApiPlaylistContent['contents'][number] | undefined,
    ): PlaylistContent['type'] {
        const fileType = media?.fileType ?? media?.fileName;
        if (fileType && getContentType(fileType) === 'video') {
            return 'VIDEO';
        }
        return this.toPlaylistContentType(content.contentType);
    }

    /**
     * Normalizes the API `contentType` to the pantry content type union.
     *
     * @param contentType - Raw content type (e.g. `image`, `video`).
     * @returns The matching pantry type, defaulting to `IMAGE`.
     */
    private toPlaylistContentType(contentType: string): PlaylistContent['type'] {
        switch (contentType?.toUpperCase()) {
            case 'VIDEO':
                return 'VIDEO';
            case 'FEED':
                return 'FEED';
            case 'TEXT':
                return 'TEXT';
            case 'FILLER':
                return 'FILLER';
            default:
                return 'IMAGE';
        }
    }
}
