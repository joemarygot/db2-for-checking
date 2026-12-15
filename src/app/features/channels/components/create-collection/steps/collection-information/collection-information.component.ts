/** Angular Imports */
import {
    Component,
    computed,
    DestroyRef,
    inject,
    input,
    OnInit,
    signal,
    viewChild,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormControl, FormGroup, ReactiveFormsModule } from '@angular/forms';
import { Observable, ObservedValueOf, of, Subject } from 'rxjs';
import { catchError, debounceTime, distinctUntilChanged, map, switchMap } from 'rxjs/operators';

/** Third Party Imports */
import { Skeleton, ThumbnailItem, ThumbnailSelectionEvent } from '@ntv360/component-pantry';

/** Core Imports */
import { ApiChannel, ChannelService, CollectionCreationStateService } from '@core';

/** Shared Imports */
import { bindGenreTileTagColors } from '@features/channels/utils';
import { SVG_ICONS } from '@shared/constants';

/** Local Imports */
import { ChannelGalleryComponent } from '@shared/components/channel-gallery/channel-gallery.component';
import { ChannelGallerySourceItem } from '@shared/components/channel-gallery/channel-gallery.utils';
import { Channel } from '../../../../interfaces';
import { CollectionNameFieldComponent } from '../../components/collection-name-field/collection-name-field.component';
import { ApiGenreRawResponse } from '../../create-collection.interfaces';
import {
    CHANNELS_PAGE_SIZE,
    CHANNELS_PER_ROW,
    GALLERY_GAP,
    MIN_SEARCH_LENGTH,
    SEARCH_DEBOUNCE_MS,
    SKELETON_COUNT,
} from './collection-information.constants';
import { UiGenre } from './collection-information.interfaces';

/** One page of `GET /api/channels`, as the channel service returns it. */
type ChannelPage = ObservedValueOf<ReturnType<ChannelService['getChannels']>>;

/**
 * Normalizes list-endpoint channels into the permissive shape the gallery reads.
 *
 * @remarks
 * The list endpoint is documented as sending `genreIds` comma-joined and `duration` as a
 * string, while the detail endpoint sends an array and a number. Both are accepted here so
 * the gallery has one shape to render regardless of which call filled it.
 *
 * @param channels - Channel rows straight off the list endpoint.
 * @returns The same rows widened to `ApiChannel`.
 */
function toApiChannels(channels: Channel[]): ApiChannel[] {
    return channels.map((channel) => {
        const rawGenreIds: string | string[] | undefined = channel.genreIds;
        const genreIds = Array.isArray(rawGenreIds)
            ? rawGenreIds
            : (rawGenreIds ?? '')
                  .split(',')
                  .map((id) => id.trim())
                  .filter(Boolean);

        return {
            ...channel,
            genreIds,
            duration: Number(channel.duration ?? 0),
        };
    });
}

@Component({
    selector: 'app-collection-information',
    standalone: true,
    imports: [ChannelGalleryComponent, CollectionNameFieldComponent, ReactiveFormsModule, Skeleton],
    templateUrl: './collection-information.component.html',
    styleUrl: './collection-information.component.scss',
})
export class CollectionInformationComponent implements OnInit {
    /** Built-in destroy reference used to tear down subscriptions */
    private destroyRef = inject(DestroyRef);

    /** Service for channel and genre API operations */
    private channelService = inject(ChannelService);

    /** Service holding the Create Collection draft */
    private stateService = inject(CollectionCreationStateService);

    /** Emits raw search input, debounced before it reaches the API */
    private searchSubject = new Subject<string>();

    /** Last tile the user clicked, used to keep it last in the selection order */
    private lastClickedChannelId: string | null = null;

    /** Path to the shared SVG icon sprite */
    protected spritePath = 'assets/icons/icons-sprite.svg';

    /** Icon lookup for the sprite */
    protected icons = SVG_ICONS;

    /** Number of channel columns displayed per row */
    protected readonly channelsPerRow = CHANNELS_PER_ROW;

    /** Gap between gallery items */
    protected readonly galleryGap = GALLERY_GAP;

    /** Whether this step is the one currently shown */
    public isActive = input<boolean>(false);

    /** Form backing the gallery search field */
    protected collectionForm = new FormGroup({
        search: new FormControl(''),
    });

    /** Validation message shown under the search field */
    protected searchErrorMessage = signal<string | null>(null);

    /** Genre palette used to color the gallery tags */
    protected genres = signal<UiGenre[]>([]);

    /** Channels currently rendered in the gallery */
    protected channelItems = signal<ChannelGallerySourceItem[]>([]);

    /** Whether the gallery's per-tile action buttons are shown */
    protected showActions = signal<boolean>(false);

    /** Whether the first page of channels is loading */
    protected isLoadingChannels = signal<boolean>(true);

    /** Current page of the gallery */
    protected currentPage = signal<number>(1);

    /** Total channels available across all pages */
    protected totalItems = signal<number>(0);

    /** Whether another page is available */
    protected hasMore = signal<boolean>(false);

    /** Whether the next page is being fetched */
    protected isLoadingMore = signal<boolean>(false);

    /** Whether the gallery is showing search results rather than the full list */
    protected isSearching = signal<boolean>(false);

    /** Skeleton tiles rendered while the first page loads */
    protected readonly skeletonItems = Array.from({ length: SKELETON_COUNT }, (_, i) => i + 1);

    /** Ids of the channels currently selected */
    protected selectedChannelIds = computed(() => this.stateService.selectChannels().selectedIds);

    /** Number of channels currently selected */
    protected selectedCount = computed(() => this.selectedChannelIds().length);

    /** Selected channels listed in the Collection Details panel, in the order they were picked */
    protected selectedChannels = computed<ThumbnailItem[]>(
        () => this.stateService.selectChannels().selectedChannels,
    );

    /** The Collection Name field, checked by the page before it moves on */
    public nameField = viewChild(CollectionNameFieldComponent);

    /**
     * The meta line under a selected channel: its running time and content count.
     *
     * @param channel - The selected channel.
     * @returns The line, e.g. "4:27 mins · 4 Contents".
     */
    protected channelMeta(channel: ThumbnailItem): string {
        const metadata = (channel.metadata ?? {}) as { totalContents?: number | string };
        const contents = Number(metadata.totalContents ?? 0);
        const contentsLabel = `${contents} ${contents === 1 ? 'Content' : 'Contents'}`;
        const runningTime = (channel as ThumbnailItem & { totalMins?: string }).totalMins?.trim();

        return runningTime ? `${runningTime} · ${contentsLabel}` : contentsLabel;
    }

    /**
     * Takes a channel out of the selection from the Collection Details panel.
     *
     * @param id - Id of the channel to remove.
     */
    protected removeSelectedChannel(id: string | number | undefined): void {
        const key = String(id ?? '');
        const state = this.stateService.selectChannels();

        this.stateService.updateSelectChannels({
            selectedIds: state.selectedIds.filter((selectedId) => selectedId !== key),
            selectedChannels: state.selectedChannels.filter(
                (channel) => String(channel.id ?? '') !== key,
            ),
        });
    }

    constructor() {
        bindGenreTileTagColors('app-collection-information', () =>
            this.channelItems().map((item) => ({
                name: item.name ?? '',
                colors: (item.infoTagStyles ?? []).map((style) => style.text ?? ''),
            })),
        );
    }

    /** Loads the genre palette and the first page of channels, then wires the search field */
    public ngOnInit(): void {
        this.getGenresAndThenChannels();
        this.setupSearchSubscription();
    }

    /** Loads the next page of the gallery, honouring the active search */
    public loadMoreChannels(): void {
        if (!this.hasMore() || this.isLoadingMore()) return;

        const nextPage = this.currentPage() + 1;

        if (this.isSearching()) {
            this.performSearch(
                this.collectionForm.get('search')?.value?.trim() || '',
                nextPage,
                true,
            );
        } else {
            this.getChannels(nextPage, true);
        }
    }

    /**
     * Records which tile was clicked so it stays last in the selection order.
     *
     * @param event - The gallery click event.
     * @returns void
     */
    public onChannelClick(event: { item: ThumbnailItem; index: number; event: Event }): void {
        this.lastClickedChannelId = String(event.item.id ?? '');
    }

    /**
     * Merges the gallery's selection into the draft.
     *
     * @remarks The gallery only reports the tiles it currently renders, so selections hidden by a
     * search are carried over from the draft and the existing order is preserved.
     * @param event - The gallery selection event.
     * @returns void
     */
    public onSelectionChange(event: ThumbnailSelectionEvent): void {
        const currentViewIds = new Set(
            this.channelItems()
                .map((item) => item.id)
                .filter((id): id is string => id !== undefined),
        );

        const previousSelectedChannels = this.stateService.selectChannels().selectedChannels;
        const existingSelectionsNotInView = previousSelectedChannels.filter(
            (item) => item.id && !currentViewIds.has(item.id),
        );

        const previousSelectedIds = previousSelectedChannels
            .map((item) => String(item.id))
            .filter(Boolean);
        const visibleSelectedIds = new Set(
            event.selectedItems.map((item) => String(item.id)).filter(Boolean),
        );

        // Keep the previous order for anything still selected.
        let selectedIds = previousSelectedIds.filter((id) =>
            currentViewIds.has(id) ? visibleSelectedIds.has(id) : true,
        );

        // Append newly selected ids, keeping the last clicked tile at the end.
        const selectedIdSet = new Set(selectedIds);
        const freshIds = Array.from(visibleSelectedIds).filter((id) => !selectedIdSet.has(id));

        if (
            this.lastClickedChannelId &&
            freshIds.includes(this.lastClickedChannelId) &&
            freshIds.length > 1
        ) {
            const clickedId = this.lastClickedChannelId;
            selectedIds = [...selectedIds, ...freshIds.filter((id) => id !== clickedId), clickedId];
        } else {
            selectedIds = [...selectedIds, ...freshIds];
        }

        const selectedChannelsById = new Map<string, ThumbnailItem>();
        [
            ...existingSelectionsNotInView,
            ...previousSelectedChannels,
            ...event.selectedItems,
        ].forEach((item) => {
            const id = String(item.id ?? '');
            if (id) selectedChannelsById.set(id, item);
        });

        const selectedChannels = selectedIds
            .map((id) => selectedChannelsById.get(id))
            .filter((item): item is ThumbnailItem => !!item);

        this.stateService.updateSelectChannels({ selectedIds, selectedChannels });
    }

    /** Queues the typed search term for debounced lookup. */
    public onSearchInput(): void {
        this.searchSubject.next(this.collectionForm.get('search')?.value || '');
    }

    /** Runs the search immediately, bypassing the debounce. */
    public onSearchButtonClick(): void {
        this.validateAndSearch(this.collectionForm.get('search')?.value || '');
    }

    /** Clears the search field and restores the full channel list. */
    public onSearchClear(): void {
        this.collectionForm.get('search')?.setValue('');
        this.onSearchInput();
    }

    /** Wires the debounced search pipeline */
    private setupSearchSubscription(): void {
        this.searchSubject
            .pipe(
                debounceTime(SEARCH_DEBOUNCE_MS),
                distinctUntilChanged(),
                takeUntilDestroyed(this.destroyRef),
            )
            .subscribe((query) => {
                this.validateAndSearch(query);
            });
    }

    /** Loads the genre palette first so the first page of tiles can be colored immediately. */
    private getGenresAndThenChannels(): void {
        this.channelService
            .getGenres()
            .pipe(takeUntilDestroyed(this.destroyRef))
            .subscribe({
                next: (raw) => {
                    const response = raw as ApiGenreRawResponse;

                    this.genres.set(
                        (response.data ?? []).map((genre) => ({
                            genreId: String(genre.genreId ?? genre.id ?? ''),
                            genreName: genre.genreName ?? '',
                            bgColor: genre.bgColor ?? '',
                            textColor: genre.textColor ?? '',
                        })),
                    );
                    this.getChannels();
                },
                error: () => {
                    this.getChannels();
                },
            });
    }

    /**
     * Fetches a page of the full channel list.
     *
     * @param page - Page number to fetch.
     * @param append - Whether to append to the current tiles rather than replace them.
     * @returns void
     */
    private getChannels(page = 1, append = false): void {
        if (append) {
            this.isLoadingMore.set(true);
        } else {
            this.isLoadingChannels.set(true);
            this.currentPage.set(1);
            this.isSearching.set(false);
        }

        this.fetchPageWithLastRow(
            (pageToFetch) =>
                this.channelService.getChannels({ page: pageToFetch, limit: CHANNELS_PAGE_SIZE }),
            page,
            append ? this.channelItems().length : 0,
        )
            .pipe(takeUntilDestroyed(this.destroyRef))
            .subscribe({
                next: (response) => {
                    this.applyChannelPage(
                        toApiChannels(response.data ?? []),
                        response.meta?.pagination,
                        append,
                    );

                    // Cache the rendered page so the preview can resolve tiles a search has hidden.
                    this.stateService.updateSelectChannels({
                        cachedChannelItems: this.channelItems(),
                    });
                },
                error: () => {
                    this.isLoadingChannels.set(false);
                    this.isLoadingMore.set(false);
                },
            });
    }

    /**
     * Rejects search terms that are too short, then runs the search.
     *
     * @param query - Raw search term.
     * @returns void
     */
    private validateAndSearch(query: string): void {
        const trimmedQuery = query ? query.trim() : '';

        if (trimmedQuery.length > 0 && trimmedQuery.length < MIN_SEARCH_LENGTH) {
            this.searchErrorMessage.set(`Input at least ${MIN_SEARCH_LENGTH} characters`);
            return;
        }

        this.searchErrorMessage.set(null);
        this.performSearch(trimmedQuery);
    }

    /**
     * Fetches a page of channels matching the search term.
     *
     * @param query - Trimmed search term; an empty term restores the full list.
     * @param page - Page number to fetch.
     * @param append - Whether to append to the current tiles rather than replace them.
     * @returns void
     */
    private performSearch(query: string, page = 1, append = false): void {
        if (append) this.isLoadingMore.set(true);
        else {
            this.isLoadingChannels.set(true);
            this.currentPage.set(1);
            this.isSearching.set(true);
        }

        if (!query) {
            this.getChannels(page, append);
            return;
        }

        this.fetchPageWithLastRow(
            (pageToFetch) =>
                this.channelService.getChannels({
                    page: pageToFetch,
                    limit: CHANNELS_PAGE_SIZE,
                    sortOrder: 'desc',
                    filters: { channelName: { _ilike: query } },
                }),
            page,
            append ? this.channelItems().length : 0,
        )
            .pipe(takeUntilDestroyed(this.destroyRef))
            .subscribe({
                next: (response) => {
                    this.applyChannelPage(
                        toApiChannels(response.data ?? []),
                        response.meta?.pagination,
                        append,
                    );
                },
                error: () => {
                    this.isLoadingChannels.set(false);
                    this.isLoadingMore.set(false);
                },
            });
    }

    /**
     * Fetches a page of channels and, when no more than one row ({@link CHANNELS_PER_ROW}) would
     * be left unloaded after it, the last page as well, merged into the same batch — so "See
     * More" never stays up just to reveal a handful of channels.
     *
     * @remarks The endpoint pages by a fixed `limit`, so the leftovers cannot ride along by
     * raising it — that would shift every later page's offset. The last page is fetched as its
     * own request instead. If that one fails, the batch still lands and "See More" stays up to
     * retry it.
     *
     * @param fetchPage - Requests one page of the current list (plain or searched).
     * @param page - The page to fetch.
     * @param loadedBefore - Channels already on screen that this batch appends to.
     * @returns The page, with the last page's channels appended when they were folded in.
     */
    private fetchPageWithLastRow(
        fetchPage: (page: number) => Observable<ChannelPage>,
        page: number,
        loadedBefore: number,
    ): Observable<ChannelPage> {
        return fetchPage(page).pipe(
            switchMap((first) => {
                const pagination = first.meta?.pagination;
                const loaded = loadedBefore + (first.data?.length ?? 0);
                const remaining = (pagination?.totalCount ?? 0) - loaded;

                if (!pagination?.hasNextPage || remaining <= 0 || remaining > CHANNELS_PER_ROW) {
                    return of(first);
                }

                return fetchPage(page + 1).pipe(
                    map((last) => ({
                        ...last,
                        data: [...(first.data ?? []), ...(last.data ?? [])],
                    })),
                    catchError(() => of(first)),
                );
            }),
        );
    }

    /**
     * Applies a fetched page to the gallery signals.
     *
     * @param channels - Channels returned for the page.
     * @param pagination - Pagination metadata, when the endpoint returned any.
     * @param append - Whether to append to the current tiles rather than replace them.
     * @returns void
     */
    private applyChannelPage(
        channels: ApiChannel[],
        pagination: { totalCount: number; hasNextPage: boolean; page: number } | undefined,
        append: boolean,
    ): void {
        const mappedItems = this.channelsDataMapped(channels);

        if (append) {
            this.channelItems.update((items) => [...items, ...mappedItems]);
        } else {
            this.channelItems.set(mappedItems);
        }

        if (pagination) {
            this.totalItems.set(pagination.totalCount);
            this.hasMore.set(pagination.hasNextPage);
            this.currentPage.set(pagination.page);
        } else {
            this.totalItems.set(this.channelItems().length);
            this.hasMore.set(false);
        }

        this.isLoadingChannels.set(false);
        this.isLoadingMore.set(false);
    }

    /**
     * Maps channel rows to gallery tiles, resolving genre labels and pill colors.
     *
     * @param channels - Channel rows from the API.
     * @returns Gallery tiles ready for the picker.
     */
    private channelsDataMapped(channels: ApiChannel[]): ChannelGallerySourceItem[] {
        const genreMap = new Map<string, UiGenre>();
        this.genres().forEach((genre) => {
            if (genre.genreId) genreMap.set(genre.genreId, genre);
        });

        return channels.map((channel) => {
            const genreIds = channel.genreIds ?? (channel.genreId ? [channel.genreId] : []);
            const genreObjects = genreIds
                .map((id) => genreMap.get(String(id).trim()))
                .filter((genre): genre is UiGenre => !!genre);

            const genreLabel =
                channel.genreName ||
                (Array.isArray(channel.genreNames) ? channel.genreNames.join(', ') : '') ||
                genreObjects.map((genre) => genre.genreName).join(', ');

            const duration = Number(channel.duration ?? channel.channelDuration ?? 0);
            const totalContents = Number(channel.totalContents ?? channel.totalContent ?? 0);

            return {
                id: channel.channelId,
                name: channel.channelName,
                type: 'image' as const,
                src: channel.thumbnailUrl ?? channel.thumbnail,
                duration: String(duration || 0),
                showThumbnailInfoTag: !!genreLabel,
                infoTagText: genreLabel,
                infoTagTexts: genreObjects.map((genre) => genre.genreName),
                infoTagMaxVisible: 1,
                infoTagMaxWidth: '120px',
                infoTagVariant: genreObjects.length > 0 ? ('custom' as const) : undefined,
                infoTagTextColor: genreObjects[0]?.textColor || '#FFFFFF',
                infoTagBackgroundColor: genreObjects[0]?.bgColor || '',
                infoTagStyles: genreObjects.map((genre) => ({
                    text: genre.textColor,
                    bg: genre.bgColor,
                })),
                metadata: {
                    genre: genreIds[0] ?? '—',
                    description: channel.description,
                    duration: String(duration || 0),
                    totalContents,
                },
            };
        });
    }
}
