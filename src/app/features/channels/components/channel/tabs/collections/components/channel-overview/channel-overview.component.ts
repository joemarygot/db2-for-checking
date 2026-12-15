/** Angular Imports */
import {
    Component,
    computed,
    DestroyRef,
    effect,
    inject,
    input,
    output,
    signal,
    untracked,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';

/** Third Party Imports */
import { Skeleton } from '@ntv360/component-pantry';
import { catchError, map, Observable, of } from 'rxjs';

/** Core Imports */
import { ChannelService } from '@core';
import { ApiChannelContentRow, ApiChannelDetail } from '@core/services/channels/channel.interfaces';
import { UsersService } from '@core/services/users/users.service';

/** Shared Imports */
import { SVG_ICONS } from '@shared/constants';
import { FileSizePipe } from '@shared/pipes';
import { formatDateMedium, Logger, withLoading } from '@shared/utils';

/** Local Imports */
import {
    CHANNEL_OVERVIEW_CONTENTS_PAGE_SIZE,
    COLLECTION_DETAIL_ROW_SKELETONS,
    COLLECTION_SKELETON_BARS,
    DISPLAY_NAME_PATTERN,
} from '../../collections.constants';
import {
    CollectionsSkeletonBar,
    UIChannelOverviewContent,
    UIChannelOverviewDetail,
    UICollectionChannel,
} from '../../collections.interfaces';
import {
    formatCollectionCardDuration,
    toChannelContentRows,
    toChannelContentsTotalCount,
    toChannelOverviewContents,
    toUserDisplayName,
} from '../../collections.utils';
import { GenreTagsComponent } from '../genre-tags/genre-tags.component';

/**
 * Channel overview for the Collections tab's details panel (Figma "Info Container — Channel"):
 * cover, name with a new-tab link to the single channel page, genres, description, the
 * created-by / date / duration / size grid, and the channel's content list.
 *
 * @description
 * Header, description, creator, date and duration come with the clicked card (the collections
 * response already carries them); the content list and size load from
 * `GET /api/channels/:id/contents`.
 *
 * @example
 * <app-channel-overview
 *     [channel]="channel"
 *     [channelUrl]="channelUrl(channel.id)"
 *     (genresMoreEnter)="openGenrePopover($event, channel)"
 *     (genresMoreLeave)="scheduleGenrePopoverHide()" />
 */
@Component({
    selector: 'app-channel-overview',
    standalone: true,
    imports: [GenreTagsComponent, Skeleton],
    templateUrl: './channel-overview.component.html',
    styleUrl: './channel-overview.component.scss',
})
export class ChannelOverviewComponent {
    /** Channels API — the channel's contents */
    private channelService = inject(ChannelService);

    /** Users API — resolves the creator's name */
    private usersService = inject(UsersService);

    /** Teardown for every subscription */
    private destroyRef = inject(DestroyRef);

    /** Formats "Channel Size" for the details grid (stateless, so one instance is reused) */
    private fileSizePipe: FileSizePipe = new FileSizePipe();

    /** The clicked channel card */
    public channel = input.required<UICollectionChannel>();

    /** Single channel page, opened in a new tab from the name's link */
    public channelUrl = input<string>('');

    /** Emits the "+N" genre tag when the pointer enters it, for the host's genres popover */
    public genresMoreEnter = output<HTMLElement>();

    /** Emits when the pointer leaves the "+N" genre tag */
    public genresMoreLeave = output<void>();

    /** Sprite-based icon ids */
    public icons: typeof SVG_ICONS = SVG_ICONS;

    /** Relative path to the SVG sprite asset */
    public spritePath: string = 'assets/icons/icons-sprite.svg';

    /** Placeholder rows while the content list loads */
    public rowSkeletons: number[] = COLLECTION_DETAIL_ROW_SKELETONS;

    /** The channel's content rows from `GET /api/channels/:id/contents`, or `null` until they land */
    public contentRows = signal<ApiChannelContentRow[] | null>(null);

    /** Whether the content list is loading */
    public isLoading = signal<boolean>(false);

    /** Creator's display name, or `'—'` once resolved without one */
    public creatorName = signal<string>('');

    /** Whether the channel detail (`GET /api/channels/:id`) is loading */
    public isLoadingDetail = signal<boolean>(false);

    /** `totalSize` from the channel detail, in bytes; `null` until it lands or when absent */
    public contentSize = signal<number | null>(null);

    /** Content list rows, in play order */
    public contents = computed<UIChannelOverviewContent[]>(() =>
        toChannelOverviewContents(this.contentRows() ?? []),
    );

    /** `channelDuration` from the channel detail, in seconds; `null` until it lands */
    public channelDuration = signal<number | null>(null);

    /** Runtime label — the channel detail's total, else the card's */
    public durationLabel = computed<string>(() => {
        const seconds: number | null = this.channelDuration();
        return seconds === null
            ? this.channel().durationLabel
            : formatCollectionCardDuration(seconds);
    });

    /** Skeleton bars for a loading content row's title and VIDEO / IMAGE tag */
    public contentInfoSkeletons: CollectionsSkeletonBar[] =
        COLLECTION_SKELETON_BARS.overviewContentInfo;

    /** The 2×2 details grid, in Figma order; a `null` value shows that cell's skeleton */
    public detailItems = computed<UIChannelOverviewDetail[]>(() => [
        {
            label: 'Created by',
            iconKey: SVG_ICONS.user,
            value: this.creatorName() || null,
            skeletonWidth: '96px',
        },
        {
            label: 'Date created',
            iconKey: SVG_ICONS.calendar,
            value: formatDateMedium(this.channel().createdAt),
            skeletonWidth: '80px',
        },
        {
            label: 'Channel Duration',
            iconKey: SVG_ICONS.clock,
            value: this.durationLabel(),
            skeletonWidth: '56px',
        },
        {
            label: 'Channel Size',
            iconKey: SVG_ICONS.hardDrive,
            value: this.channelSizeLabel(),
            skeletonWidth: '64px',
        },
    ]);

    /** `meta.pagination.totalCount` from the contents endpoint; `null` until it lands */
    public contentsTotalCount = signal<number | null>(null);

    /** "Content List (N)" count — the endpoint's total, else the card's */
    public contentCount = computed<number>(
        () => this.contentsTotalCount() ?? this.channel().totalContents,
    );

    /** Last page of the content list loaded so far */
    public contentsPage = signal<number>(1);

    /** Whether "Show More" is loading the next page */
    public isLoadingMore = signal<boolean>(false);

    /** Whether the endpoint has rows past the ones loaded */
    public hasMoreContents = computed<boolean>(
        () => (this.contentRows()?.length ?? 0) < (this.contentsTotalCount() ?? 0),
    );

    constructor() {
        // Each newly clicked channel starts empty and loads its own detail, contents and creator.
        effect(() => {
            const channel: UICollectionChannel = this.channel();
            untracked(() => {
                this.loadDetail(channel.id);
                this.loadContents(channel.id);
                this.resolveCreator(channel);
            });
        });
    }

    /**
     * Appends the next page of the channel's contents to the list.
     */
    public showMoreContents(): void {
        if (this.isLoadingMore() || !this.hasMoreContents()) return;

        const id: string = this.channel().id;
        const page: number = this.contentsPage() + 1;
        this.fetchContents(id, page)
            .pipe(withLoading(this.isLoadingMore), takeUntilDestroyed(this.destroyRef))
            .subscribe((response) => {
                if (!response || this.channel().id !== id) return;
                this.contentsPage.set(page);
                this.contentRows.update((rows) => [
                    ...(rows ?? []),
                    ...toChannelContentRows(response),
                ]);
                this.contentsTotalCount.set(toChannelContentsTotalCount(response));
            });
    }

    /**
     * "Channel Size" cell value: `null` (skeleton) while the detail loads, `'—'` when it has no
     * `totalSize`.
     *
     * @returns The formatted size, `'—'`, or `null`.
     */
    private channelSizeLabel(): string | null {
        if (this.isLoadingDetail()) return null;
        const bytes: number | null = this.contentSize();
        return bytes === null ? '—' : this.fileSizePipe.transform(bytes);
    }

    /**
     * Loads the channel's whole-channel totals from `GET /api/channels/:id` — the contents
     * endpoint pages its rows, so its own duration and sizes only cover the first page.
     *
     * @param id - The channel id.
     */
    private loadDetail(id: string): void {
        this.channelDuration.set(null);
        this.contentSize.set(null);

        this.channelService
            .getChannelById(id)
            .pipe(
                withLoading(this.isLoadingDetail),
                catchError((err: unknown) => {
                    Logger.error('ChannelOverviewComponent', 'Failed to load channel detail:', err);
                    return of(null);
                }),
                takeUntilDestroyed(this.destroyRef),
            )
            .subscribe((response) => {
                if (!response || this.channel().id !== id) return;
                const detail: ApiChannelDetail = response.data;
                this.channelDuration.set(detail.channelDuration ?? detail.duration ?? null);
                this.contentSize.set(detail.totalSize ?? null);
            });
    }

    /**
     * Loads the first page of a channel's contents, with its `pagination.totalCount`.
     *
     * @param id - The channel id.
     */
    private loadContents(id: string): void {
        this.contentRows.set(null);
        this.contentsTotalCount.set(null);
        this.contentsPage.set(1);

        this.fetchContents(id, 1)
            .pipe(withLoading(this.isLoading), takeUntilDestroyed(this.destroyRef))
            .subscribe((response) => {
                // A slower response for a channel the user has already moved off is dropped.
                if (this.channel().id !== id) return;
                this.contentRows.set(toChannelContentRows(response));
                this.contentsTotalCount.set(toChannelContentsTotalCount(response));
            });
    }

    /**
     * Fetches one page of a channel's contents; errors are logged and resolve to `null`.
     *
     * @param id - The channel id.
     * @param page - The 1-based page to fetch.
     * @returns The raw response, or `null` on failure.
     */
    private fetchContents(id: string, page: number): Observable<unknown> {
        // Typed as a paged list in the service, but this endpoint actually answers with the
        // channel itself and its rows nested — read it as `unknown` and narrow.
        const response$: Observable<unknown> = this.channelService.getChannelContents(id, {
            page,
            limit: CHANNEL_OVERVIEW_CONTENTS_PAGE_SIZE,
        });
        return response$.pipe(
            catchError((err: unknown) => {
                Logger.error('ChannelOverviewComponent', 'Failed to load contents:', err);
                return of(null);
            }),
        );
    }

    /**
     * Resolves the creator's display name — the one the API sent, else looked up by user id.
     *
     * @param channel - The clicked channel.
     */
    private resolveCreator(channel: UICollectionChannel): void {
        const userId: string = channel.createdBy.trim();
        // Known without a lookup: the API's own name, no creator at all, or a value that is
        // already a display name rather than a user id. Empty means "look it up".
        const knownName: string =
            channel.createdByName ||
            (!userId ? '—' : DISPLAY_NAME_PATTERN.test(userId) ? userId : '');
        this.creatorName.set(knownName);
        if (knownName) return;

        const displayName$: Observable<string> = this.usersService.getUserById(userId).pipe(
            map((response) => toUserDisplayName(response.data)),
            catchError((err: unknown) => {
                Logger.error('ChannelOverviewComponent', 'Failed to resolve creator:', err);
                return of('');
            }),
        );
        displayName$.pipe(takeUntilDestroyed(this.destroyRef)).subscribe((name) => {
            if (this.channel().id !== channel.id) return;
            this.creatorName.set(name || '—');
        });
    }
}
