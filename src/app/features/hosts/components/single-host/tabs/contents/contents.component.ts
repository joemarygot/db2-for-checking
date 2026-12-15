/** Angular Imports */
import { Component, computed, DestroyRef, inject, input, signal } from '@angular/core';
import { takeUntilDestroyed, toObservable } from '@angular/core/rxjs-interop';
import { Router } from '@angular/router';

/** Third Party Imports */
import { Button, Skeleton, ThumbnailItem, ThumbnailItemComponent } from '@ntv360/component-pantry';

/** Core Imports */
import { HostContentMediaType, HostsService } from '@core';

/** Shared Imports */
import { PaginationInfoComponent, SearchbarComponent } from '@shared/components';
import { SVG_ICONS, SVG_SPRITE_PATH } from '@shared/constants';
import { getSkeletonArray } from '@shared/utils';

/** Feature Imports */
import {
    HOST_CONTENT_DETAIL_BASE_PATH,
    HOST_CONTENT_MEDIA_FILTERS,
    HOST_CONTENT_PAGE_SIZE,
    HOST_CONTENT_SEARCH_FIELDS,
    HOST_CONTENT_TILE_HEIGHT,
} from '@features/hosts/constants';
import { HostContentMediaFilter, HostContentMediaFilterOption } from '@features/hosts/interface';
import { mapHostContentToTile } from '@features/hosts/utils/host-contents.util';

@Component({
    selector: 'app-contents',
    standalone: true,
    imports: [
        Button,
        PaginationInfoComponent,
        SearchbarComponent,
        Skeleton,
        ThumbnailItemComponent,
    ],
    templateUrl: './contents.component.html',
    styleUrl: './contents.component.scss',
})
export class ContentsComponent {
    /** Hosts API service */
    private hostsService = inject(HostsService);

    /** Router used to open a content's page */
    private router = inject(Router);

    /** Teardown reference for subscriptions */
    private destroyRef = inject(DestroyRef);

    /** Host location id whose contents are listed */
    public hostId = input.required<string>();

    /** Path to the shared SVG sprite */
    public spritePath: string = SVG_SPRITE_PATH;

    /** Sprite icon lookup */
    public icons: typeof SVG_ICONS = SVG_ICONS;

    /** Height of each content tile */
    public tileHeight: string = HOST_CONTENT_TILE_HEIGHT;

    /** Placeholder tiles shown while a page loads */
    public contentSkeletons: number[] = getSkeletonArray(HOST_CONTENT_PAGE_SIZE);

    /** Options of the Filter by dropdown */
    public mediaFilters: HostContentMediaFilterOption[] = HOST_CONTENT_MEDIA_FILTERS;

    /** Tiles loaded so far */
    public contents = signal<ThumbnailItem[]>([]);

    /** Total contents matching the search and filter */
    public totalCount = signal<number>(0);

    /** Current search term */
    public searchTerm = signal<string>('');

    /** Selected media-type filter */
    public mediaFilter = signal<HostContentMediaFilter>('all');

    /** Media type sent to the API, null for all */
    private mediaType = computed<HostContentMediaType | null>(() => {
        const filter = this.mediaFilter();
        return filter === 'all' ? null : filter;
    });

    /** Whether the Filter by dropdown is open */
    public isFilterOpen = signal<boolean>(false);

    /** 1-based page to load */
    public page = signal<number>(1);

    /** Whether the first page is loading */
    public isLoading = signal<boolean>(true);

    /** Whether a Show More request is in flight */
    public isPageLoading = signal<boolean>(false);

    /** Label of the Filter by button */
    public filterLabel = computed<string>(
        () => this.mediaFilters.find((option) => option.value === this.mediaFilter())?.label ?? '',
    );

    constructor() {
        this.initContentsStream();
    }

    /**
     * Applies a new search term and reloads from the first page.
     *
     * @param term - Search input value
     */
    public onSearch(term: string): void {
        const next = term.trim();
        if (next === this.searchTerm()) return;

        this.resetPaging();
        this.searchTerm.set(next);
    }

    /** Opens or closes the Filter by dropdown */
    public toggleFilter(): void {
        this.isFilterOpen.update((open) => !open);
    }

    /**
     * Applies a media-type filter and reloads from the first page.
     *
     * @param filter - Selected media type
     */
    public selectMediaFilter(filter: HostContentMediaFilter): void {
        this.isFilterOpen.set(false);
        if (filter === this.mediaFilter()) return;

        this.resetPaging();
        this.mediaFilter.set(filter);
    }

    /** Loads the next page and appends it */
    public onShowMore(): void {
        if (this.isPageLoading() || this.contents().length >= this.totalCount()) return;

        this.isPageLoading.set(true);
        this.page.update((page) => page + 1);
    }

    /**
     * Opens the Single Media Library page of the tile in a new tab.
     *
     * @param item - Clicked content tile
     */
    public onView(item: ThumbnailItem): void {
        const url = this.router.serializeUrl(
            this.router.createUrlTree([HOST_CONTENT_DETAIL_BASE_PATH, String(item.id)]),
        );

        window.open(url, '_blank');
    }

    /** Starts the next request from the first page */
    private resetPaging(): void {
        this.isLoading.set(true);
        this.page.set(1);
    }

    /** Subscribes to the host's contents stream that fills the grid */
    private initContentsStream(): void {
        this.hostsService
            .getHostContentsStream({
                hostId$: toObservable(this.hostId),
                searchTerm$: toObservable(this.searchTerm),
                mediaType$: toObservable(this.mediaType),
                page$: toObservable(this.page),
                limit: HOST_CONTENT_PAGE_SIZE,
                searchFields: HOST_CONTENT_SEARCH_FIELDS,
            })
            .pipe(takeUntilDestroyed(this.destroyRef))
            .subscribe((res) => {
                const tiles = res.data.map(mapHostContentToTile);
                this.contents.update((current) => (res.page > 1 ? [...current, ...tiles] : tiles));
                this.totalCount.set(res.total);
                this.isPageLoading.set(false);
                this.isLoading.set(false);
            });
    }
}
