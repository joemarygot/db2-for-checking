import type { MockedObject } from 'vitest';
/** Angular Imports */
import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { provideZonelessChangeDetection } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { provideRouter } from '@angular/router';
import { Observable, of, Subject, throwError } from 'rxjs';

/** Local Imports */
import {
    BlocksService,
    ChannelService,
    LicensesService,
    PlaylistsService,
    TemplatesService,
    TemplateZonesService,
} from '@core';
import { ApiTemplateZone } from '@core/services/template-zones/template-zones.interface';
import { PLAYLIST_CONTENT_TYPE_FILTER_ID } from '@features/playlists/constants';
import { BaseQueryParams, FilterOption } from '@shared';
import {
    BlockCardComponent,
    FilterDropdownComponent,
    SearchbarComponent,
} from '@shared/components';
import { getFileTypes } from '@shared/utils';
import { LicenseContentComponent } from './license-content.component';

/** Wraps a fixture in an observable of whatever type the spied method returns. */
function reply<T = any>(value: unknown): Observable<T> {
    return of(value as T);
}

/** The license's screen: two zones, each with its own playlist. */
const SCREEN_INFO = {
    screenName: 'Lobby Screen',
    screenTemplate: 'Two Zone',
    screenPlaylists: [
        { zone: 'Main', playlistId: 'playlist-a', playlistName: 'Morning Loop' },
        { zone: 'Ticker', playlistId: 'playlist-b', playlistName: 'Evening Loop' },
    ],
};

/** The same screen with only its Main zone's playlist, for tests that read a single playlist's contents. */
const SINGLE_PLAYLIST_SCREEN = {
    ...SCREEN_INFO,
    screenPlaylists: SCREEN_INFO.screenPlaylists.slice(0, 1),
};

/** A media entry inside a playlist content. */
function entry(contentId: string, title: string, fileType: string): Record<string, unknown> {
    return {
        contentId,
        title,
        fileType,
        url: `https://cdn.test/${title}`,
        thumbnail: `https://cdn.test/thumb-${title}`,
        duration: 10,
    };
}

/** A single image or video playlist content. */
function single(id: string, playlistId: string, media: Record<string, unknown>): unknown {
    return {
        playlistContentId: id,
        playlistId,
        contentType: 'media',
        contentId: media['contentId'],
        channelId: '',
        blockId: null,
        sequence: 1,
        duration: 10,
        isFullscreen: false,
        metadata: null,
        createdAt: '2026-10-01T00:00:00Z',
        contents: [media],
        schedules: [],
    };
}

/** A Block playlist content holding the given entries. */
function block(id: string, playlistId: string, blockId: string, items: unknown[]): unknown {
    return {
        playlistContentId: id,
        playlistId,
        contentType: 'block',
        contentId: '',
        channelId: '',
        blockId,
        sequence: 2,
        duration: 20,
        isFullscreen: false,
        metadata: null,
        createdAt: '2026-10-01T00:00:00Z',
        contents: items,
        schedules: [],
    };
}

/** Each playlist's contents, as `GET /api/playlists/:id/contents` returns them. */
const PLAYLIST_CONTENTS: Record<string, unknown[]> = {
    'playlist-a': [
        single('pc-a1', 'playlist-a', entry('c-1', 'Sunrise.jpg', 'image/jpeg')),
        block('pc-a2', 'playlist-a', 'block-1', [
            entry('c-2', 'Coffee.jpg', 'image/jpeg'),
            entry('c-3', 'Bagel.jpg', 'image/jpeg'),
        ]),
    ],
    'playlist-b': [
        single('pc-b1', 'playlist-b', entry('c-4', 'Evening.mp4', 'video/mp4')),
        single('pc-b2', 'playlist-b', entry('c-5', 'Sunset.jpg', 'image/jpeg')),
    ],
};

describe('LicenseContentComponent', () => {
    let fixture: ComponentFixture<LicenseContentComponent>;
    let licensesService: MockedObject<LicensesService>;
    let playlistsService: MockedObject<PlaylistsService>;
    let blocksService: MockedObject<BlocksService>;
    let channelService: MockedObject<ChannelService>;
    let templatesService: MockedObject<TemplatesService>;
    let templateZonesService: MockedObject<TemplateZonesService>;

    const host = (): HTMLElement => fixture.nativeElement as HTMLElement;
    const component = (): LicenseContentComponent => fixture.componentInstance;
    const pageText = (): string => (host().textContent ?? '').replace(/\s+/g, ' ');

    /** Id of the playlist the card shows. */
    const selectedPlaylist = (): string | null => component()['selectedPlaylistId']();

    /** Switches the card to another playlist, the way a zone on the screen will. */
    const selectPlaylist = async (playlistId: string): Promise<void> => {
        component()['selectedPlaylistId'].set(playlistId);
        await fixture.whenStable();
    };

    /** What the Playlist Content card shows: single items by name, Blocks as `Block: <name>`. */
    const shownContent = (): string[] => {
        const seen = new Set<number>();
        return component()
            ['gridCells']()
            .flatMap((cell) => {
                if (cell.kind === 'single') return [cell.card.name];
                if (seen.has(cell.index)) return [];
                seen.add(cell.index);
                return [`Block: ${cell.card.name}`];
            });
    };

    /** Arguments of the most recent contents request, typed loosely to keep Jasmine's matcher shallow. */
    const lastPageRequest = (): unknown[] => playlistsService.getPlaylistContents.mock.lastCall!;

    /** Creates the tab for `license-1`. */
    const createTab = async (): Promise<void> => {
        fixture = TestBed.createComponent(LicenseContentComponent);
        fixture.componentRef.setInput('licenseId', 'license-1');
        await fixture.whenStable();
    };

    const click = async (el: HTMLElement): Promise<void> => {
        el.click();
        await fixture.whenStable();
    };

    /** Content page reads, leaving out the one-item reads that only count each playlist's items. */
    const contentPageCalls = (): Parameters<PlaylistsService['getPlaylistContents']>[] =>
        playlistsService.getPlaylistContents.mock.calls.filter(([, query]) => query?.limit !== 1);

    /** Makes the screen play a single playlist, so showing every playlist is showing just that one. */
    const useSinglePlaylistScreen = (): void => {
        licensesService.getPlaylistScreensByLicenseId.mockReturnValue(
            reply({ data: SINGLE_PLAYLIST_SCREEN }),
        );
    };

    beforeEach(async () => {
        licensesService = {
            getPlaylistScreensByLicenseId: vi
                .fn()
                .mockName('LicensesService.getPlaylistScreensByLicenseId'),
            getContentStats: vi
                .fn()
                .mockReturnValue(of({ totalAssets: 0, totalDurationSeconds: 0, categories: [] })),
        } as unknown as MockedObject<LicensesService>;
        licensesService.getPlaylistScreensByLicenseId.mockReturnValue(reply({ data: SCREEN_INFO }));

        playlistsService = {
            getPlaylistContents: vi.fn().mockName('PlaylistsService.getPlaylistContents'),
        } as unknown as MockedObject<PlaylistsService>;
        playlistsService.getPlaylistContents.mockImplementation(
            (playlistId: string, params?: BaseQueryParams) => {
                const search = (params?.search ?? '').toLowerCase();
                const filters = (params?.filters ?? {}) as Record<string, { _eq?: string }>;
                const contentType = filters['contentType']?._eq;
                const contents = (PLAYLIST_CONTENTS[playlistId] ?? []).filter((raw) => {
                    const item = raw as { contentType: string; contents: { title: string }[] };
                    const matchesSearch =
                        !search ||
                        item.contents.some((media) => media.title.toLowerCase().includes(search));
                    return matchesSearch && (!contentType || item.contentType === contentType);
                });
                return reply({
                    data: { playlistContents: contents },
                    meta: { pagination: { totalCount: contents.length, hasNextPage: false } },
                });
            },
        );

        blocksService = {
            getBlockById: vi.fn().mockName('BlocksService.getBlockById'),
            getBlockContents: vi.fn().mockName('BlocksService.getBlockContents'),
        } as unknown as MockedObject<BlocksService>;
        blocksService.getBlockById.mockReturnValue(
            reply({
                data: {
                    blockId: 'block-1',
                    blockName: 'Morning Block',
                    metadata: null,
                    totalContent: 2,
                    totalDuration: 20,
                },
            }),
        );
        blocksService.getBlockContents.mockReturnValue(reply([]));

        channelService = {
            getChannelContents: vi.fn().mockName('ChannelService.getChannelContents'),
        } as unknown as MockedObject<ChannelService>;
        channelService.getChannelContents.mockReturnValue(reply({ data: { contents: [] } }));

        templatesService = {
            getAll: vi.fn().mockReturnValue(of([{ templateId: 'template-1' }])),
        } as unknown as MockedObject<TemplatesService>;
        templateZonesService = {
            getAll: vi.fn().mockReturnValue(of([])),
        } as unknown as MockedObject<TemplateZonesService>;

        await TestBed.configureTestingModule({
            imports: [LicenseContentComponent],
            providers: [
                provideZonelessChangeDetection(),
                provideHttpClient(),
                provideHttpClientTesting(),
                provideRouter([]),
                { provide: LicensesService, useValue: licensesService },
                { provide: PlaylistsService, useValue: playlistsService },
                { provide: BlocksService, useValue: blocksService },
                { provide: ChannelService, useValue: channelService },
                { provide: TemplatesService, useValue: templatesService },
                { provide: TemplateZonesService, useValue: templateZonesService },
            ],
        }).compileComponents();
    });

    describe('Select Background button', () => {
        /** Gives the template one zone named after each of `names`. */
        const useZones = (names: string[]): void => {
            templateZonesService.getAll.mockReturnValue(
                of(
                    names.map((name, index) => ({
                        templateZoneId: `zone-${index}`,
                        name,
                    })) as unknown as ApiTemplateZone[],
                ),
            );
        };

        const selectButton = (): HTMLButtonElement | null =>
            host().querySelector<HTMLButtonElement>('[data-testid="license-content-select-background"]');

        it('is enabled when the template has a background zone', async () => {
            useZones(['Main', 'Background']);
            await createTab();
            await fixture.whenStable();

            expect(selectButton()?.disabled).toBe(false);
        });

        it('is disabled when the template has no background zone', async () => {
            useZones(['Main', 'Ticker']);
            await createTab();
            await fixture.whenStable();

            expect(selectButton()?.disabled).toBe(true);
        });

        it('selects the background zone, and clears it on a second click', async () => {
            useZones(['Main', 'Background']);
            await createTab();
            await fixture.whenStable();

            component()['onBackgroundSelect']();
            expect(component()['showBackground']()).toBe(true);
            expect(component()['selectedZone']()).toBe('background-1');

            component()['onBackgroundSelect']();
            expect(component()['showBackground']()).toBe(false);
            expect(component()['selectedZone']()).toBeNull();
        });
    });

    describe('playlists', () => {
        beforeEach(async () => {
            await createTab();
        });

        it('loads the license screen playlists on page load', () => {
            expect(licensesService.getPlaylistScreensByLicenseId).toHaveBeenCalledExactlyOnceWith(
                'license-1',
            );
        });

        it('starts with no zone and no playlist selected', () => {
            expect(component()['selectedZone']()).toBeNull();
            expect(selectedPlaylist()).toBeNull();
        });

        it('draws no playlist tabs', () => {
            expect(host().querySelector('[data-testid="license-content-playlists"]')).toBeNull();
        });

        it('loads every playlist of the screen and merges their contents, Blocks included', () => {
            expect(contentPageCalls()).toHaveLength(2);
            expect(playlistsService.getPlaylistContents).toHaveBeenCalledWith('playlist-a', {
                page: 1,
                limit: 20,
            });
            expect(playlistsService.getPlaylistContents).toHaveBeenCalledWith('playlist-b', {
                page: 1,
                limit: 20,
            });
            expect(shownContent()).toEqual([
                'Sunrise.jpg',
                'Block: Morning Block',
                'Evening.mp4',
                'Sunset.jpg',
            ]);
            expect(host().querySelectorAll('[data-testid="playlist-content-card"]').length).toBe(3);
            expect(
                host().querySelectorAll('[data-testid="playlist-content-block"]').length,
            ).toBeGreaterThan(0);
        });

        it('adds up the totals of every playlist', () => {
            expect(component()['playlistContentTotal']()).toBe(4);
            expect(component()['playlistContentShown']()).toBe(4);
        });

        it("narrows to the selected playlist's contents", async () => {
            await selectPlaylist('playlist-b');

            expect(playlistsService.getPlaylistContents).toHaveBeenCalledWith('playlist-b', {
                page: 1,
                limit: 20,
            });
            expect(selectedPlaylist()).toBe('playlist-b');
            expect(shownContent()).toEqual(['Evening.mp4', 'Sunset.jpg']);
            expect(pageText()).not.toContain('Morning Block');
        });

        it('fetches a playlist again when its zone is picked again', async () => {
            await selectPlaylist('playlist-b');
            await selectPlaylist('playlist-a');

            expect(shownContent()).toEqual(['Sunrise.jpg', 'Block: Morning Block']);
            const playlistACalls = contentPageCalls().filter(([id]) => id === 'playlist-a');
            expect(playlistACalls.length).toBe(2);
        });

        describe('Show More', () => {
            const page = (n: number, hasNextPage: boolean, names: string[]): unknown =>
                reply({
                    data: {
                        playlistContents: names.map((name, i) =>
                            single(
                                `pc-p${n}-${i}`,
                                'playlist-a',
                                entry(`c-p${n}-${i}`, name, 'image/jpeg'),
                            ),
                        ),
                    },
                    meta: { pagination: { totalCount: 3, hasNextPage } },
                });

            beforeEach(async () => {
                playlistsService.getPlaylistContents.mockImplementation(((
                    _id: string,
                    params?: BaseQueryParams,
                ) =>
                    params?.page === 2
                        ? page(2, false, ['Three.jpg'])
                        : page(1, true, ['One.jpg', 'Two.jpg'])) as never);
                useSinglePlaylistScreen();
                await createTab();
            });

            it('appends the next page of the same playlist to the grid', async () => {
                expect(shownContent()).toEqual(['One.jpg', 'Two.jpg']);

                component()['loadMorePlaylistContent']();
                await fixture.whenStable();

                expect(lastPageRequest()).toEqual(['playlist-a', { page: 2, limit: 20 }]);
                expect(shownContent()).toEqual(['One.jpg', 'Two.jpg', 'Three.jpg']);
                expect(component()['playlistContentShown']()).toBe(3);
            });

            it('does not ask for more once every page is on screen', async () => {
                component()['loadMorePlaylistContent']();
                await fixture.whenStable();
                playlistsService.getPlaylistContents.mockClear();

                component()['loadMorePlaylistContent']();
                await fixture.whenStable();

                expect(playlistsService.getPlaylistContents).not.toHaveBeenCalled();
            });
        });

        describe('Show More across playlists', () => {
            const pageOf = (
                playlistId: string,
                n: number,
                hasNextPage: boolean,
                name: string,
            ): unknown =>
                reply({
                    data: {
                        playlistContents: [
                            single(
                                `pc-${playlistId}-${n}`,
                                playlistId,
                                entry(`c-${playlistId}-${n}`, name, 'image/jpeg'),
                            ),
                        ],
                    },
                    meta: { pagination: { totalCount: 2, hasNextPage } },
                });

            beforeEach(async () => {
                playlistsService.getPlaylistContents.mockImplementation(((
                    playlistId: string,
                    params?: BaseQueryParams,
                ) => {
                    const n = params?.page ?? 1;
                    const label = playlistId === 'playlist-a' ? 'A' : 'B';
                    return pageOf(playlistId, n, n === 1, `${label}${n}.jpg`);
                }) as never);
                await createTab();
            });

            it('appends the next page of every playlist after the first pages', async () => {
                expect(shownContent()).toEqual(['A1.jpg', 'B1.jpg']);

                component()['loadMorePlaylistContent']();
                await fixture.whenStable();

                expect(shownContent()).toEqual(['A1.jpg', 'B1.jpg', 'A2.jpg', 'B2.jpg']);
            });
        });

        it('does not fetch again when the selected playlist is selected again', async () => {
            await selectPlaylist('playlist-a');
            playlistsService.getPlaylistContents.mockClear();

            await selectPlaylist('playlist-a');

            expect(playlistsService.getPlaylistContents).not.toHaveBeenCalled();
            expect(selectedPlaylist()).toBe('playlist-a');
        });

        it('asks for the stats of the whole license until a playlist is selected', async () => {
            expect(licensesService.getContentStats).toHaveBeenCalledExactlyOnceWith(
                'license-1',
                undefined,
            );

            await selectPlaylist('playlist-b');

            expect(licensesService.getContentStats).toHaveBeenLastCalledWith(
                'license-1',
                'playlist-b',
            );
        });

        it('shows nothing, and asks for no stats, for a zone that has no playlist', async () => {
            licensesService.getContentStats.mockClear();

            component()['onZoneSelect']('zone-without-playlist');
            await fixture.whenStable();

            expect(shownContent()).toEqual([]);
            expect(licensesService.getContentStats).not.toHaveBeenCalled();
        });

        it('goes back to every playlist when the zone is deselected', async () => {
            component()['onZoneSelect']('zone-without-playlist');
            await fixture.whenStable();

            component()['onZoneSelect'](null);
            await fixture.whenStable();

            expect(component()['selectedZone']()).toBeNull();
            expect(shownContent()).toEqual([
                'Sunrise.jpg',
                'Block: Morning Block',
                'Evening.mp4',
                'Sunset.jpg',
            ]);
        });

        it('shows the empty state when the screen has no playlists', async () => {
            licensesService.getPlaylistScreensByLicenseId.mockReturnValue(
                reply({ data: { ...SCREEN_INFO, screenPlaylists: [] } }),
            );
            playlistsService.getPlaylistContents.mockClear();
            await createTab();

            expect(playlistsService.getPlaylistContents).not.toHaveBeenCalled();
            expect(pageText()).toContain('No playlist content yet');
        });
    });

    describe('search and filter', () => {
        /** Searches the Playlist Content card, as the searchbar's debounced output reports it. */
        const search = async (term: string): Promise<void> => {
            fixture.debugElement
                .query(By.directive(SearchbarComponent))
                .componentInstance.searchTriggered.emit(term);
            await fixture.whenStable();
        };

        /** Picks a Content Type radio in the Filter by dropdown. */
        const filterByType = async (value: string): Promise<void> => {
            const checked = [
                {
                    label: 'Content Type',
                    children: [
                        { label: value, value, id: PLAYLIST_CONTENT_TYPE_FILTER_ID, checked: true },
                    ],
                },
            ] as FilterOption[];
            fixture.debugElement
                .query(By.directive(FilterDropdownComponent))
                .componentInstance.groupedOptionsChanged.emit(checked);
            await fixture.whenStable();
        };

        /**
         * The arguments of the most recent contents request. Typed loosely on purpose: matching
         * against `BaseQueryParams` makes Jasmine expand its recursive `filters` type (TS2589).
         */
        const lastRequest = (): unknown[] => playlistsService.getPlaylistContents.mock.lastCall!;

        beforeEach(async () => {
            useSinglePlaylistScreen();
            await createTab();
        });

        it('offers only the Content Type filter, the one the API can apply', () => {
            const groups = component()['contentFiltersGroup'].map((group) => group.label);
            expect(groups).toEqual(['Content Type']);
        });

        it('sends the search for the active playlist and shows only the matches', async () => {
            await search('sun');

            expect(lastRequest()).toEqual(['playlist-a', { page: 1, limit: 20, search: 'sun' }]);
            expect(shownContent()).toEqual(['Sunrise.jpg']);
        });

        it("compares the search to the active zone's playlist only", async () => {
            await search('sun');

            expect(shownContent()).toEqual(['Sunrise.jpg']);
            expect(shownContent()).not.toContain('Sunset.jpg');
        });

        it("never sends the search to another zone's playlist", async () => {
            await search('sun');
            await search('coffee');

            const searched = playlistsService.getPlaylistContents.mock.calls.filter(
                ([, params]) => !!(params as BaseQueryParams)?.search,
            );
            expect(searched.length).toBe(2);
            expect(searched.every(([playlistId]) => playlistId === 'playlist-a')).toBe(true);
            expect(playlistsService.getPlaylistContents).not.toHaveBeenCalledWith(
                'playlist-b',
                expect.anything(),
            );
        });

        it("finds nothing for a term that only matches another zone's contents", async () => {
            await search('evening');

            expect(lastRequest()).toEqual([
                'playlist-a',
                { page: 1, limit: 20, search: 'evening' },
            ]);
            expect(shownContent()).toEqual([]);
            const empty = host().querySelector('[data-testid="playlist-content-empty"]');
            expect(empty?.textContent).toContain('No contents match your search or filter');
        });

        it('finds that term once the other zone is the active one', async () => {
            await search('evening');
            await selectPlaylist('playlist-b');

            expect(lastRequest()).toEqual([
                'playlist-b',
                { page: 1, limit: 20, search: 'evening' },
            ]);
            expect(shownContent()).toEqual(['Evening.mp4']);
        });

        it('keeps the search applied when switching playlists', async () => {
            await search('sun');
            await selectPlaylist('playlist-b');

            expect(lastRequest()).toEqual(['playlist-b', { page: 1, limit: 20, search: 'sun' }]);
            expect(shownContent()).toEqual(['Sunset.jpg']);
            expect(selectedPlaylist()).toBe('playlist-b');
        });

        it('restores the full list once the search is cleared', async () => {
            await search('sun');
            await search('');

            expect(lastRequest()).toEqual(['playlist-a', { page: 1, limit: 20 }]);
            expect(shownContent()).toEqual(['Sunrise.jpg', 'Block: Morning Block']);
        });

        it('refetches a playlist opened before, rather than showing it unsearched', async () => {
            await selectPlaylist('playlist-b');
            await search('sun');
            await selectPlaylist('playlist-a');

            expect(lastRequest()).toEqual(['playlist-a', { page: 1, limit: 20, search: 'sun' }]);
            expect(shownContent()).toEqual(['Sunrise.jpg']);
        });

        it('waits 350ms after the last keystroke before searching', () => {
            const searchbar = fixture.debugElement.query(By.directive(SearchbarComponent));

            expect(searchbar.componentInstance.debounceTime()).toBe(350);
        });

        it('does not search on every keystroke', async () => {
            const callsBefore = playlistsService.getPlaylistContents.mock.calls.length;

            fixture.debugElement
                .query(By.directive(SearchbarComponent))
                .componentInstance.searchValueChange.emit('s');
            await fixture.whenStable();

            expect(playlistsService.getPlaylistContents.mock.calls.length).toBe(callsBefore);
            expect(component()['isLoadingContent']()).toBe(false);
        });

        it('ignores a search that resolves to the one already applied', async () => {
            const callsBefore = playlistsService.getPlaylistContents.mock.calls.length;

            await search('   ');

            expect(playlistsService.getPlaylistContents.mock.calls.length).toBe(callsBefore);
        });

        it('filters to Blocks with a contentType filter', async () => {
            await filterByType('block');

            expect(lastRequest()).toEqual([
                'playlist-a',
                { page: 1, limit: 20, filters: { contentType: { _eq: 'block' } } },
            ]);
            expect(shownContent()).toEqual(['Block: Morning Block']);
        });

        it('filters to Images by media file type, the way the single playlist page does', async () => {
            await filterByType('image');

            expect(lastRequest()).toEqual([
                'playlist-a',
                {
                    page: 1,
                    limit: 20,
                    filters: {
                        contentType: { _eq: 'media' },
                        'playlistContents.contents.fileType': { _in: getFileTypes('images') },
                    },
                },
            ]);
        });

        it('sends the search and the filter together', async () => {
            await filterByType('block');
            await search('coffee');

            expect(lastRequest()).toEqual([
                'playlist-a',
                {
                    page: 1,
                    limit: 20,
                    search: 'coffee',
                    filters: { contentType: { _eq: 'block' } },
                },
            ]);
            expect(shownContent()).toEqual(['Block: Morning Block']);
        });

        it('says nothing matches when the search or filter leaves the playlist empty', async () => {
            await search('zzz');

            const empty = host().querySelector('[data-testid="playlist-content-empty"]');
            expect(empty?.textContent).toContain('No contents match your search or filter');
        });
    });
    describe('media details from the eye icon', () => {
        const cards = (): HTMLElement[] =>
            Array.from(
                host().querySelectorAll<HTMLElement>('[data-testid="playlist-content-card"]'),
            );
        const modal = (): HTMLElement | null => host().querySelector('app-media-details-modal');

        beforeEach(async () => {
            useSinglePlaylistScreen();
            await createTab();
        });

        it('opens the media details modal on the clicked content', async () => {
            const eye = cards()[0].querySelector<HTMLElement>('.thumbnail-item__name-icon');
            expect(eye).not.toBeNull();

            await click(eye!);

            expect(modal()).not.toBeNull();
            expect((component() as any).selectedItem()?.name).toBe('Sunrise.jpg');
        });

        it('steps through the single contents on screen, not the Blocks', async () => {
            await click(cards()[0].querySelector<HTMLElement>('.thumbnail-item__name-icon')!);

            const names = (component() as any)
                .playlistContent()
                .map((item: { name: string }) => item.name);
            expect(names).toEqual(['Sunrise.jpg']);
        });

        it('does not open on a click on the tile itself', async () => {
            await click(cards()[0].querySelector<HTMLElement>('.thumbnail-item')!);

            expect(modal()).toBeNull();
        });

        describe('previewing a Block', () => {
            const blockView = (): HTMLElement | null =>
                host().querySelector(
                    '[data-testid="playlist-content-block"] [data-testid="block-card-view"]',
                );
            const contentNames = (): string[] =>
                (component() as any)
                    .mediaDetailsContents()
                    .map((item: { name: string }) => item.name);

            it('offers the eye on a Block of images and videos', () => {
                expect(blockView()).not.toBeNull();
            });

            it('opens the modal on the Block’s first item, stepping through only its items', async () => {
                await click(blockView()!);

                expect(modal()).not.toBeNull();
                expect((component() as any).selectedItem()?.name).toBe('Coffee.jpg');
                expect(contentNames()).toEqual(['Coffee.jpg', 'Bagel.jpg']);
            });

            it('goes back to the single contents once closed and a tile’s eye is clicked', async () => {
                await click(blockView()!);
                (component() as any).onMediaDetailsClose();
                await fixture.whenStable();

                expect(modal()).toBeNull();
                expect((component() as any).previewItems()).toBeNull();

                await click(cards()[0].querySelector<HTMLElement>('.thumbnail-item__name-icon')!);

                expect(contentNames()).toEqual(['Sunrise.jpg']);
            });

            it('offers no preview for an empty Block', () => {
                expect((component() as any).canPreviewBlock({ id: 'pc-empty', items: [] })).toBe(
                    false,
                );
            });
        });

        describe('playing Channels', () => {
            /** A Channel entry inside a playlist content. */
            const channelEntry = (
                channelId: string,
                channelName: string,
            ): Record<string, unknown> => ({
                channelId,
                channelName,
                thumbnail: `https://cdn.test/${channelName}.jpg`,
            });

            /** One row of `GET /api/channels/:id/contents`. */
            const channelRow = (contentId: string, title: string, fileType: string): unknown => ({
                contentId,
                content: {
                    contentId,
                    title,
                    fileType,
                    url: `https://cdn.test/${title}`,
                    thumbnail: `https://cdn.test/thumb-${title}`,
                    duration: 15,
                },
            });

            /** What `GET /api/channels/:id/contents` returns for each Channel. */
            const CHANNEL_ROWS: Record<string, unknown[]> = {
                'channel-news': [
                    channelRow('n-1', 'Headlines.mp4', 'video/mp4'),
                    channelRow('n-2', 'Weather.jpg', 'image/jpeg'),
                ],
                'channel-sports': [channelRow('s-1', 'Scores.jpg', 'image/jpeg')],
            };

            const contentNames = (): string[] =>
                (component() as any)
                    .mediaDetailsContents()
                    .map((item: { name: string }) => item.name);
            /**
             * The Block's eye. The Block wraps onto a second row here, so its details — the eye
             * included — show on the piece being hovered; hover the first piece to reach it.
             */
            const blockView = async (): Promise<HTMLElement> => {
                host()
                    .querySelector('[data-testid="playlist-content-block"] .block-card')!
                    .dispatchEvent(new MouseEvent('mouseenter'));
                await fixture.whenStable();
                return host().querySelector<HTMLElement>(
                    '[data-testid="playlist-content-block"] [data-testid="block-card-view"]',
                )!;
            };
            const channelTileEye = (): HTMLElement =>
                cards()[1].querySelector<HTMLElement>('.thumbnail-item__name-icon')!;

            beforeEach(async () => {
                const channelTile = {
                    ...(single(
                        'pc-c1',
                        'playlist-a',
                        channelEntry('channel-sports', 'Sports'),
                    ) as object),
                    contentType: 'channel',
                    channelId: 'channel-sports',
                };
                const contents = [
                    single('pc-a1', 'playlist-a', entry('c-1', 'Sunrise.jpg', 'image/jpeg')),
                    channelTile,
                    block('pc-a2', 'playlist-a', 'block-1', [
                        entry('c-2', 'Coffee.jpg', 'image/jpeg'),
                        channelEntry('channel-news', 'News'),
                        entry('c-3', 'Bagel.jpg', 'image/jpeg'),
                    ]),
                ];
                playlistsService.getPlaylistContents.mockReturnValue(
                    reply({
                        data: { playlistContents: contents },
                        meta: { pagination: { totalCount: contents.length, hasNextPage: false } },
                    }),
                );
                channelService.getChannelContents.mockImplementation((channelId: string) =>
                    reply({ data: { contents: CHANNEL_ROWS[channelId] ?? [] } }),
                );
                fixture.destroy();
                await createTab();
            });

            it('plays a Block’s Channel as its contents, in the Block’s order', async () => {
                await click(await blockView());

                expect(channelService.getChannelContents).toHaveBeenCalledExactlyOnceWith(
                    'channel-news',
                    expect.objectContaining({ sortBy: 'sequenceOrder', sortOrder: 'ASC' }),
                );
                expect(modal()).not.toBeNull();
                expect(contentNames()).toEqual([
                    'Coffee.jpg',
                    'Headlines.mp4',
                    'Weather.jpg',
                    'Bagel.jpg',
                ]);
                expect((component() as any).selectedItem()?.name).toBe('Coffee.jpg');
            });

            it('plays a Channel’s video as a video', async () => {
                await click(await blockView());

                const headline = (component() as any)
                    .mediaDetailsContents()
                    .find((item: { name: string }) => item.name === 'Headlines.mp4');
                expect(headline.type).toBe('video');
                expect(headline.src).toBe('https://cdn.test/Headlines.mp4');
            });

            it('gives every tile its own id, so prev/next can find each one', async () => {
                await click(await blockView());

                const ids = (component() as any)
                    .mediaDetailsContents()
                    .map((item: { id: string }) => item.id);
                expect(new Set(ids).size).toBe(ids.length);
            });

            it('shows the eye on a Channel tile and plays its contents', async () => {
                expect(channelTileEye()).not.toBeNull();

                await click(channelTileEye());

                expect(channelService.getChannelContents).toHaveBeenCalledExactlyOnceWith(
                    'channel-sports',
                    expect.anything(),
                );
                expect(contentNames()).toEqual(['Scores.jpg']);
                expect((component() as any).selectedItem()?.name).toBe('Scores.jpg');
            });

            it('leaves a Channel tile out of the single contents an image steps through', async () => {
                await click(cards()[0].querySelector<HTMLElement>('.thumbnail-item__name-icon')!);

                expect(contentNames()).toEqual(['Sunrise.jpg']);
            });

            it('leaves out a Channel that fails to load, and plays the rest', async () => {
                channelService.getChannelContents.mockReturnValue(
                    throwError(() => new Error('down')),
                );

                await click(await blockView());

                expect(contentNames()).toEqual(['Coffee.jpg', 'Bagel.jpg']);
            });

            it('opens nothing when a Channel tile has nothing to play', async () => {
                channelService.getChannelContents.mockReturnValue(
                    reply({ data: { contents: [] } }),
                );

                await click(channelTileEye());

                expect(modal()).toBeNull();
            });

            it('ignores another click while a Channel is still loading', async () => {
                const response = new Subject<unknown>();
                channelService.getChannelContents.mockReturnValue(response as any);

                (await blockView()).click();
                fixture.detectChanges();
                channelTileEye().click();
                fixture.detectChanges();

                expect(channelService.getChannelContents).toHaveBeenCalledTimes(1);
                expect(modal()).toBeNull();

                response.next({ data: { contents: CHANNEL_ROWS['channel-news'] } });
                response.complete();
                await fixture.whenStable();

                expect(contentNames()).toEqual([
                    'Coffee.jpg',
                    'Headlines.mp4',
                    'Weather.jpg',
                    'Bagel.jpg',
                ]);
            });
        });

        it('closes again', async () => {
            await click(cards()[0].querySelector<HTMLElement>('.thumbnail-item__name-icon')!);

            (component() as any).showMediaDetailsModal.set(false);
            await fixture.whenStable();

            expect(modal()).toBeNull();
        });
    });
    describe('schedule colours', () => {
        /** A playlist content's schedule, as the API sends it. */
        const schedule = (fields: Record<string, unknown>): unknown => ({
            playlistContentScheduleId: 'sched',
            daysOfWeek: [],
            ...fields,
        });
        const ACTIVE = schedule({ isCustomSchedule: true });
        const IN_QUEUE = schedule({ isCustomSchedule: true, startDatetime: '2999-01-01T00:00:00' });
        const DO_NOT_PLAY = schedule({ doNotPlay: true });

        /** A playlist content carrying the given schedule, or none. */
        const scheduled = (raw: unknown, sched?: unknown): unknown => ({
            ...(raw as object),
            schedules: sched ? [sched] : [],
        });

        /** Colour of each single content card, in grid order. */
        const cardColors = (): (string | null)[] =>
            Array.from(
                host().querySelectorAll<HTMLElement>('[data-testid="playlist-content-card"]'),
            ).map((card) => card.getAttribute('data-schedule'));

        /** Colour each Block card is drawn in, in grid order. */
        const blockColors = (): string[] =>
            fixture.debugElement
                .queryAll(By.directive(BlockCardComponent))
                .map((el) => (el.componentInstance as BlockCardComponent).color());

        /** Footer background of the single content card at `index`. */
        const footerBackground = (index: number): string => {
            const card = host().querySelectorAll<HTMLElement>(
                '[data-testid="playlist-content-card"]',
            )[index];
            const info = card.querySelector<HTMLElement>('.thumbnail-item__info');
            return info ? getComputedStyle(info).backgroundColor : '';
        };

        beforeEach(async () => {
            const contents = [
                scheduled(single('pc-1', 'playlist-a', entry('c-1', 'Default.jpg', 'image/jpeg'))),
                scheduled(
                    single('pc-2', 'playlist-a', entry('c-2', 'Active.jpg', 'image/jpeg')),
                    ACTIVE,
                ),
                scheduled(
                    single('pc-3', 'playlist-a', entry('c-3', 'Queued.jpg', 'image/jpeg')),
                    IN_QUEUE,
                ),
                scheduled(
                    single('pc-4', 'playlist-a', entry('c-4', 'Held.jpg', 'image/jpeg')),
                    DO_NOT_PLAY,
                ),
                scheduled(block('pc-5', 'playlist-a', 'block-1', [])),
                scheduled(block('pc-6', 'playlist-a', 'block-2', []), DO_NOT_PLAY),
                scheduled(block('pc-7', 'playlist-a', 'block-3', []), ACTIVE),
            ];
            playlistsService.getPlaylistContents.mockReturnValue(
                reply({
                    data: { playlistContents: contents },
                    meta: { pagination: { totalCount: contents.length, hasNextPage: false } },
                }),
            );
            useSinglePlaylistScreen();
            await createTab();
        });

        it('colours single contents by their schedule, as the Single Playlist page does', () => {
            expect(cardColors()).toEqual(['gray', 'green', 'orange', 'red']);
        });

        it('colours Blocks by their schedule too, gray by default instead of orange', () => {
            expect(blockColors()).toEqual(['gray', 'red', 'green']);
        });

        it('paints a scheduled single content’s footer, and keeps a default one white', () => {
            expect(footerBackground(0)).toBe('rgb(255, 255, 255)');
            [1, 2, 3].forEach((index) => {
                expect(footerBackground(index)).not.toBe('rgb(255, 255, 255)');
            });
            expect(new Set([1, 2, 3].map(footerBackground)).size).toBe(3);
        });
    });

    describe('NTV-562 screen layout and analytics', () => {
        /** A template zone at the given canvas position. */
        const zone = (
            name: string,
            xPos: number,
            width: number,
            extra: Record<string, unknown> = {},
        ): ApiTemplateZone =>
            ({
                templateZoneId: `tz-${name}-${xPos}`,
                name,
                xPos,
                yPos: 0,
                width,
                height: 1080,
                order: 1,
                background: '',
                ...extra,
            }) as unknown as ApiTemplateZone;

        const MAIN = zone('Main', 0, 1440);
        const TICKER = zone('Ticker', 1440, 480);
        const BACKGROUND = zone('Background', 0, 1920);

        /** Stats of the whole license, and of playlist-b alone. */
        const ALL_STATS = {
            totalAssets: 10,
            totalDurationSeconds: 600,
            categories: [
                { key: 'hosts', label: 'Hosts', assetCount: 6, durationSeconds: 300 },
                { key: 'advertisers', label: 'Advertisers', assetCount: 2, durationSeconds: 100 },
                { key: 'widgets', label: 'Widgets', assetCount: 1, durationSeconds: 60 },
                { key: 'others', label: 'Others', assetCount: 1, durationSeconds: 140 },
            ],
        };
        const TICKER_STATS = {
            totalAssets: 4,
            totalDurationSeconds: 80,
            categories: [
                { key: 'hosts', label: 'Hosts', assetCount: 1, durationSeconds: 20 },
                { key: 'advertisers', label: 'Advertisers', assetCount: 1, durationSeconds: 20 },
                { key: 'widgets', label: 'Widgets', assetCount: 0, durationSeconds: 0 },
                { key: 'others', label: 'Others', assetCount: 2, durationSeconds: 40 },
            ],
        };

        const useZones = (zones: ApiTemplateZone[]): void => {
            templateZonesService.getAll.mockReturnValue(of(zones));
        };

        const settle = async (): Promise<void> => {
            await fixture.whenStable();
            fixture.detectChanges();
            await fixture.whenStable();
        };

        const card = (testId: string): HTMLElement =>
            host().querySelector<HTMLElement>(`[data-testid="${testId}"]`)!;

        const textsIn = (root: HTMLElement, testId: string): string[] =>
            Array.from(root.querySelectorAll(`[data-testid="${testId}"]`)).map((el) =>
                (el.textContent ?? '').trim(),
            );

        const assets = (): HTMLElement => card('license-content-assets');
        const duration = (): HTMLElement => card('license-content-play-time');

        const labels = (): { title: string; subtitle: string }[] =>
            component()
                ['zoneLabels']()
                .map(({ title, subtitle }) => ({ title, subtitle }));

        const selectZone = async (id: string | null): Promise<void> => {
            component()['onZoneSelect'](id);
            await settle();
        };

        beforeEach(() => {
            useZones([MAIN, TICKER, BACKGROUND]);
            licensesService.getContentStats.mockImplementation(((
                _id: string,
                playlistId?: string,
            ) => of(playlistId === 'playlist-b' ? TICKER_STATS : ALL_STATS)) as never);
        });

        describe('rendered tab', () => {
            beforeEach(async () => {
                await createTab();
                await settle();
            });

            it('[NTV-562 AC1] shows the Screen Layout, both donut cards and the Background toggle', () => {
                expect(card('license-content-zones')).not.toBeNull();
                expect(card('license-content-zone-map')).not.toBeNull();
                expect(card('license-content-assets')).not.toBeNull();
                expect(card('license-content-play-time')).not.toBeNull();
                expect(card('license-content-select-background')).not.toBeNull();
            });

            it('[NTV-562 AC1] titles the donuts Assets Breakdown and Duration Breakdown', () => {
                expect(textsIn(assets(), 'donut-breakdown-title')).toEqual(['Assets Breakdown']);
                expect(textsIn(duration(), 'donut-breakdown-title')).toEqual([
                    'Duration Breakdown',
                ]);
            });

            it('[NTV-562 AC2a] draws each zone with its playlist name and item count', () => {
                expect(labels()).toEqual([
                    { title: 'Morning Loop', subtitle: '2 items' },
                    { title: 'Evening Loop', subtitle: '2 items' },
                ]);
                const drawn = Array.from(
                    card('license-content-zones').querySelectorAll(
                        '[data-testid="license-content-zone-label"]',
                    ),
                ).map((label) =>
                    Array.from(label.querySelectorAll('span')).map((s) => s.textContent?.trim()),
                );
                expect(drawn).toEqual([
                    ['Morning Loop', '2 items'],
                    ['Evening Loop', '2 items'],
                ]);
            });

            it('[NTV-562 AC2b] selects no zone and shows every zone by default', () => {
                expect(component()['selectedZone']()).toBeNull();
                expect(licensesService.getContentStats).toHaveBeenLastCalledWith(
                    'license-1',
                    undefined,
                );
                expect(textsIn(assets(), 'donut-breakdown-note')).toEqual(['All Zones']);
                expect(textsIn(duration(), 'donut-breakdown-note')).toEqual(['All Zones']);
                expect(shownContent()).toEqual([
                    'Sunrise.jpg',
                    'Block: Morning Block',
                    'Evening.mp4',
                    'Sunset.jpg',
                ]);
            });

            it('[NTV-562 AC2c] picking a zone narrows both charts and the grid to it', async () => {
                playlistsService.getPlaylistContents.mockClear();

                await selectZone('ticker-1');

                expect(licensesService.getContentStats).toHaveBeenLastCalledWith(
                    'license-1',
                    'playlist-b',
                );
                expect(textsIn(assets(), 'donut-breakdown-note')).toEqual(['Ticker']);
                expect(textsIn(duration(), 'donut-breakdown-note')).toEqual(['Ticker']);
                const ids = playlistsService.getPlaylistContents.mock.calls.map(([id]) => id);
                expect(new Set(ids)).toEqual(new Set(['playlist-b']));
                expect(shownContent()).toEqual(['Evening.mp4', 'Sunset.jpg']);
            });

            it('[NTV-562 AC3a] lists Hosts, Advertisers, Widgets and Others with count and percent', () => {
                expect(textsIn(assets(), 'donut-breakdown-label')).toEqual([
                    'Hosts',
                    'Advertisers',
                    'Widgets',
                    'Others',
                ]);
                expect(textsIn(assets(), 'donut-breakdown-value')).toEqual(['6', '2', '1', '1']);
                expect(textsIn(assets(), 'donut-breakdown-percent')).toEqual([
                    '60%',
                    '20%',
                    '10%',
                    '10%',
                ]);
            });

            it('[NTV-562 AC3b] shows the total item count in the centre', () => {
                expect(textsIn(assets(), 'donut-breakdown-center-value')).toEqual(['10']);
            });

            it('[NTV-562 AC3c] works the count and percent out from the selected zone only', async () => {
                await selectZone('ticker-1');

                expect(textsIn(assets(), 'donut-breakdown-center-value')).toEqual(['4']);
                expect(textsIn(assets(), 'donut-breakdown-percent')).toEqual([
                    '25%',
                    '25%',
                    '0%',
                    '50%',
                ]);
            });

            it('[NTV-562 AC4a] lists each category with its play time and percent', () => {
                expect(textsIn(duration(), 'donut-breakdown-label')).toEqual([
                    'Hosts',
                    'Advertisers',
                    'Widgets',
                    'Others',
                ]);
                expect(textsIn(duration(), 'donut-breakdown-value')).toEqual([
                    '5m 0s',
                    '1m 40s',
                    '1m 0s',
                    '2m 20s',
                ]);
                expect(textsIn(duration(), 'donut-breakdown-percent')).toEqual([
                    '50%',
                    '17%',
                    '10%',
                    '23%',
                ]);
            });

            it('[NTV-562 AC4b] shows the total play time in the centre', () => {
                expect(textsIn(duration(), 'donut-breakdown-center-value')).toEqual(['10m 0s']);
            });

            it('[NTV-562 AC4c] works the play time and percent out from the selected zone only', async () => {
                await selectZone('ticker-1');

                expect(textsIn(duration(), 'donut-breakdown-center-value')).toEqual(['1m 20s']);
                expect(textsIn(duration(), 'donut-breakdown-percent')).toEqual([
                    '25%',
                    '25%',
                    '0%',
                    '50%',
                ]);
            });

            it('[NTV-562 AC6] shows the background zone on the layout when the toggle is on', async () => {
                component()['onBackgroundToggle'](true);
                await settle();

                expect(
                    component()
                        ['zoneData']()
                        .map((z) => z.name),
                ).toContain('Background');
            });

            it('[NTV-562 AC6] hides the background zone again when the toggle is off', async () => {
                component()['onBackgroundToggle'](true);
                await settle();
                component()['onBackgroundToggle'](false);
                await settle();

                expect(
                    component()
                        ['zoneData']()
                        .map((z) => z.name),
                ).not.toContain('Background');
            });

            it('[NTV-562 AC7] shows a Preview button', () => {
                const preview = Array.from(host().querySelectorAll('button, ntv-button')).find(
                    (el) => (el.textContent ?? '').trim() === 'Preview',
                );

                expect(preview).toBeDefined();
            });

            it('[NTV-562 AC7] opens the screen preview when Preview is clicked', async () => {
                const preview = host().querySelector(
                    '[data-testid="license-content-preview"]',
                ) as HTMLElement;

                preview.click();
                await settle();

                expect(host().querySelector('app-content-preview-modal')).not.toBeNull();
            });

            it('[NTV-562 AC7] closes the screen preview again', async () => {
                component()['onPreviewOpen']();
                await settle();
                component()['onPreviewClose']();
                await settle();

                expect(host().querySelector('app-content-preview-modal')).toBeNull();
            });

            it('[NTV-562 E6] picking a zone turns the Background toggle off', async () => {
                component()['onBackgroundToggle'](true);
                await settle();
                expect(component()['selectedZone']()).toBe('background-1');

                await selectZone('main-1');

                expect(component()['showBackground']()).toBe(false);
                expect(component()['selectedZone']()).toBe('main-1');
            });

            it('[NTV-562 E6] turning the Background toggle off goes back to every zone', async () => {
                component()['onBackgroundToggle'](true);
                await settle();

                component()['onBackgroundToggle'](false);
                await settle();

                expect(component()['selectedZone']()).toBeNull();
                expect(licensesService.getContentStats).toHaveBeenLastCalledWith(
                    'license-1',
                    undefined,
                );
            });
        });

        it('[NTV-562 E2] zones sharing a name take the playlists in order', async () => {
            licensesService.getPlaylistScreensByLicenseId.mockReturnValue(
                reply({
                    data: {
                        ...SCREEN_INFO,
                        screenPlaylists: [
                            {
                                zone: 'Main',
                                playlistId: 'playlist-a',
                                playlistName: 'Morning Loop',
                            },
                            {
                                zone: 'Main',
                                playlistId: 'playlist-b',
                                playlistName: 'Evening Loop',
                            },
                        ],
                    },
                }),
            );
            useZones([zone('Main', 0, 960), zone('Main', 960, 960)]);
            await createTab();
            await settle();

            expect(component()['playlistIdOfZone']('main-1')).toBe('playlist-a');
            expect(component()['playlistIdOfZone']('main-2')).toBe('playlist-b');
            expect(labels().map((label) => label.title)).toEqual(['Morning Loop', 'Evening Loop']);
        });

        it('[NTV-562 E3] a zone with no playlist is labelled with its own name and no count', async () => {
            useZones([MAIN, zone('Sidebar', 1440, 480)]);
            await createTab();
            await settle();

            expect(labels()[1]).toEqual({ title: 'Sidebar', subtitle: '' });
        });

        it('[NTV-562 E4] a playlist whose count fails to load reads 0 items', async () => {
            const contents = playlistsService.getPlaylistContents.getMockImplementation()!;
            playlistsService.getPlaylistContents.mockImplementation(((
                id: string,
                params?: BaseQueryParams,
            ) =>
                id === 'playlist-b' && params?.limit === 1
                    ? throwError(() => new Error('count failed'))
                    : contents(id, params)) as never);
            await createTab();
            await settle();

            expect(labels()).toEqual([
                { title: 'Morning Loop', subtitle: '2 items' },
                { title: 'Evening Loop', subtitle: '0 items' },
            ]);
        });

        it('[NTV-562 E5] leaves deleted zones off the layout', async () => {
            useZones([MAIN, zone('Ticker', 1440, 480, { deletedAt: '2026-11-01T00:00:00Z' })]);
            await createTab();
            await settle();

            expect(
                component()
                    ['templateZones']()
                    .map((z) => z.name),
            ).toEqual(['Main']);
        });

        it('[NTV-562 E5] draws no zones when no template matches the screen', async () => {
            templatesService.getAll.mockReturnValue(of([]));
            await createTab();
            await settle();

            expect(templateZonesService.getAll).not.toHaveBeenCalled();
            expect(component()['zoneLabels']()).toEqual([]);
        });

        it('[NTV-562 E5] draws no zones when the zones fail to load', async () => {
            templateZonesService.getAll.mockReturnValue(throwError(() => new Error('down')));
            await createTab();
            await settle();

            expect(component()['templateZones']()).toEqual([]);
        });

        it('[NTV-562 E7] still shows the other playlists when one fails to load', async () => {
            const contents = playlistsService.getPlaylistContents.getMockImplementation()!;
            playlistsService.getPlaylistContents.mockImplementation(((
                id: string,
                params?: BaseQueryParams,
            ) =>
                id === 'playlist-b' && params?.limit !== 1
                    ? throwError(() => new Error('page failed'))
                    : contents(id, params)) as never);
            await createTab();
            await settle();

            expect(shownContent()).toEqual(['Sunrise.jpg', 'Block: Morning Block']);
        });

        it('[NTV-562 E12] gives an image tile a resized thumbnail and leaves a video as it is', async () => {
            await createTab();
            const handleUrl = 'https://cdn.filestackcontent.com/AbCdEfGhIjKlMnOpQrSt';

            const image = component()['thumbnailOf'](
                { type: 'image', name: 'a', thumbnail: handleUrl, mediaUrl: '' } as never,
                'k-1',
            );
            const video = component()['thumbnailOf'](
                { type: 'video', name: 'b', thumbnail: handleUrl, mediaUrl: '' } as never,
                'k-2',
            );

            expect(image.thumbnail).toBe(
                'https://cdn.filestackcontent.com/resize=width:400,fit:max/AbCdEfGhIjKlMnOpQrSt',
            );
            expect(video.thumbnail).toBe(handleUrl);
        });
    });
});
