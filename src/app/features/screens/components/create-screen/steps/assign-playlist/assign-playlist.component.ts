/** Angular Imports */
import { NgTemplateOutlet } from '@angular/common';
import {
    afterNextRender,
    afterRenderEffect,
    Component,
    computed,
    DestroyRef,
    effect,
    ElementRef,
    inject,
    Injector,
    input,
    model,
    Signal,
    signal,
    untracked,
} from '@angular/core';
import { takeUntilDestroyed, toObservable } from '@angular/core/rxjs-interop';

/** Third Party Imports */
import {
    Playlist,
    ScreenTemplate,
    ScreenTemplateDefinition,
    ZoneData,
} from '@ntv360/component-pantry';
import {
    catchError,
    combineLatest,
    debounce,
    filter,
    map,
    Observable,
    of,
    switchMap,
    tap,
    timer,
} from 'rxjs';

/** Core Imports */
import { ApiPlaylist, DealerService, PlaylistsService } from '@core';

/** Shared Imports */
import { AsyncAutocompleteFetcher, BaseQueryParams } from '@shared';
import { SVG_ICONS } from '@shared/constants';

/** Local Imports */
import {
    CREATE_SCREEN_ASSIGN_PREVIEW_LIMIT,
    CREATE_SCREEN_PLAYLIST_PAGE_SIZE,
} from '@features/screens/constants';
import {
    CreateScreenPreviewContent,
    CreateScreenZoneAssignment,
} from '@features/screens/interfaces';
import { ContentPreviewComponent } from '../../components/content-preview/content-preview.component';
import { PlaylistPickerComponent } from '../../components/playlist-picker/playlist-picker.component';
import { ZoneItemComponent } from '../../components/zone-item/zone-item.component';
import { CreateScreenContentsStore } from '../../create-screen-contents.store';

/** Milliseconds a zone's expand animation takes. */
const ZONE_EXPAND_MS: number = 320;

/** Create Screen step 2 — Assign Playlist to Zones. Shows the chosen template's zones as a list and as the pantry's `ntv-screen-template` editor. */
@Component({
    selector: 'app-create-screen-assign-playlist',
    standalone: true,
    imports: [
        ContentPreviewComponent,
        NgTemplateOutlet,
        PlaylistPickerComponent,
        ScreenTemplate,
        ZoneItemComponent,
    ],
    templateUrl: './assign-playlist.component.html',
    styleUrl: './assign-playlist.component.scss',
})
export class AssignPlaylistStepComponent {
    /** SVG icon lookup for the sprite. */
    protected readonly icons = SVG_ICONS;

    /** Path to the shared SVG sprite. */
    protected readonly spritePath: string = 'assets/icons/icons-sprite.svg';

    /** Most items the content preview shows. */
    protected readonly previewLimit = CREATE_SCREEN_ASSIGN_PREVIEW_LIMIT;

    /** Dealers API, the source of a dealer's playlists. */
    private dealerService = inject(DealerService);

    /** Playlists API, the source of every playlist for a demo screen and of playlist content. */
    private playlistsService = inject(PlaylistsService);

    /** Playlist content, shared with the Publish step. */
    private contentsStore = inject(CreateScreenContentsStore);

    /** Whether Reload Playlists is refetching. */
    public isReloading: Signal<boolean> = this.contentsStore.isReloading;

    /** Destroy ref for subscription teardown. */
    private destroyRef = inject(DestroyRef);

    /** This component's element, searched for the open zone to scroll to. */
    private host = inject<ElementRef<HTMLElement>>(ElementRef);

    /** Injector the after-render scroll hook runs in. */
    private injector = inject(Injector);

    /**
     * Arrangement of the step: Create Screen's (zones beside the editor, preview below) or the
     * Change Template modal's (editor and preview beside a column of the projected
     * `[assignSide]` card over the zones).
     */
    public layout = input<'create' | 'change-template'>('create');

    /** Template picked in step 1, or `null` until one is. */
    public template = input<ScreenTemplateDefinition | null>(null);

    /** Dealer the screen belongs to; empty for a demo screen, which can use any playlist. */
    public dealerId = input<string>('');

    /** Playlist assigned to each zone, keyed by zone id. Owned by the Create Screen page. */
    public assignments = model<Record<string, CreateScreenZoneAssignment>>({});

    /** Zone highlighted in the editor and shown in the content preview. */
    public selectedZone = signal<string | null>(null);

    /** Zone whose playlist dropdown is open in the list, or `null` while every one is closed. */
    public expandedZone = signal<string | null>(null);

    /** Text typed in the dropdown's Search Playlists box. */
    public searchText = signal<string>('');

    /** Playlists the dropdown lists for the current search, a page at a time. */
    public playlistOptions = signal<CreateScreenZoneAssignment[]>([]);

    /** Whether the playlist API has more pages for the current search. */
    public hasMorePlaylists = signal<boolean>(false);

    /** Whether the first page of the dropdown is loading. */
    public isListLoading = signal<boolean>(false);

    /** Whether a later page of the dropdown is loading. */
    public isLoadingMore = signal<boolean>(false);

    /** Bumped by Reload Playlists so the open dropdown fetches again. */
    private reloadTick = signal<number>(0);

    /** Last playlist page fetched for the dropdown. */
    private playlistPage: number = 1;

    /** Zones for the list, topmost layer last, as the design orders them. */
    public zoneList = computed<ZoneData[]>(() =>
        [...(this.template()?.zones ?? [])].sort((a, b) => b.zIndex - a.zIndex),
    );

    /** Zones for the editor, each carrying its assigned playlist. */
    public canvasZones = computed<ZoneData[]>(() =>
        (this.template()?.zones ?? []).map((zone) => ({
            ...zone,
            playlistId: this.assignments()[this.zoneKey(zone)]?.playlistId ?? '',
        })),
    );

    /**
     * Assigned playlists with their loaded content, for the editor to play in each zone. Blocks
     * are split into their entries, since a Block row has no picture of its own.
     */
    public availablePlaylists = computed<Playlist[]>(() =>
        Object.values(this.assignments()).map(({ playlistId, playlistName }) => ({
            id: playlistId,
            name: playlistName,
            contents: this.contentsStore.templateContents(playlistId),
        })),
    );

    /** Number of zones that have a playlist. */
    public assignedCount = computed<number>(
        () => this.zoneList().filter((zone) => !!this.assignments()[this.zoneKey(zone)]).length,
    );

    /** Zone the content preview is narrowed to, or `null` while it shows every zone's playlist. */
    public previewZone = computed<ZoneData | null>(
        () => this.zoneList().find((zone) => this.zoneKey(zone) === this.selectedZone()) ?? null,
    );

    /** What the preview header says it is showing: the selected zone, else all contents. */
    public previewLabel = computed<string>(() => this.previewZone()?.name ?? 'All Contents');

    /** The selected zone's playlist, which titles the Change Template preview; `null` if none. */
    protected previewPlaylist = computed<{ id: string; name: string } | null>(() => {
        const zone = this.previewZone();
        const assignment = zone ? this.assignments()[this.zoneKey(zone)] : undefined;
        return assignment ? { id: assignment.playlistId, name: assignment.playlistName } : null;
    });

    /**
     * Content the preview shows: the selected zone's playlist, or with no zone selected the
     * playlist of every zone, each playlist once.
     */
    public previewContents = computed<CreateScreenPreviewContent[]>(() => {
        const zone = this.previewZone();
        const zones = zone ? [zone] : this.zoneList();
        const playlistIds = new Set(
            zones.map((z) => this.assignments()[this.zoneKey(z)]?.playlistId).filter(Boolean),
        );
        return [...playlistIds].flatMap((id) => this.contentsStore.contents()[id as string] ?? []);
    });

    /** Names of the zones whose assigned playlist's content is still loading */
    public loadingZoneNames = computed<string[]>(() => {
        const contents = this.contentsStore.contents();
        return this.zoneList()
            .filter((zone) => {
                const playlistId = this.assignments()[this.zoneKey(zone)]?.playlistId;
                return !!playlistId && !contents[playlistId];
            })
            .map((zone) => zone.name);
    });

    /** Whether a zone's dropdown is open. */
    private isListOpen = computed<boolean>(() => this.expandedZone() !== null);

    public constructor() {
        // Assignments can arrive without their content (restored after a refresh), so fetch it.
        effect(() => {
            const playlistIds = Object.values(this.assignments()).map((a) => a.playlistId);
            untracked(() => playlistIds.forEach((id) => this.contentsStore.load(id)));
        });

        // Marks the editor's zones whose playlist content is loading, which the styles cover with
        // a skeleton; the pantry editor has no loading state of its own.
        afterRenderEffect(() => {
            this.canvasZones();
            this.markLoadingZones(new Set(this.loadingZoneNames()));
        });

        // The dropdown's first page: refetched when it opens, the search settles, the dealer
        // changes or Reload Playlists is pressed. A newer request cancels an older one.
        combineLatest([
            // Typing waits 300ms; an empty box (the first open, or text cleared) doesn't.
            toObservable(this.searchText).pipe(debounce((term) => (term ? timer(300) : of(0)))),
            toObservable(this.reloadTick),
            toObservable(this.dealerId),
            toObservable(this.isListOpen),
        ])
            .pipe(
                filter(([, , , open]) => open),
                tap(() => {
                    this.playlistPage = 1;
                    this.playlistOptions.set([]);
                    this.isListLoading.set(true);
                }),
                switchMap(([term]) => this.requestPlaylists(1, term)),
                takeUntilDestroyed(this.destroyRef),
            )
            .subscribe(({ options, hasNextPage }) => {
                this.playlistOptions.set(options);
                this.hasMorePlaylists.set(hasNextPage);
                this.isListLoading.set(false);
            });
    }

    /**
     * Fetches a page of playlists for the picker, filtered by name when searching. A dealer's
     * screen only sees that dealer's playlists; a demo screen sees them all.
     *
     * @param request - Page, page size and search term from the autocomplete.
     * @returns The page's options, valued by playlist id and labelled with the playlist name.
     */
    public readonly fetchPlaylists: AsyncAutocompleteFetcher = ({ page, limit, search }) => {
        const params: BaseQueryParams = { page, limit };
        if (search) params.filters = { playlistName: { _ilike: search } };
        const dealerId = this.dealerId();
        const request = dealerId
            ? this.dealerService.getDealerPlaylists(dealerId, params)
            : this.playlistsService.getPlaylists(params);
        return request.pipe(
            map((res) => ({
                options: (res.data ?? []).map((playlist: ApiPlaylist) => ({
                    label: playlist.playlistName,
                    value: playlist.playlistId,
                })),
                hasNextPage: res.meta?.pagination?.hasNextPage ?? false,
            })),
            catchError(() => of({ options: [], hasNextPage: false })),
        );
    };

    /**
     * Stable key of a zone: its id, falling back to its name, matching the editor's own key.
     *
     * @param zone - The zone.
     * @returns The zone key.
     */
    public zoneKey(zone: ZoneData): string {
        return zone.id ?? zone.name;
    }

    /**
     * Playlist name shown under a zone in the list.
     *
     * @param zone - The zone.
     * @returns The assigned playlist's name, or the "Assign Playlist" prompt.
     */
    public zoneSubtitle(zone: ZoneData): string {
        return this.assignments()[this.zoneKey(zone)]?.playlistName ?? 'Assign Playlist';
    }

    /**
     * Opens a zone's playlist dropdown from the list, or closes it when it is already open.
     *
     * @param zone - The clicked zone.
     */
    public onZoneListClick(zone: ZoneData): void {
        const key = this.zoneKey(zone);
        if (this.expandedZone() === key) {
            this.collapseList();
            return;
        }
        this.expandZone(key);
    }

    /**
     * Selects a zone and opens its playlist dropdown, starting from an empty search.
     *
     * @param zoneKey - Key of the zone to assign to.
     */
    public expandZone(zoneKey: string): void {
        this.selectedZone.set(zoneKey);
        this.searchText.set('');
        this.expandedZone.set(zoneKey);

        this.scrollOpenZoneIntoView();
    }

    /**
     * Handles a click on a zone in the template preview: opens that zone in the list, or closes
     * the list when the click unselects it.
     *
     * @param zoneKey - The clicked zone's key, or `null` when it was unselected.
     */
    public onCanvasZoneSelected(zoneKey: string | null): void {
        if (zoneKey) this.expandZone(zoneKey);
        else this.collapseList();
    }

    /** Scrolls the open zone into view in the zone list, again once its expand animation ends. */
    private scrollOpenZoneIntoView(): void {
        const scroll = (): void =>
            this.host.nativeElement
                .querySelector('.zone-item--active')
                ?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
        afterNextRender(scroll, { injector: this.injector });
        setTimeout(scroll, ZONE_EXPAND_MS);
    }

    /**
     * Assigns a playlist to the open zone, loads its content, then opens the next zone that
     * still has none, or closes the dropdown when every zone has one.
     *
     * @param playlist - The playlist picked in the dropdown.
     */
    public onSelectPlaylist(playlist: CreateScreenZoneAssignment): void {
        const zoneKey = this.expandedZone();
        if (!zoneKey) return;

        this.assignments.update((current) => ({ ...current, [zoneKey]: playlist }));
        this.contentsStore.load(playlist.playlistId);

        const next = this.nextUnassignedZone(zoneKey);
        if (next) this.expandZone(next);
        else this.collapseList();
    }

    /**
     * Toggles the loading mark on each editor zone, matched to its zone by the name on its chip.
     *
     * @param loadingNames - Names of the zones whose playlist content is loading.
     */
    private markLoadingZones(loadingNames: Set<string>): void {
        this.host.nativeElement
            .querySelectorAll<HTMLElement>('.assign__canvas ntv-screen-zone')
            .forEach((zone) => {
                const name = zone.querySelector('.screen-zone__chip')?.textContent?.trim() ?? '';
                zone.classList.toggle('screen-zone-host--loading', loadingNames.has(name));
            });
    }

    /** Closes the open dropdown and clears its search. */
    private collapseList(): void {
        this.searchText.set('');
        this.expandedZone.set(null);
    }

    /**
     * Takes the text typed in the pantry searchbar, which has no value output of its own; the
     * input's event bubbles up to the searchbar's element.
     *
     * @param event - The bubbled input event.
     */
    public onSearchInput(event: Event): void {
        const value = (event.target as HTMLInputElement).value;
        if (value === this.searchText()) return;

        // Show the loading rows straight away instead of the old results while the search waits.
        this.isListLoading.set(true);
        this.searchText.set(value);
    }

    /**
     * Loads the next dropdown page when the list is scrolled near its end.
     *
     * @param event - The list's scroll event.
     */
    public onListScroll(event: Event): void {
        const list = event.target as HTMLElement;
        const nearEnd = list.scrollTop + list.clientHeight >= list.scrollHeight - 40;
        const isBusy = this.isLoadingMore() || this.isListLoading();
        if (!nearEnd || !this.hasMorePlaylists() || isBusy) return;

        this.isLoadingMore.set(true);
        this.requestPlaylists(this.playlistPage + 1, this.searchText())
            .pipe(takeUntilDestroyed(this.destroyRef))
            .subscribe(({ options, hasNextPage }) => {
                this.playlistPage += 1;
                this.playlistOptions.update((current) => [...current, ...options]);
                this.hasMorePlaylists.set(hasNextPage);
                this.isLoadingMore.set(false);
            });
    }

    /** Refetches the content of every assigned playlist and the open dropdown's list. */
    public reloadPlaylists(): void {
        this.reloadTick.update((tick) => tick + 1);
        this.contentsStore.reload(Object.values(this.assignments()).map((a) => a.playlistId));
    }

    /**
     * One page of the dropdown's playlists.
     *
     * @param page - Page number, starting at 1.
     * @param term - Search text, empty for every playlist.
     * @returns The page's playlists and whether more follow.
     */
    private requestPlaylists(
        page: number,
        term: string,
    ): Observable<{ options: CreateScreenZoneAssignment[]; hasNextPage: boolean }> {
        return this.fetchPlaylists({
            page,
            limit: CREATE_SCREEN_PLAYLIST_PAGE_SIZE,
            search: term,
        }).pipe(
            map(({ options, hasNextPage }) => ({
                options: options.map((option) => ({
                    playlistId: String(option.value),
                    playlistName: option.label,
                })),
                hasNextPage,
            })),
        );
    }

    /**
     * The zone after the given one, in list order, that has no playlist yet.
     *
     * @param currentKey - Key of the zone just assigned.
     * @returns The next unassigned zone's key, or `null` when none is left.
     */
    private nextUnassignedZone(currentKey: string): string | null {
        const keys = this.zoneList().map((zone) => this.zoneKey(zone));
        const ordered = [...keys.slice(keys.indexOf(currentKey) + 1), ...keys];
        return ordered.find((key) => key !== currentKey && !this.assignments()[key]) ?? null;
    }
}
