/** Angular Imports */
import {
    Component,
    computed,
    inject,
    input,
    output,
    signal,
    untracked,
    viewChild,
} from '@angular/core';
import { RouterLink } from '@angular/router';

/** Third Party Imports */
import { Button, Tabs, ThumbnailItem, ThumbnailItemComponent } from '@ntv360/component-pantry';

/** Core Imports */
import {
    ApiAdvertiserContent,
    ApiAdvertiserProfile,
} from '@core/services/advertisers/advertisers.interface';

import { AdvertiserScrapeService } from '@core/services/advertiser-scrape/advertiser-scrape.service';

/** Shared Imports */
import { StatsCardComponent } from '@shared';
import {
    FilterDropdownComponent,
    FilterOption,
} from '@shared/components/filter-dropdown/filter-dropdown.component';
import { STAT_ICON_COLORS } from '@shared/constants';
import { Stats, StatsData } from '@shared/interfaces';
import { createStatItem } from '@shared/utils';

/** Local Imports */
import {
    ADVERTISER_CONTENT_FILTERS,
    ADVERTISER_CONTENT_LINK_TABS,
} from '../../../../constants/advertiser-profile.constants';
import { formatAdvertiserDate } from '../../../../utils/dealer-advertisers.util';
import { AdvertiserFilterChipsComponent } from '../../../advertiser-filter-chips/advertiser-filter-chips.component';

/** A file as the grid and list show it. */
export interface AdvertiserContentCard {
    /** The file record. */
    item: ApiAdvertiserContent;
    /** Status text. */
    status: string;
    /** Status colour. */
    tone: 'playing' | 'down' | 'idle';
    /** Duration text. */
    duration: string;
    /** Upload date text. */
    uploaded: string;
    /** Size text. */
    size: string;
}

/** Content tab: the advertiser's files with where each one runs. */
@Component({
    selector: 'app-advertiser-content',
    standalone: true,
    imports: [
        AdvertiserFilterChipsComponent,
        Button,
        FilterDropdownComponent,
        RouterLink,
        StatsCardComponent,
        Tabs,
        ThumbnailItemComponent,
    ],
    templateUrl: './advertiser-content.component.html',
    styleUrl: './advertiser-content.component.scss',
})
export class AdvertiserContentComponent {
    /** Advertiser profile. */
    public profile = input.required<ApiAdvertiserProfile>();

    /** Reads uploaded ads; tells which files are being scanned now. */
    protected readonly scrape = inject(AdvertiserScrapeService);

    /** Whether an admin is looking, who filters by user. */
    public isAdminView = input<boolean>(false);

    /** Emitted when the user clicks Upload Media. */
    public uploadMedia = output<void>();

    /** Path of the shared icon sprite. */
    protected spritePath = 'assets/icons/icons-sprite.svg';

    /** Overview panel tabs. */
    protected linkTabs = ADVERTISER_CONTENT_LINK_TABS;

    /** The Filter by dropdown, handed to the chips row. */
    protected filterDropdown = viewChild(FilterDropdownComponent);

    /** Filter by options. */
    protected filterOptions = computed<FilterOption[]>(() => {
        const base = structuredClone(ADVERTISER_CONTENT_FILTERS);
        if (!this.isAdminView()) return base;
        const locations = untracked(this.profile).content.flatMap((item) => item.locations ?? []);
        const options = (id: string, pairs: [string, string][]): FilterOption[] =>
            [...new Map(pairs.filter(([, label]) => label)).entries()]
                .sort((a, b) => a[1].localeCompare(b[1]))
                .map(([value, label]) => ({ id, label, value }));
        return [
            {
                label: 'Dealer',
                searchable: true,
                children: options(
                    'dealer',
                    locations.map((location) => [location.dealerId, location.dealerName]),
                ),
            },
            {
                label: 'Host',
                searchable: true,
                children: options(
                    'host',
                    locations.map((location) => [location.hostLocationId, location.hostName]),
                ),
            },
            ...base,
        ];
    });

    /** Search text. */
    protected search = signal<string>('');

    /** Grid or list. */
    protected view = signal<'grid' | 'list'>('grid');

    /** Ticked filters. */
    private filters = signal<FilterOption[]>([]);

    /** Selected file id. */
    protected selectedId = signal<string | null>(null);

    /** Selected overview tab. */
    protected linkTab = signal<number>(0);

    /** Every file as a card. */
    private cards = computed<AdvertiserContentCard[]>(() =>
        this.profile().content.map((item) => {
            const isDown = item.isScheduled && item.downLocationCount > 0;
            return {
                item,
                status: !item.isScheduled
                    ? 'Not scheduled'
                    : isDown
                      ? `Not playing at ${item.downLocationCount}`
                      : 'Playing',
                tone: !item.isScheduled ? 'idle' : isDown ? 'down' : 'playing',
                duration: item.durationSeconds ? `${item.durationSeconds} sec` : 'N/A',
                uploaded: formatAdvertiserDate(item.uploadedAt),
                size: `${(item.sizeBytes / 1_048_576).toFixed(1)} MB`,
            };
        }),
    );

    /** Files after search and filters. */
    protected shown = computed<AdvertiserContentCard[]>(() => {
        const term = this.search().trim().toLowerCase();
        const picked = this.filters().flatMap((group) => group.children ?? [group]);
        const valuesOf = (id: string): string[] =>
            picked.filter((option) => option.id === id).map((option) => option.value ?? '');
        const kinds = valuesOf('kind');
        const states = valuesOf('state');
        const dealers = valuesOf('dealer');
        const hosts = valuesOf('host');

        return this.cards().filter(
            (card) =>
                ((!dealers.length && !hosts.length) ||
                    card.item.locations?.some(
                        (location) =>
                            (!dealers.length || dealers.includes(location.dealerId)) &&
                            (!hosts.length || hosts.includes(location.hostLocationId)),
                    )) &&
                (!kinds.length || kinds.includes(card.item.kind)) &&
                (!states.length || states.includes(card.tone)) &&
                (!term || card.item.title.toLowerCase().includes(term)),
        );
    });

    /** Files as the shared thumbnail component takes them. */
    protected thumbnails = computed<ThumbnailItem[]>(() =>
        this.shown().map((card) => ({
            id: card.item.contentId,
            name: card.item.title,
            type: card.item.kind,
            thumbnail: card.item.thumbnailUrl,
            size: card.size,
            duration: card.item.durationSeconds ? card.duration : undefined,
            showThumbnailInfoTag: true,
            infoTagText: card.status,
        })),
    );

    /** Ids of the selected files, for the thumbnail highlight. */
    protected selectedIds = computed<Set<string>>(
        () => new Set(this.selectedId() ? [this.selectedId() as string] : []),
    );

    /** Number of files. */
    protected total = computed<number>(() => this.cards().length);

    /** Total Content, Playlist and Screens cards. */
    protected statCards = computed<StatsData[]>(() => {
        const { content, locations } = this.profile();
        const playlists = new Set(content.flatMap((item) => item.playlists.map((list) => list.id)));

        const videos = content.filter((item) => item.kind === 'video').length;
        const listed = content.filter((item) => item.playlists.length > 0).length;
        const screens = locations.reduce((sum, location) => sum + location.screens, 0);
        const screensAtPlayingHosts = locations
            .filter((location) => location.isPlaying)
            .reduce((sum, location) => sum + location.screens, 0);
        const stat = (label: string, value: number, colorClass: string = ''): Stats => ({
            label,
            value: `${value}`,
            colorClass,
        });

        return [
            createStatItem({
                title: 'Total Content',
                description: 'Images & videos in this advertiser’s library',
                iconKey: 'grid-view-glyph',
                ...STAT_ICON_COLORS.infoAlert,
                total: content.length,
                stats: [stat('Videos', videos), stat('Images', content.length - videos)],
            }),
            createStatItem({
                title: 'Playlist',
                description: 'Playlists running any of their content',
                iconKey: 'play',
                ...STAT_ICON_COLORS.success,
                total: playlists.size,
                stats: [
                    stat('Content listed', listed, 'text-success-main'),
                    stat('Not listed', content.length - listed),
                ],
            }),
            createStatItem({
                title: 'Screens',
                description: 'Screens scheduled to show their ads',
                iconKey: 'tv-regular',
                ...STAT_ICON_COLORS.hotPink,
                total: screens,
                stats: [
                    stat('At playing hosts', screensAtPlayingHosts, 'text-success-main'),
                    stat('At affected hosts', screens - screensAtPlayingHosts, 'text-danger-main'),
                ],
            }),
        ];
    });

    /** Selected file. */
    protected selected = computed<AdvertiserContentCard | null>(
        () => this.cards().find((card) => card.item.contentId === this.selectedId()) ?? null,
    );

    /** Playlists, blocks or hosts of the selected file. */
    protected links = computed(() => {
        const card = this.selected();
        if (!card) return [];
        if (this.linkTab() === 2) {
            return card.item.isScheduled
                ? this.profile().locations.map((location) => ({
                      id: location.hostLocationId,
                      name: location.hostName,
                      route: ['/hosts', location.hostLocationId],
                      isDown: !location.isPlaying,
                  }))
                : [];
        }
        const source = this.linkTab() === 0 ? card.item.playlists : card.item.blocks;
        return source.map((link) => ({
            id: link.id,
            name: this.linkTab() === 0 ? link.name : `${link.name} Block`,
            route: ['/playlists'],
            isDown: false,
        }));
    });

    /** Screens running the selected file. */
    protected selectedScreens = computed<number>(() =>
        this.selected()?.item.isScheduled
            ? this.profile().locations.reduce((sum, location) => sum + location.screens, 0)
            : 0,
    );

    /**
     * Applies the search box text.
     *
     * @param event - Input of the search box.
     */
    protected onSearch(event: Event): void {
        this.search.set((event.target as HTMLInputElement).value);
    }

    /**
     * Applies the ticked filters.
     *
     * @param checked - Ticked groups with their ticked options.
     */
    protected onFilterChange(checked: FilterOption[]): void {
        this.filters.set(checked);
    }

    /**
     * Opens or closes a file's overview.
     *
     * @param contentId - File id.
     */
    protected select(contentId: string): void {
        this.selectedId.update((current) => (current === contentId ? null : contentId));
        this.linkTab.set(0);
    }
}
