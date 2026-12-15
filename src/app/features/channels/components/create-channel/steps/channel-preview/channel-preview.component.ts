/** Angular Imports */
import { DatePipe, isPlatformBrowser } from '@angular/common';
import {
    afterNextRender,
    ChangeDetectionStrategy,
    ChangeDetectorRef,
    Component,
    computed,
    effect,
    ElementRef,
    inject,
    input,
    model,
    NgZone,
    output,
    PLATFORM_ID,
    signal,
    untracked,
    viewChild,
} from '@angular/core';
import { DomSanitizer, SafeHtml } from '@angular/platform-browser';
import { Router } from '@angular/router';
import { take } from 'rxjs/operators';

/** Core imports */
import { ChannelCreationStateService, ChannelService } from '@core';
import { AuthService } from '@core/services/auth/auth.service';

/** Component imports */
import {
    Button,
    CarouselAutoplay,
    FILE_ICONS as PANTRY_FILE_ICONS,
    ThumbnailItem,
    ThumbnailTag,
} from '@ntv360/component-pantry';

/** Local Imports */
import { CHANNEL_PREVIEW_CONSTANTS, GENRE_LAYOUT_CONSTANTS } from '@features/channels/constants';
import { ExtendedCarouselItem, GenreInfo } from '@features/channels/interfaces';
import {
    computePreviewThumbnailColumns,
    computePreviewThumbnailSurfaceHeight,
    estimateGenrePillWidth,
    fitGenresToRow,
    formatRunningTime,
    isCreateChannelStepStacked,
} from '@features/channels/utils';
import { ChannelLibraryGalleryComponent } from '@shared/components/channel-library-gallery/channel-library-gallery.component';
import { FILE_ICONS } from '@shared/constants/file-icons';
import { OverlayPopoverDirective } from '@shared/directives';
import { UIChannelLibraryItem } from '@shared/interfaces';
import {
    formatBytes,
    formatDurationHHMMSS,
    formatShortDuration,
    looksLikeUuidToken,
    parseContentDurationToSeconds,
} from './channel-preview.utils';

/**
 * Channel Preview Component
 * Displays a preview of selected content in a carousel
 */
@Component({
    selector: 'app-channel-preview',
    imports: [
        Button,
        ChannelLibraryGalleryComponent,
        DatePipe,
        ThumbnailTag,
        OverlayPopoverDirective,
    ],
    templateUrl: './channel-preview.component.html',
    styleUrl: './channel-preview.component.scss',
    changeDetection: ChangeDetectionStrategy.OnPush,
    host: {
        '(keydown)': 'onHostKeydown($event)',
        '(document:click)': 'onDocumentClick($event)',
        '(window:resize)': 'onWindowResize()',
        '(click)': 'onHostClickCapture($event)',
    },
})
export class ChannelPreviewComponent {
    // ─── Services ────────────────────────────────────────────────────────────

    /** State Service */
    private readonly stateService = inject(ChannelCreationStateService);
    /** Channel Service */
    private readonly channelService = inject(ChannelService);
    /** Sanitizer */
    private readonly sanitizer = inject(DomSanitizer);
    /** Cdr */
    private readonly cdr = inject(ChangeDetectorRef);
    /** Ng Zone */
    private readonly ngZone = inject(NgZone);
    /** Platform Id */
    private readonly platformId = inject(PLATFORM_ID);
    /** Router, used to build the single content page URL */
    private readonly router = inject(Router);

    /** Signed-in user, named as the uploader of files added in this wizard. */
    private readonly authService = inject(AuthService);

    /** Host element ref — used to detect duration-input focus for keydown interception */
    private readonly elRef = inject(ElementRef<HTMLElement>);

    // ─── Host listeners ──────────────────────────────────────────────────────

    /**
     * @public
     * @definition Stops keydown propagation when the duration input is focused so parent handlers (e.g. carousel) do not run
     * @description Stops keydown propagation when the duration input is focused so parent handlers (e.g. carousel) do not run
     * @param event - Native keydown event
     * @returns void
     */
    public onHostKeydown(event: KeyboardEvent): void {
        const inputEl = this.durationInputEl;
        if (inputEl && document.activeElement === inputEl) {
            event.stopPropagation();
            event.stopImmediatePropagation();
        }
    }

    /**
     * @public
     * @definition Routes a click on a gallery tile's injected remove overlay to onGalleryItemDelete; the gallery renders tiles internally, so this listens at the host rather than templating a per-tile handler
     * @description Routes a click on a gallery tile's injected remove overlay to onGalleryItemDelete; the gallery renders tiles internally, so this listens at the host rather than templating a per-tile handler
     * @param event - Native click event
     * @returns void
     */
    public onHostClickCapture(event: MouseEvent): void {
        const target = event.target as HTMLElement | null;
        const removeBtn = target?.closest<HTMLElement>('.channel-preview__gallery-remove');
        if (!removeBtn) return;

        event.stopPropagation();
        event.preventDefault();

        const tileHost = removeBtn.closest<HTMLElement>('ntv-thumbnail-item');
        if (!tileHost) return;

        const host = this.elRef.nativeElement as HTMLElement;
        const tiles = Array.from(host.querySelectorAll<HTMLElement>('ntv-thumbnail-item'));
        const index = tiles.indexOf(tileHost);
        const item = this.items()[index];
        if (item) this.onGalleryItemDelete({ id: String(item.id) } as UIChannelLibraryItem);
    }

    /**
     * @public
     * @definition Resets in-progress duration editing when the user clicks outside the field
     * @description Resets in-progress duration editing when the user clicks outside the field
     * @param event - Native click event from the document
     * @returns void
     */
    public onDocumentClick(event: MouseEvent): void {
        const clickTarget = event.target as Node | null;
        const clickedInsideComponent =
            !!clickTarget && this.elRef.nativeElement.contains(clickTarget);
        if (clickedInsideComponent) return;

        const inputEl = this.durationInputEl;
        if (inputEl && document.activeElement !== inputEl && this.isDurationEditing()) {
            this.editingDurationItemId.set(null);
            this.editingDurationValue.set('');
            this.durationInputError.set('');
            this.isDurationEditing.set(false);
            this.isSettingDuration.set(false);
        }
    }

    /** Portrait / vertical monitor — stacked carousel and detail layout */
    public readonly isLayoutStacked = signal(true);

    /** Responsive carousel thumbnail columns */
    public readonly thumbnailColumns = signal(4);

    /** Responsive height for the thumbnail strip */
    public readonly thumbnailSurfaceHeight = signal('22rem');

    /**
     * Main preview media height — adapts to asset type and viewport.
     *
     * @remarks
     * The wide layout matches the design's 250px. Bound to both `customMainPanelHeight` and
     * `mainPanelHeight` in the template — the pantry reads the latter as the media's max-height
     * (via the `--main-panel-height` CSS var) and the former as the value handed to the inner
     * `ntv-thumbnail-preview`; both are kept equal so neither disagrees with the other.
     *
     * @remarks
     * At 250px, a card shorter than roughly 620px (few thumbnails, so the row both columns
     * stretch to match is short) leaves too little room for the overview's title, genres,
     * description, Duration/Size box and — for images — the duration field. `.preview--expanded`
     * clips overflow rather than scrolling it, so on a short card the bottom of that content
     * would be cut off rather than pushed below the fold — see the `.preview--expanded` override
     * in this component's stylesheet, which turns that clip into a scroll instead.
     */
    public readonly customMainPanelHeight = computed(() => {
        const isImage = this.previewMediaTypeLabel() === 'Image';
        const stacked = this.isLayoutStacked();
        if (!stacked) return '250px';
        return isImage ? '14rem' : '18rem';
    });

    /**
     * @public
     * @definition Recomputes responsive layout on resize
     * @description Recomputes responsive layout on resize
     * @returns void
     */
    public onWindowResize(): void {
        this.updateResponsiveLayout();
    }

    /**
     * @private
     * @definition Updates carousel column count and thumbnail surface height from the viewport
     * @description Updates carousel column count and thumbnail surface height from the viewport
     * @returns void
     */
    private updateResponsiveLayout(): void {
        if (!isPlatformBrowser(this.platformId)) return;
        const stacked = isCreateChannelStepStacked();
        const width = window.innerWidth;
        this.isLayoutStacked.set(stacked);
        this.thumbnailColumns.set(computePreviewThumbnailColumns(width, stacked));
        this.thumbnailSurfaceHeight.set(computePreviewThumbnailSurfaceHeight(width, stacked));
    }

    // ─── Inputs / Outputs ────────────────────────────────────────────────────

    /** Whether this step is currently active/visible */
    public readonly isActive = input<boolean>(false);

    /** Autoplay control for the carousel */
    public readonly autoplayMode = input<CarouselAutoplay>('normal');

    /** Resolved autoplay mode for the carousel, paused while duration editing is active */
    public readonly resolvedAutoplayMode = computed<CarouselAutoplay>(() =>
        this.isSettingDuration() || this.isDurationEditing() ? 'none' : this.autoplayMode(),
    );

    /** Carousel items — two-way binding with model() */
    public readonly items = model<ExtendedCarouselItem[]>([]);

    /** Emits when the user clicks Continue on the success modal */
    public readonly successModalContinue = output();

    // ─── State signals ───────────────────────────────────────────────────────

    /** Default display duration (seconds) for non-video assets */
    public readonly appDuration = signal<number>(CHANNEL_PREVIEW_CONSTANTS.DEFAULT_APP_DURATION);

    /** Visibility of the post-create success modal */
    public readonly showSuccessModal = signal<boolean>(false);

    /** Whether carousel thumbnails are in drag-to-reorder mode */
    public readonly isDraggable = signal<boolean>(false);

    /** ID of the item whose duration is currently being edited */
    public readonly editingDurationItemId = signal<string | null>(null);

    /** Whether the duration editor is currently open */
    public readonly isDurationEditing = signal<boolean>(false);

    /** Buffered raw string while user types a new duration value */
    public readonly editingDurationValue = signal<string>('');

    /** Inline validation message for the image duration field (e.g. zero not allowed) */
    public readonly durationInputError = signal<string>('');

    /** Whether the "Show more" genre overflow popover is open. */
    public readonly genrePopoverOpen = signal<boolean>(false);

    /** Measured width (px) of the genre row, used to fit pills plus a reserved "+N More" slot. */
    public readonly genreRowWidth = signal<number>(0);

    /** Helper to indicate when a duration is being manually set - used for autoplay pausing */
    private readonly isSettingDuration = signal<boolean>(false);

    // ─── Private state ───────────────────────────────────────────────────────

    /** Snapshot of items taken when entering reorder mode — restored on cancel */
    private readonly reorderSnapshot = signal<ExtendedCarouselItem[]>([]);

    /** True when the order differs from the one before Reorder Contents was clicked. */
    public readonly hasOrderChanged = computed<boolean>(() => {
        if (!this.isDraggable()) return false;
        const before = this.reorderSnapshot();
        return this.items().some((item, index) => String(item.id) !== String(before[index]?.id));
    });

    /** Timer driving autoplay's advance to the next item */
    private autoplayTimer: ReturnType<typeof setTimeout> | undefined;

    /** genre id → display info, populated once from the API */
    private readonly genreLabelsMap = signal<
        Map<string, { genreName?: string; bgColor?: string; textColor?: string }>
    >(new Map());

    /** Icon cache — avoids re-sanitising the same SVG string on every CD cycle */
    private readonly iconCache = new Map<string, SafeHtml>();

    // ─── View children ───────────────────────────────────────────────────────

    /** Reference to the genre wrap, used to measure its available width for the row's own fit. */
    public readonly genreWrapRef = viewChild<ElementRef<HTMLElement>>('genreWrap');

    /** Id of the item currently shown in the media preview panel; robust across reordering. */
    public readonly selectedItemId = signal<string | null>(null);

    /** Live item resolved from `selectedItemId`, used by the preview panel and footer. */
    public readonly activeCarouselItem = computed<ExtendedCarouselItem | null>(() => {
        const items = this.items();
        const id = this.selectedItemId();
        return items.find((item) => String(item.id) === id) ?? items[0] ?? null;
    });

    /**
     * Whether the previewed item has a single content page. Items uploaded in this wizard are
     * still `pending-` blobs until the channel is submitted, so they have no page yet.
     */
    public readonly canOpenActiveItem = computed<boolean>(() => {
        const id = String(this.activeCarouselItem()?.id ?? '');
        return id.length > 0 && !id.startsWith('pending-');
    });

    /** Items mapped to the shape expected by `app-channel-library-gallery`. */
    public readonly galleryItems = computed<UIChannelLibraryItem[]>(() =>
        this.items().map((item) => {
            const isVideo = item.type === 'video';
            // `durationRaw` is the source asset's real playback length — meaningful for video,
            // but for images it's often a stray `0` from the content API's own metadata. `0` is
            // not null/undefined, so `??` would lock onto it instead of falling through to the
            // per-item assigned duration (customDuration, or the app default) — so it's only
            // consulted for video here.
            const raw = isVideo
                ? (item.durationRaw ?? item.duration)
                : (item.customDuration ?? item.duration);

            return {
                id: String(item.id),
                title: item.name ?? '',
                thumbnailUrl: item.thumbnail ?? '',
                mediaType: isVideo ? ('video' as const) : ('image' as const),
                duration: parseContentDurationToSeconds(raw as string | number | undefined | null),
                url: item.url,
            };
        }),
    );

    /** Whether the footer should show the duration input for the live active carousel item. */
    public readonly showDurationFooter = computed<boolean>(() => {
        const item = this.activeCarouselItem();
        return !!item && !this.isDraggable();
    });

    /**
     * Whether the duration field is read-only for the active item. A video plays for its own
     * length, so the field stays visible but disabled instead of disappearing.
     */
    public readonly isDurationLocked = computed<boolean>(
        () => this.activeCarouselItem()?.type === 'video',
    );

    /** Placeholder for the duration field: the video's own length when locked, else the default */
    public readonly durationInputPlaceholder = computed<string>(() =>
        this.isDurationLocked()
            ? this.getDisplayDuration(this.activeCarouselItem())
            : String(this.appDuration()),
    );

    /** Live duration input value derived from the active carousel item. */
    public readonly durationInputDisplay = computed<string>(() => {
        const item = this.activeCarouselItem();
        if (!item || item.type === 'video') return '';

        if (this.editingDurationItemId() === String(item.id)) return this.editingDurationValue();

        const metaDuration = item.metadata as { customDuration?: number } | undefined;
        const custom = item.customDuration ?? metaDuration?.customDuration;
        return custom != null ? String(Math.round(Number(custom))) : '';
    });

    // ─── Computed — channel / genre ──────────────────────────────────────────

    /** Channel name, description, genres, and related fields from creation state */
    public readonly channelInfo = computed(() => this.stateService.channelInformation());

    /**
     * Full resolved list of GenreInfo objects for the current channel.
     * Prefers genreId → API-resolved names; falls back to comma-separated `genre` string.
     */
    public readonly genreList = computed<GenreInfo[]>(() => {
        const info = this.channelInfo();
        const genreIds = info?.genreIds;
        const genreStr = info?.genre;
        const map = this.genreLabelsMap();

        const ids: string[] = Array.isArray(genreIds)
            ? genreIds.map((id) => String(id).trim()).filter(Boolean)
            : [];

        if (ids.length === 0) {
            if (genreStr && typeof genreStr === 'string') {
                const parts = genreStr
                    .split(',')
                    .map((g) => g.trim())
                    .filter(Boolean);
                if (parts.length > 0 && !parts.every((p) => looksLikeUuidToken(p))) {
                    return parts.map((name, idx) => ({
                        genreId: `genre-label-${idx}`,
                        genreName: name,
                        bgColor: info?.bgColor,
                        textColor: info?.textColor,
                    }));
                }
            }
            return [];
        }

        const resolved = ids.flatMap((id) => {
            const entry = map.get(id);
            return entry ? [{ ...entry, genreId: id } as GenreInfo] : [];
        });

        if (resolved.length > 0) return resolved;

        // Map not yet loaded — try matching label count with ids
        if (genreStr && typeof genreStr === 'string') {
            const parts = genreStr
                .split(',')
                .map((g) => g.trim())
                .filter(Boolean);
            if (parts.length === ids.length) {
                return parts.map((name, idx) => ({
                    genreId: ids[idx],
                    genreName: name,
                    bgColor: info?.bgColor,
                    textColor: info?.textColor,
                }));
            }
        }
        return [];
    });

    /** Joined genre display name for use in channel details value field */
    public readonly genreName = computed<string>(() => {
        const labels = this.genreList().map((g) => g.genreName ?? g.name ?? g.label ?? '');
        return labels.length > 0 ? labels.join(', ') : '—';
    });

    /**
     * Genres with a real name, for the overview header's tag row.
     *
     * @remarks
     * Rendered with our own `ntv-tag [variant]="'custom'"` rather than handed to the carousel's
     * `[genres]: string[]` input — that input only takes plain labels, and the carousel colours
     * each tag by matching the label against its own fixed variant list (Lifestyle,
     * Entertainment, Documentary, …). Every genre this channel actually uses (Quotes, Nature,
     * Trivia, …) misses that list and would render in the flat default colour, throwing away
     * the `bgColor`/`textColor` the genres API already returns per genre.
     */
    public readonly displayedGenres = computed<GenreInfo[]>(() =>
        this.genreList().filter((genre) => this.genrePillLabel(genre) !== '—'),
    );

    /**
     * Genres that fit the measured row, and the remainder that overflow into "+N More" — the
     * "+N More" badge sits in this same row (see the template), so its own estimated width is
     * reserved up front rather than discovered after the fact by watching it get clipped.
     */
    private readonly genreRowDisplay = computed<{ visible: GenreInfo[]; overflow: GenreInfo[] }>(
        () =>
            fitGenresToRow(
                this.displayedGenres(),
                this.genreRowWidth(),
                (genre) =>
                    estimateGenrePillWidth(
                        this.genrePillLabel(genre),
                        GENRE_LAYOUT_CONSTANTS.CHAR_WIDTH_PX,
                        GENRE_LAYOUT_CONSTANTS.PILL_PADDING_PX,
                        GENRE_LAYOUT_CONSTANTS.MIN_PILL_WIDTH_PX,
                    ),
                {
                    rowGapPx: GENRE_LAYOUT_CONSTANTS.ROW_GAP_PX,
                    moreButtonWidthPx: GENRE_LAYOUT_CONSTANTS.MORE_BUTTON_WIDTH_PX,
                    fallbackVisibleCount: GENRE_LAYOUT_CONSTANTS.FALLBACK_VISIBLE_GENRES,
                },
            ),
    );

    /** Genres shown directly in the row. */
    public readonly visibleGenres = computed<GenreInfo[]>(() => this.genreRowDisplay().visible);

    /** Genres tucked behind the "+N More" popover. */
    public readonly genreOverflowGenres = computed<GenreInfo[]>(
        () => this.genreRowDisplay().overflow,
    );

    /** Channel detail rows for the detail card grid */
    public readonly channelDetails = computed(() => {
        const info = this.channelInfo();
        return [
            {
                label: 'Channel Name:',
                value: info?.channelName || 'Untitled Channel',
                title: info?.channelName,
            },
            {
                label: 'Description:',
                value: info?.description || 'No description available for this channel.',
                title: info?.description,
            },
            {
                label: 'Channel Duration:',
                value: this.formatDuration(this.getTotalDuration()),
                isCompact: true,
                valueAccent: true,
            },
            // {
            //     label: 'Type:',
            //     value: this.previewMediaTypeLabel(),
            //     isCompact: true,
            // },
            {
                label: 'Size:',
                value: this.getDisplayTotalSize(),
                isCompact: true,
            },
            {
                label: 'Genre:',
                value: this.genreName(),
                title: this.genreName(),
                genres: this.genreList(),
                isGenre: true,
            },
        ];
    });

    /** Selected content IDs and items from state */
    public readonly selectedContent = computed(() => this.stateService.selectContent());

    // ─── Icons ───────────────────────────────────────────────────────────────

    /**
     * @private
     * @definition Returns sanitized HTML for a FILE_ICONS key, memoized per component instance
     * @description Returns sanitized HTML for a FILE_ICONS key, memoized per component instance
     * @param key - Key in FILE_ICONS
     * @returns Trusted HTML for binding with innerHTML
     */
    private getCachedIcon(key: string): SafeHtml {
        if (!this.iconCache.has(key))
            this.iconCache.set(key, this.sanitizer.bypassSecurityTrustHtml(FILE_ICONS[key] ?? ''));
        return this.iconCache.get(key)!;
    }

    /** Sanitized Content Overview header icon */
    public readonly overViewIcon = computed(() => this.getCachedIcon('CONTENT_OVERVIEW'));

    /** Sanitized clock icon for duration row */
    public readonly clockIcon = computed(() => this.getCachedIcon('CLOCK'));

    /** Sanitized icon for the channel details card header */
    public readonly channelDetailsCardIcon = computed(() =>
        this.getCachedIcon('CHANNEL_DETAIL_CARD'),
    );

    // Overview header icons come from the pantry's own icon set, not the app's `FILE_ICONS`:
    // the projected header stands in for the carousel's built-in one (see `displayedGenres`),
    // and the app's same-named `EXTERNAL_LINK` is a different, green glyph.

    /** Globe icon beside the channel name in the overview header */
    public readonly channelGlobeIcon: SafeHtml = this.sanitizer.bypassSecurityTrustHtml(
        PANTRY_FILE_ICONS['CHANNEL_GLOBE'],
    );

    /** Open-in-new icon for the overview header's action button */
    public readonly openItemIcon: SafeHtml = this.sanitizer.bypassSecurityTrustHtml(
        PANTRY_FILE_ICONS['EXTERNAL_LINK'],
    );

    /** Clock icon for the Duration cell of the details box */
    public readonly durationClockIcon: SafeHtml = this.sanitizer.bypassSecurityTrustHtml(
        PANTRY_FILE_ICONS['DURATION_CLOCK'],
    );

    /** Size icon for the Size cell of the details box */
    public readonly mediaSizeIcon: SafeHtml = this.sanitizer.bypassSecurityTrustHtml(
        PANTRY_FILE_ICONS['MEDIA_SIZE'],
    );

    /** Small clock icon for the duration pill over the media */
    public readonly mediaClockIcon: SafeHtml = this.sanitizer.bypassSecurityTrustHtml(
        PANTRY_FILE_ICONS['CLOCK'],
    );

    /** Tile sizing for the content grid — fills each column, 140px tall per the design's row height */
    public readonly galleryThumbnailConfig = { thumbnailWidth: '100%', thumbnailHeight: '140px' };

    /** Duration pill over the media: HH:MM:SS for video, seconds for images */
    public readonly mediaDurationLabel = computed<string>(() => {
        const item = this.activeCarouselItem();
        if (!item) return '';
        if (item.type === 'video') {
            return formatDurationHHMMSS(
                (item.durationRaw ?? item.duration) as string | number | undefined | null,
            );
        }
        return `${item.customDuration ?? this.appDuration()} sec`;
    });

    /** Sanitized success icon (available for parent templates / modals) */
    public readonly successIcon = computed(() => this.getCachedIcon('SUCCESS'));

    /**
     * @public
     * @description Loads genre labels for id resolution and keeps carousel items in sync with creation state
     */
    constructor() {
        // Load genre metadata once so genreIds can be resolved to display names
        this.channelService
            .getGenres()
            .pipe(take(1))
            .subscribe({
                next: (response: unknown) => {
                    let genres: unknown[] = [];
                    const res = response as { data?: unknown[] };
                    if (Array.isArray(response)) genres = response;
                    else if (res?.data && Array.isArray(res.data)) genres = res.data;
                    else if (response && typeof response === 'object') genres = [response];

                    const map = new Map<
                        string,
                        { genreName?: string; bgColor?: string; textColor?: string }
                    >();
                    genres.forEach((g: unknown) => {
                        const genre = g as {
                            genreId?: string;
                            id?: string;
                            value?: string;
                            genreName?: string;
                            bgColor?: string;
                            textColor?: string;
                        };
                        const id = String(genre.genreId ?? genre.id ?? genre.value ?? '');
                        if (id) map.set(id, genre);
                    });
                    this.genreLabelsMap.set(map);
                },
                error: () => {
                    // Genre labels unavailable — genreList falls back to channelInfo.genre string matching
                },
            });

        this.setupGenreRowWidthObserver();
        this.setupDurationEditReset();

        afterNextRender(() => {
            this.updateResponsiveLayout();
        });

        // Sync carousel items whenever selected content or active state changes
        effect(() => {
            const active = this.isActive();

            // Reset when step is hidden so next activation starts fresh
            if (!active) {
                this.selectedItemId.set(null);
                return;
            }

            const state = this.stateService.selectContent();
            const selectedIds = state.selectedIds ?? [];
            const cachedMediaItems = state.cachedMediaItems ?? [];
            const selectedItemsFromState = state.selectedItems ?? [];

            const cachedMap = this.buildThumbnailLookupMap(cachedMediaItems);
            const selectedMap = this.buildThumbnailLookupMap(selectedItemsFromState);

            let resolved = selectedIds
                .map((id) => cachedMap.get(String(id)) ?? selectedMap.get(String(id)))
                .filter((item): item is ThumbnailItem => item != null);

            // Fallback: walk selectedItemsFromState in selectedIds order
            if (resolved.length === 0 && selectedItemsFromState.length > 0) {
                const idSet = new Set(selectedIds.map(String));
                resolved = selectedIds
                    .map((id) =>
                        selectedItemsFromState.find(
                            (s) =>
                                String(s.id) === id ||
                                (s as { metadata?: { uuid?: string } }).metadata?.uuid === id,
                        ),
                    )
                    .filter((item): item is ThumbnailItem => item != null);

                if (resolved.length === 0)
                    resolved = selectedItemsFromState.filter((s) => idSet.has(String(s.id)));
            }

            const carouselItems = this.mapThumbnailsToCarousel(resolved);
            this.items.set(carouselItems);

            // Keep the preview pinned to the current selection when it still exists (e.g. a
            // duration save); otherwise fall back to the first item.
            const currentId = untracked(() => this.selectedItemId());
            const stillExists = carouselItems.some((item) => String(item.id) === currentId);
            if (!stillExists)
                this.selectedItemId.set(carouselItems[0] ? String(carouselItems[0].id) : null);
        });

        // Paints the "active" highlight and a hover "remove" overlay onto each gallery tile —
        // the gallery renders tiles internally with no template hook for either, so both are
        // painted onto the pantry DOM directly, mirroring `ChannelLibraryGalleryComponent`'s own
        // `applyConversionOverlays()` pattern.
        effect(() => {
            const items = this.items();
            const activeId = this.selectedItemId();
            const draggable = this.isDraggable();
            if (!isPlatformBrowser(this.platformId)) return;

            setTimeout(() => {
                const host = this.elRef.nativeElement as HTMLElement;
                const tiles = host.querySelectorAll<HTMLElement>('ntv-thumbnail-item');
                tiles.forEach((tileHost: HTMLElement, index: number) => {
                    const item = items[index];
                    const isActive = !!item && String(item.id) === activeId;
                    tileHost.classList.toggle('channel-preview__gallery-tile--active', isActive);

                    const tile = tileHost.querySelector<HTMLElement>('.thumbnail-item') ?? tileHost;
                    const removeBtn = tile.querySelector<HTMLElement>(
                        '.channel-preview__gallery-remove',
                    );
                    if (!item || draggable) {
                        removeBtn?.remove();
                        return;
                    }
                    if (!removeBtn)
                        tile.insertAdjacentHTML(
                            'beforeend',
                            '<button type="button" class="channel-preview__gallery-remove" aria-label="Remove content">×</button>',
                        );
                });
            });
        });

        // Autoplay — advances the preview without the carousel. Video items advance primarily on
        // their own `(ended)` event (see `onVideoEnded`), with a timer fallback in case playback
        // stalls; non-video items advance on a timer sized to their own or the default duration.
        effect((onCleanup) => {
            const mode = this.resolvedAutoplayMode();
            const active = this.activeCarouselItem();
            const isDraggable = this.isDraggable();
            const hasMultipleItems = this.items().length > 1;

            this.clearAutoplayTimer();

            if (mode === 'none' || isDraggable || !active || !hasMultipleItems) return;

            const isVideo = active.type === 'video';
            const durationSeconds = isVideo
                ? parseContentDurationToSeconds(
                      (active.durationRaw ?? active.duration) as string | number | undefined | null,
                  )
                : (active.customDuration ?? this.appDuration());

            // Videos rely on `(ended)` as the primary trigger; this timer is only a fallback in
            // case playback stalls or the element never fires it (e.g. a broken source).
            const seconds = Number(durationSeconds) || this.appDuration();
            const fallbackMs = Math.max(1, isVideo ? seconds * 1.1 : seconds) * 1000;

            this.autoplayTimer = setTimeout(() => {
                this.advanceSlide();
            }, fallbackMs);

            onCleanup(() => this.clearAutoplayTimer());
        });
    }

    /**
     * @private
     * @definition Clears any pending autoplay advance timer
     * @description Clears any pending autoplay advance timer
     * @returns void
     */
    private clearAutoplayTimer(): void {
        if (this.autoplayTimer != null) {
            clearTimeout(this.autoplayTimer);
            this.autoplayTimer = undefined;
        }
    }

    /**
     * @public
     * @definition Advances the preview to the next item, wrapping to the first; re-resolves the
     * current index from the live items array each call so it stays correct across reordering
     * @description Advances the preview to the next item, wrapping to the first; re-resolves the
     * current index from the live items array each call so it stays correct across reordering
     * @returns void
     */
    public advanceSlide(): void {
        const items = this.items();
        if (items.length === 0) return;

        const currentId = this.selectedItemId();
        const currentIndex = items.findIndex((item) => String(item.id) === currentId);
        const nextIndex = currentIndex === -1 ? 0 : (currentIndex + 1) % items.length;
        this.selectedItemId.set(String(items[nextIndex].id));
    }

    /**
     * @public
     * @definition Advances the preview when the active video finishes playing, if autoplay is enabled
     * @description Advances the preview when the active video finishes playing, if autoplay is enabled
     * @returns void
     */
    public onVideoEnded(): void {
        if (this.resolvedAutoplayMode() === 'none' || this.isDraggable()) return;
        this.advanceSlide();
    }

    /**
     * @private
     * @definition Builds a lookup map from thumbnail id and optional metadata alternate ids
     * @description Builds a lookup map from thumbnail id and optional metadata alternate ids
     * @param list - Items from creation state
     * @returns Map keyed by string id
     */
    private buildThumbnailLookupMap(list: ThumbnailItem[]): Map<string, ThumbnailItem> {
        const m = new Map<string, ThumbnailItem>();
        list.forEach((item) => {
            m.set(String(item.id), item);
            const meta = (item as { metadata?: { originalId?: string; uuid?: string } }).metadata;
            const alt = meta?.originalId ?? meta?.uuid;
            if (alt) m.set(String(alt), item);
        });
        return m;
    }

    /**
     * @private
     * @definition Drops an in-progress duration edit once the previewed item changes
     * @description The edit state (`isDurationEditing`, `editingDurationItemId`) belongs to the
     * item it was started on. Without this, Save / Cancel stayed on screen after switching to
     * another item, including a video, whose duration can't be edited. Covers every way the
     * preview changes: a tile click, autoplay, or removing the item.
     * @returns void
     */
    private setupDurationEditReset(): void {
        effect(() => {
            const activeId = String(this.activeCarouselItem()?.id ?? '');
            const editingId = untracked(() => this.editingDurationItemId());
            if (editingId !== null && editingId !== activeId)
                untracked(() => this.onDurationCancel());
        });
    }

    /**
     * @private
     * @definition Measures the genre row's available width, so `genreRowDisplay` can fit pills
     * (plus a reserved "+N More" slot) to it.
     * @description Re-checks on resize. The row's own width comes from its half-width column,
     * not from whatever is currently rendered inside it, so measuring it is independent of how
     * many pills or whether the "+N More" badge end up rendered — unlike measuring rendered
     * pill positions, there's no feedback loop to resolve here.
     * @returns void
     */
    private setupGenreRowWidthObserver(): void {
        effect((onCleanup) => {
            const el = this.genreWrapRef()?.nativeElement;
            if (!el) return;

            const measure = (): void => {
                this.ngZone.run(() => this.genreRowWidth.set(el.clientWidth));
            };

            const frame = requestAnimationFrame(measure);
            const observer = new ResizeObserver(measure);
            observer.observe(el);
            onCleanup(() => {
                cancelAnimationFrame(frame);
                observer.disconnect();
            });
        });
    }

    /**
     * @private
     * @definition Resolves the carousel footer duration input inside this component’s host DOM
     * @description Resolves the carousel footer duration input inside this component’s host DOM
     * @returns The focused duration field when present
     */
    private get durationInputEl(): HTMLInputElement | null {
        return this.elRef.nativeElement.querySelector(
            '.channel-preview__field-input',
        ) as HTMLInputElement | null;
    }

    /**
     * @private
     * @definition Maps API thumbnail rows to carousel rows, preserving existing custom durations where ids match
     * @description Maps API thumbnail rows to carousel rows, preserving existing custom durations where ids match
     * @param items - Raw thumbnails from creation state
     * @returns Extended items for ntv-carousel
     */
    private mapThumbnailsToCarousel(items: ThumbnailItem[]): ExtendedCarouselItem[] {
        const existingItems = untracked(() => this.items());
        const existingMap = new Map(
            existingItems.map((item: ExtendedCarouselItem) => [String(item.id), item]),
        );

        return items.map((item: ThumbnailItem, index: number): ExtendedCarouselItem => {
            const existing = existingMap.get(String(item.id));
            const preservedDuration =
                existing?.customDuration ?? existing?.metadata?.['customDuration'];

            const typeStr = (item.type ?? existing?.fileType ?? '').toLowerCase();
            const isVideo = typeStr === 'video' || typeStr.startsWith('video/');

            const urls = {
                originalBlobUrl: item.metadata?.['originalBlobUrl'] as string | undefined,
                url: item.url,
                videoUrl: item.metadata?.['videoUrl'] as string | undefined,
                src: item.src,
                thumbnail: item.thumbnail,
                metaThumbnail: item.metadata?.['thumbnail'] as string | undefined,
                imageUrl: existing?.imageUrl,
                thumbnailUrl: existing?.thumbnailUrl,
                image: existing?.image,
            };

            const playableUrl = isVideo
                ? urls.originalBlobUrl || urls.videoUrl || urls.url || ''
                : '';

            const imageUrl = !isVideo
                ? urls.originalBlobUrl ||
                  urls.src ||
                  urls.url ||
                  urls.thumbnail ||
                  urls.metaThumbnail ||
                  urls.imageUrl ||
                  urls.thumbnailUrl ||
                  urls.image ||
                  ''
                : '';

            const thumbnailUrl =
                urls.thumbnail ||
                urls.metaThumbnail ||
                urls.thumbnailUrl ||
                urls.src ||
                (isVideo ? '' : imageUrl) ||
                '';

            const uniqueId = item.id ? String(item.id) : String(index + 1);

            const rawDuration = item.duration ?? item.metadata?.duration;
            const durationSeconds = parseContentDurationToSeconds(rawDuration);
            const formattedDuration = formatDurationHHMMSS(durationSeconds);

            const itemExt = item as ExtendedCarouselItem;
            const rawFileSize = itemExt.fileSize ?? item.metadata?.['fileSize'];
            const formattedSize = rawFileSize
                ? formatBytes(
                      typeof rawFileSize === 'string'
                          ? Number(rawFileSize)
                          : (rawFileSize as number),
                  )
                : (itemExt.size ?? '');

            let customDuration =
                preservedDuration ?? itemExt.customDuration ?? item.metadata?.['customDuration'];
            if (!isVideo && customDuration != null && customDuration !== '') {
                const n = Math.round(Number(customDuration));
                if (!isNaN(n)) {
                    const { MIN_IMAGE_DURATION, MAX_IMAGE_DURATION } = CHANNEL_PREVIEW_CONSTANTS;
                    customDuration = Math.min(Math.max(n, MIN_IMAGE_DURATION), MAX_IMAGE_DURATION);
                }
            }
            const displayDuration = isVideo
                ? formattedDuration
                : (customDuration ?? this.appDuration());

            return {
                id: uniqueId,
                name: item.name ?? '',
                type: isVideo ? 'video' : 'image',
                thumbnail: thumbnailUrl,
                url: isVideo ? playableUrl : imageUrl,
                src: isVideo ? playableUrl : imageUrl,
                videoSrc: isVideo ? playableUrl : undefined,
                imageSrc: !isVideo ? imageUrl : undefined,
                video: isVideo ? playableUrl : undefined,
                image: !isVideo ? imageUrl : thumbnailUrl,
                size: formattedSize,
                fileSize: rawFileSize,
                duration: String(displayDuration),
                durationRaw: Number.isFinite(durationSeconds) ? durationSeconds : rawDuration,
                customDuration,
                modified: item.modified,
                uploadedBy: itemExt.uploadedBy ?? existing?.uploadedBy,
                uploadedAt: itemExt.uploadedAt ?? existing?.uploadedAt,
                metadata: {
                    ...itemExt.metadata,
                    thumbnail: thumbnailUrl,
                    videoUrl: isVideo ? playableUrl : undefined,
                    duration: isVideo
                        ? Number.isFinite(durationSeconds)
                            ? durationSeconds
                            : rawDuration
                        : (customDuration ?? this.appDuration()),
                    durationFormatted: formattedDuration,
                    fileSize: rawFileSize,
                    fileSizeFormatted: formattedSize,
                    customDuration,
                    originalId: item.id,
                },
            };
        });
    }

    /**
     * @public
     * @definition Title string for the content overview header
     * @description Title string for the content overview header
     * @returns Display name or a placeholder when nothing is selected
     */
    public previewContentTitle(): string {
        const item = this.activeCarouselItem() as { name?: string } | null;
        return item?.name?.trim() || 'Select Item';
    }

    /** Uploader shown under the title; the signed-in user for files uploaded in this wizard. */
    public readonly previewUploader = computed<string>(() => {
        const item = this.activeCarouselItem();
        if (!item) return '';
        if (item.uploadedBy) return item.uploadedBy;
        if (!item.metadata?.['isNewUpload']) return '';
        const user = this.authService.user()?.data;
        return user ? `${user.firstName} ${user.lastName}`.trim() : '';
    });

    /** Upload date shown under the title, falling back to the last-modified date. */
    public readonly previewUploadedAt = computed<Date | null>(() => {
        const item = this.activeCarouselItem();
        if (!item) return null;
        if (item.uploadedAt) return new Date(item.uploadedAt);
        return item.modified ? new Date(item.modified) : null;
    });

    /**
     * @public
     * @definition Media type label for the selected carousel item
     * @description Media type label for the selected carousel item
     * @returns “Video” or “Image”
     */
    public previewMediaTypeLabel(): string {
        const item = this.activeCarouselItem() as { type?: string } | null;
        return item?.type === 'video' ? 'Video' : 'Image';
    }

    /**
     * @public
     * @definition Selects the clicked gallery tile as the active preview item, ignoring clicks while the duration input is focused
     * @description Selects the clicked gallery tile as the active preview item, ignoring clicks while the duration input is focused
     * @param item - The clicked gallery item
     * @returns void
     */
    public onGalleryItemClick(item: UIChannelLibraryItem): void {
        const inputEl = this.durationInputEl;
        if (inputEl && document.activeElement === inputEl) return;

        this.selectedItemId.set(String(item.id));
    }

    /**
     * @public
     * @definition Applies a drag-and-drop reorder emitted by the gallery back onto the items model
     * @description Applies a drag-and-drop reorder emitted by the gallery back onto the items model
     * @param reordered - The gallery's reordered items
     * @returns void
     */
    public onGalleryReorder(reordered: UIChannelLibraryItem[]): void {
        const byId = new Map(this.items().map((item) => [String(item.id), item]));
        const newOrder = reordered
            .map((item) => byId.get(String(item.id)))
            .filter((item): item is ExtendedCarouselItem => item != null);

        if (newOrder.length !== byId.size) return;
        this.items.set(newOrder);
    }

    /**
     * @public
     * @definition Toggles drag-to-reorder mode and snapshots the current order when entering
     * @description Toggles drag-to-reorder mode and snapshots the current order when entering
     * @returns void
     */
    public toggleReorder(): void {
        if (!this.isDraggable()) this.reorderSnapshot.set([...this.items()]);
        this.isDraggable.update((v) => !v);
    }

    /**
     * @public
     * @definition Restores the pre-reorder item order and exits reorder mode
     * @description Restores the pre-reorder item order and exits reorder mode
     * @returns void
     */
    public cancelReorder(): void {
        this.items.set(this.reorderSnapshot());
        this.reorderSnapshot.set([]);
        this.isDraggable.set(false);
    }

    /**
     * @public
     * @definition Persists the new carousel order to creation state and exits reorder mode
     * @description Persists the new carousel order to creation state and exits reorder mode
     * @returns void
     */
    public saveOrder(): void {
        const newOrderIds = this.items().map((item: ExtendedCarouselItem) => String(item.id));
        this.stateService.updateSelectContent({ selectedIds: newOrderIds });
        this.reorderSnapshot.set([]);
        this.isDraggable.set(false);
    }

    /**
     * @public
     * @definition Removes a content item from the channel and persists the new selection
     * @description Removes a content item from the channel and persists the new selection
     * @param item - The gallery item to remove
     * @returns void
     */
    public onGalleryItemDelete(item: UIChannelLibraryItem): void {
        const remaining = this.items().filter((i) => String(i.id) !== String(item.id));
        this.items.set(remaining);
        this.stateService.updateSelectContent({
            selectedIds: remaining.map((i) => String(i.id)),
        });

        if (this.selectedItemId() === String(item.id))
            this.selectedItemId.set(remaining[0] ? String(remaining[0].id) : null);
    }

    /**
     * @public
     * @definition Prevents carousel drag/parent handlers from stealing focus from the duration input
     * @description Prevents carousel drag/parent handlers from stealing focus from the duration input
     * @param event - Native mousedown event
     * @returns void
     */
    public onDurationMousedown(event: MouseEvent): void {
        event.stopPropagation();
        event.stopImmediatePropagation();
    }

    /**
     * @public
     * @definition Starts duration editing for the focused image item
     * @description Starts duration editing for the focused image item
     * @param event - Native focus event from the input
     * @returns void
     */
    public onDurationFocus(event: Event): void {
        const item = this.activeCarouselItem();
        if (!item) return;
        this.isSettingDuration.set(true);
        this.editingDurationItemId.set(String(item.id));
        this.isDurationEditing.set(true);
        this.durationInputError.set('');
        this.editingDurationValue.set((event.target as HTMLInputElement).value);
    }

    /**
     * @public
     * @definition Restricts duration input to digits and navigation keys; blocks parent key handlers
     * @description Restricts duration input to digits and navigation keys; blocks parent key handlers
     * @param event - Native keydown event
     * @returns void
     */
    public onDurationKeydown(event: KeyboardEvent): void {
        event.stopPropagation();
        event.stopImmediatePropagation();

        // Always allow Ctrl/Cmd shortcuts and standard navigation keys
        if (
            (event.ctrlKey || event.metaKey) &&
            ['a', 'c', 'v', 'x'].includes(event.key.toLowerCase())
        )
            return;

        const navigationKeys = [
            'Backspace',
            'Delete',
            'Tab',
            'Escape',
            'Enter',
            'ArrowLeft',
            'ArrowRight',
            'ArrowUp',
            'ArrowDown',
            'Home',
            'End',
        ];
        if (navigationKeys.includes(event.key)) return;

        // Block everything that is not a digit
        if (!/^[0-9]$/.test(event.key)) {
            event.preventDefault();
            return;
        }
    }

    /**
     * @public
     * @definition Sanitizes duration to digits only while preserving the raw typed value so multi-digit input remains natural.
     * @description Sanitizes duration to digits only while preserving the raw typed value so multi-digit input remains natural.
     * @param event - Native input event
     * @returns void
     */
    public onDurationInput(event: Event): void {
        const inputEl = event.target as HTMLInputElement;
        const sanitized = inputEl.value.replace(/[^0-9]/g, '');
        if (inputEl.value !== sanitized) inputEl.value = sanitized;
        this.editingDurationValue.set(sanitized);
        this.durationInputError.set(this.validateDurationValue(sanitized));
    }

    /**
     * @public
     * @definition Commits the edited duration (or clears to default) and ends the edit session
     * @description Commits the edited duration (or clears to default) and ends the edit session
     * @returns void
     */
    public onDurationSave(): void {
        const raw = this.editingDurationValue().trim();

        const error = this.validateDurationValue(raw);
        if (error) {
            this.durationInputError.set(error);
            return;
        }

        if (raw === '') this.updateSelectedItemDuration(null);
        else this.updateSelectedItemDuration(parseInt(raw, 10));

        this.editingDurationItemId.set(null);
        this.editingDurationValue.set('');
        this.durationInputError.set('');
        this.isDurationEditing.set(false);
        this.isSettingDuration.set(false);
    }

    /**
     * @public
     * @definition Discards in-progress duration edits
     * @description Discards in-progress duration edits
     * @returns void
     */
    public onDurationCancel(): void {
        this.editingDurationItemId.set(null);
        this.editingDurationValue.set('');
        this.durationInputError.set('');
        this.isDurationEditing.set(false);
        this.isSettingDuration.set(false);
    }

    /**
     * @public
     * @definition Persists custom duration for the selected image in state and the local items model; pass null to use the app default
     * @description Persists custom duration for the selected image in state and the local items model; pass null to use the app default
     * @param duration - Seconds to store, or null to clear custom duration
     * @returns void
     */
    public updateSelectedItemDuration(duration: number | null): void {
        const item = this.activeCarouselItem();
        if (!item || item.type === 'video') return;

        const effectiveDuration = duration ?? this.appDuration();
        this.stateService.updateContentDuration(String(item.id), effectiveDuration);

        const updatedItems = this.items().map((carouselItem: ExtendedCarouselItem) => {
            if (carouselItem.id !== item.id) return carouselItem;
            return {
                ...carouselItem,
                customDuration: duration ?? undefined,
                duration: String(effectiveDuration),
                metadata: {
                    ...carouselItem.metadata,
                    customDuration: duration ?? undefined,
                    duration: effectiveDuration,
                },
            };
        });

        this.items.set(updatedItems);
        this.cdr.detectChanges();
    }

    /**
     * @private
     * @definition Validates a raw duration string against the allowed range; an empty string is valid (clears to the app default)
     * @description Validates a raw duration string against the allowed range; an empty string is valid (clears to the app default)
     * @param raw - Digits-only string from the duration input
     * @returns Error message, or an empty string when the value is valid
     */
    private validateDurationValue(raw: string): string {
        if (raw === '') return '';

        const { MIN_IMAGE_DURATION, MAX_IMAGE_DURATION } = CHANNEL_PREVIEW_CONSTANTS;
        const parsed = parseInt(raw, 10);
        if (isNaN(parsed)) return '';

        if (parsed < MIN_IMAGE_DURATION)
            return `Duration must be at least ${MIN_IMAGE_DURATION} seconds.`;
        if (parsed > MAX_IMAGE_DURATION)
            return `Duration must not exceed ${MAX_IMAGE_DURATION} seconds.`;
        return '';
    }

    /**
     * @public
     * @definition Opens the previewed content's single content page in a new tab
     * @description A new tab rather than in place, so leaving the wizard doesn't raise the
     * unsaved-changes guard or drop the draft. Does nothing for items still pending upload.
     * @returns void
     */
    public openActiveItem(): void {
        const item = this.activeCarouselItem();
        if (!item || !this.canOpenActiveItem() || !isPlatformBrowser(this.platformId)) return;

        const url = this.router.serializeUrl(
            this.router.createUrlTree(['/channel-library', String(item.id)]),
        );
        window.open(url, '_blank', 'noopener');
    }

    /**
     * @public
     * @definition Toggles the "Show more" genre overflow popover
     * @description The popover itself is a CDK overlay (see `appOverlayPopover` on the "Show
     * more" button in the template), so outside clicks close it via its own backdrop rather than
     * growing this card in place.
     * @param event - Click on the "Show more" button
     * @returns void
     */
    public toggleGenrePopover(event: MouseEvent): void {
        event.stopPropagation();
        this.genrePopoverOpen.update((open) => !open);
    }

    /** Closes the genre overflow popover */
    public closeGenrePopover(): void {
        this.genrePopoverOpen.set(false);
    }

    /**
     * @public
     * @definition Stable track key for genre rows in @for
     * @description Stable track key for genre rows in @for
     * @param index - Row index fallback
     * @param genre - Genre row model
     * @returns Track id string
     */
    public trackGenreForRow(index: number, genre: GenreInfo): string {
        return String(genre.genreId ?? genre.id ?? genre.value ?? index);
    }

    /**
     * @public
     * @definition Display text for a genre pill
     * @description Display text for a genre pill
     * @param genre - Genre metadata
     * @returns Trimmed label or an em dash
     */
    public genrePillLabel(genre: GenreInfo): string {
        return genre.genreName?.trim() || genre.name?.trim() || genre.label?.trim() || '—';
    }

    /**
     * @public
     * @definition Formats duration for overview UI (short seconds or HH:MM:SS for long video)
     * @description Formats duration for overview UI (short seconds or HH:MM:SS for long video)
     * @param item - Carousel row or null
     * @returns Human-readable duration
     */
    public getDisplayDuration(item: unknown): string {
        if (!item) return '—';

        const i = item as ExtendedCarouselItem;
        const isVideo = i.type === 'video';

        const raw = isVideo
            ? (i.durationRaw ?? i.metadata?.['duration'] ?? i.duration)
            : (i.duration ?? i.customDuration ?? i.metadata?.['duration'] ?? this.appDuration());

        const seconds = parseContentDurationToSeconds(raw as string | number | undefined | null);

        if (Number.isNaN(seconds) || seconds < 0) return isVideo ? '—' : `${this.appDuration()}s`;

        if (!isVideo || seconds < 60) {
            const secs = Math.round(seconds);
            return secs === 1 ? '1s' : `${secs}s`;
        }

        return formatDurationHHMMSS(seconds) || '—';
    }

    /**
     * @public
     * @definition Formats file size for a carousel row
     * @description Formats file size for a carousel row
     * @param item - Carousel row or null
     * @returns Formatted size or dash
     */
    public getDisplaySize(item: unknown): string {
        if (!item) return '—';
        const i = item as ExtendedCarouselItem;
        if (i.size && typeof i.size === 'string') return i.size;
        const fileSize = i.fileSize ?? i.metadata?.['fileSize'];
        if (fileSize)
            return formatBytes(
                typeof fileSize === 'string' ? Number(fileSize) : (fileSize as number),
            );
        return '—';
    }

    /**
     * @public
     * @definition Sums metadata durations for all items, using the app default for images without explicit duration
     * @description Sums metadata durations for all items, using the app default for images without explicit duration
     * @returns Total seconds
     */
    public getTotalDuration(): number {
        return this.items().reduce((total, item) => {
            const ext = item;
            const isVideo = ext.type === 'video';
            const raw = isVideo
                ? (ext.durationRaw ?? ext.metadata?.['duration'] ?? ext.duration)
                : (ext.metadata?.['duration'] ?? ext.duration ?? ext.customDuration);

            const s = parseContentDurationToSeconds(raw as string | number | undefined | null);
            if (!Number.isNaN(s) && s >= 0) return total + s;
            return item.type !== 'video' ? total + this.appDuration() : total;
        }, 0);
    }

    /**
     * @public
     * @definition Sums file sizes from metadata for all carousel items
     * @description Sums file sizes from metadata for all carousel items
     * @returns Total bytes
     */
    public getTotalSize(): number {
        return this.items().reduce((total, item) => {
            const size = item.fileSize ?? item.metadata?.['fileSize'];
            const bytes = typeof size === 'string' ? Number(size) : (size as number);
            return total + (isNaN(bytes) || bytes == null ? 0 : bytes);
        }, 0);
    }

    /**
     * @public
     * @definition Human-readable total size for the channel detail card
     * @description Human-readable total size for the channel detail card
     * @returns Formatted byte string
     */
    public getDisplayTotalSize(): string {
        return formatBytes(this.getTotalSize());
    }

    /**
     * @public
     * @definition Short total-duration label for the Channel Duration cell (e.g. `16 mins`)
     * @description Short total-duration label for the Channel Duration cell (e.g. `16 mins`)
     * @returns Short duration label
     */
    public getTotalDurationLabel(): string {
        return formatShortDuration(this.getTotalDuration());
    }

    /**
     * Formats the channel running time for the Channel Duration row, in the same format as the
     * channel tiles.
     *
     * @param duration - Raw seconds as number or string.
     * @returns The label, e.g. `7:11 mins`.
     */
    public formatDuration(duration: string | number | undefined | null): string {
        return formatRunningTime(parseContentDurationToSeconds(duration ?? 0));
    }

    /**
     * @public
     * @definition Toggles visibility of the success modal
     * @description Toggles visibility of the success modal
     * @returns void
     */
    public toggleSuccessModal(): void {
        this.showSuccessModal.update((v) => !v);
    }

    /**
     * @public
     * @definition Closes the success modal and notifies the parent to continue the flow
     * @description Closes the success modal and notifies the parent to continue the flow
     * @returns void
     */
    public onSuccessModalContinue(): void {
        this.showSuccessModal.set(false);
        this.successModalContinue.emit();
    }
}
