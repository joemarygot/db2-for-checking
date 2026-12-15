import type { MockedObject } from 'vitest';
/** Angular Imports */
import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';

/** Third Party Imports */
import { Observable, of, throwError } from 'rxjs';

/** Core Imports */
import {
    ApiBlock,
    ApiBlockContent,
    ApiPlaylistContent,
    ApiPlaylistContentSchedule,
    BlocksService,
    CreateHostStateService,
    CreateHostStepsService,
    DealerService,
    PlaylistsService,
} from '@core';

/** Shared Imports */
import { BlockCardColor, BlockCardItem } from '@shared/components';

/** Local Imports */
import { BlockGridEntry, GridEntry, ScreenContent } from '@features/hosts/interface';
import { AssignPlaylistComponent } from './assign-playlist.component';

/** Playlist assigned to the zone in every test. */
const PLAYLIST_ID = 'pl-qa';

/** One day in milliseconds, for schedules relative to now. */
const DAY = 24 * 60 * 60 * 1000;

/**
 * Builds a schedule with only the fields the schedule tone reads.
 *
 * @param patch - The fields that decide the tone.
 */
function schedule(patch: Partial<ApiPlaylistContentSchedule>): ApiPlaylistContentSchedule {
    return { daysOfWeek: [], ...patch } as ApiPlaylistContentSchedule;
}

/** A date `days` from now, as the API sends it. */
function daysFromNow(days: number): string {
    return new Date(Date.now() + days * DAY).toISOString();
}

/** Schedules for each status the Single Playlist Page colours. */
const SCHEDULES = {
    defaultPlay: [] as ApiPlaylistContentSchedule[],
    defaultPlayFlagged: [schedule({ isCustomSchedule: false })],
    doNotPlay: [schedule({ doNotPlay: true })],
    active: [
        schedule({
            isCustomSchedule: true,
            startDatetime: daysFromNow(-2),
            endDatetime: daysFromNow(10),
        }),
    ],
    future: [
        schedule({
            isCustomSchedule: true,
            startDatetime: daysFromNow(5),
            endDatetime: daysFromNow(10),
        }),
    ],
    ended: [
        schedule({
            isCustomSchedule: true,
            startDatetime: daysFromNow(-10),
            endDatetime: daysFromNow(-5),
        }),
    ],
};

/**
 * A single image playlist row.
 *
 * @param id - Its playlist-content id.
 * @param schedules - Its schedules.
 */
function imageRow(id: string, schedules: ApiPlaylistContentSchedule[]): ApiPlaylistContent {
    return {
        playlistContentId: id,
        playlistId: PLAYLIST_ID,
        contentType: 'media',
        contentId: `media-${id}`,
        channelId: '',
        duration: 20,
        metadata: null,
        contents: [
            {
                contentId: `media-${id}`,
                title: `${id}.jpg`,
                fileName: `${id}.jpg`,
                fileType: 'jpg',
                url: `https://cdn.test/${id}.jpg`,
                thumbnail: `https://cdn.test/${id}.jpg`,
            },
        ],
        schedules,
    } as unknown as ApiPlaylistContent;
}

/**
 * Block "TEST" as the playlist contents endpoint sends it: its inline entries are the channel and
 * media records themselves, so the channel reports its FULL length (3600s), not its set Duration.
 *
 * @param schedules - The Block row's schedules.
 */
function blockRow(schedules: ApiPlaylistContentSchedule[], id = 'row-block'): ApiPlaylistContent {
    return {
        playlistContentId: id,
        playlistId: PLAYLIST_ID,
        contentType: 'block',
        contentId: '',
        channelId: '',
        blockId: 'blk-test',
        duration: 0,
        metadata: { name: 'TEST' },
        contents: [
            { channelId: 'ch-hero', name: 'Hero Picks', thumbnailUrl: 'hero.png', duration: 3600 },
            {
                contentId: 'img-chicken',
                title: 'chicken.jpg',
                fileName: 'chicken.jpg',
                fileType: 'jpg',
                url: 'chicken.jpg',
                duration: 0,
            },
        ],
        schedules,
    } as unknown as ApiPlaylistContent;
}

/** Block "TEST" itself (`GET /api/blocks/{id}`). */
const BLOCK: ApiBlock = {
    blockId: 'blk-test',
    blockName: 'TEST',
    totalContent: 2,
    totalDuration: 259,
} as ApiBlock;

/** Block "TEST"'s saved entries (`GET /api/blocks/{id}/contents`): the channel is set to 239s. */
const BLOCK_ENTRIES: ApiBlockContent[] = [
    {
        blockContentId: 'bc-2',
        blockId: 'blk-test',
        contentType: 'media',
        contentId: 'img-chicken',
        channelId: null,
        sequence: 2,
        duration: 20,
    },
    {
        blockContentId: 'bc-1',
        blockId: 'blk-test',
        contentType: 'channel',
        contentId: null,
        channelId: 'ch-hero',
        sequence: 1,
        duration: 239,
    },
];

describe('AssignPlaylistComponent', () => {
    let fixture: ComponentFixture<AssignPlaylistComponent>;
    let component: AssignPlaylistComponent;
    let state: CreateHostStateService;
    let playlistsService: MockedObject<PlaylistsService>;
    let blocksService: MockedObject<BlocksService>;

    /**
     * Renders the step with the zone pointed at a playlist holding `rows`.
     *
     * @param rows - The playlist's contents.
     * @param entries - What the Block's saved-entries endpoint answers.
     */
    async function render(
        rows: ApiPlaylistContent[],
        entries: Observable<ApiBlockContent[]> = of(BLOCK_ENTRIES),
    ): Promise<void> {
        playlistsService.getPlaylistContents.mockReturnValue(
            of({ data: { playlistContents: rows }, meta: { pagination: null } }) as never,
        );
        blocksService.getBlockContents.mockReturnValue(entries);

        fixture = TestBed.createComponent(AssignPlaylistComponent);
        component = fixture.componentInstance;
        fixture.detectChanges();
        await fixture.whenStable();
        fixture.detectChanges();
    }

    /** The grid's render list. */
    function gridEntries(): GridEntry[] {
        return component['gridEntries']();
    }

    /** Every item of Block "TEST", across all the row-pieces it was cut into. */
    function blockItems(): BlockCardItem[] {
        return gridEntries()
            .filter((entry): entry is BlockGridEntry => entry.kind === 'block')
            .flatMap((entry) => entry.items);
    }

    /** The mapped content with the given playlist-content id. */
    function contentById(id: string): ScreenContent | undefined {
        return component['displayPlaylist']()?.contents.find((content) => content.id === id);
    }

    /** The DOM host. */
    function el(): HTMLElement {
        return fixture.nativeElement as HTMLElement;
    }

    beforeEach(async () => {
        playlistsService = {
            getPlaylistContents: vi.fn().mockName('PlaylistsService.getPlaylistContents'),
        } as unknown as MockedObject<PlaylistsService>;
        blocksService = {
            getBlockById: vi.fn().mockName('BlocksService.getBlockById'),
            getBlockContents: vi.fn().mockName('BlocksService.getBlockContents'),
        } as unknown as MockedObject<BlocksService>;
        blocksService.getBlockById.mockReturnValue(of({ data: BLOCK }) as never);
        const dealerService = {
            getDealerPlaylists: vi.fn().mockName('DealerService.getDealerPlaylists'),
        };
        dealerService.getDealerPlaylists.mockReturnValue(of({ data: [] }) as never);

        await TestBed.configureTestingModule({
            imports: [AssignPlaylistComponent],
            providers: [
                CreateHostStateService,
                CreateHostStepsService,
                provideHttpClient(),
                provideHttpClientTesting(),
                { provide: PlaylistsService, useValue: playlistsService },
                { provide: BlocksService, useValue: blocksService },
                { provide: DealerService, useValue: dealerService },
            ],
        }).compileComponents();

        state = TestBed.inject(CreateHostStateService);
        state.screenDetails.update((details) => ({
            ...details,
            templateName: 'Fullscreen',
            zonePlaylists: [
                { zoneName: 'Main', playlistId: PLAYLIST_ID, playlistName: 'QA Playlist' },
            ],
        }));
    });

    describe('Blocks and contents show their schedule status colours', () => {
        const cases: [string, keyof typeof SCHEDULES, BlockCardColor][] = [
            ['Default Play (no schedule)', 'defaultPlay', 'gray'],
            ['Default Play (custom schedule off)', 'defaultPlayFlagged', 'gray'],
            ['Do Not Play', 'doNotPlay', 'red'],
            ['Active (custom schedule playing today)', 'active', 'green'],
            ['Future schedule', 'future', 'orange'],
            ['Ended schedule', 'ended', 'red'],
        ];

        cases.forEach(([label, key, color]) => {
            it(`paints a Block ${color} for ${label}, not always orange`, async () => {
                await render([blockRow(SCHEDULES[key])]);

                expect(contentById('row-block')?.scheduleColor).toBe(color);
                const pieces = el().querySelectorAll('app-block-card .block-card');
                expect(pieces.length).toBeGreaterThan(0);
                pieces.forEach((piece) => expect(piece.getAttribute('data-color')).toBe(color));
            });

            it(`paints a single content ${color} for ${label}`, async () => {
                await render([imageRow('row-image', SCHEDULES[key])]);

                expect(contentById('row-image')?.scheduleColor).toBe(color);
                const card = el().querySelector('[data-testid="content-row-image"]');
                expect(card?.getAttribute('data-schedule')).toBe(color);
            });
        });

        it('colours every row of a mixed playlist by its own schedule', async () => {
            await render([
                imageRow('row-red', SCHEDULES.doNotPlay),
                imageRow('row-orange', SCHEDULES.future),
                imageRow('row-gray', SCHEDULES.defaultPlay),
                blockRow(SCHEDULES.active, 'row-green-block'),
            ]);

            const scheduleOf = (id: string) =>
                el().querySelector(`[data-testid="content-${id}"]`)?.getAttribute('data-schedule');
            expect(scheduleOf('row-red')).toBe('red');
            expect(scheduleOf('row-orange')).toBe('orange');
            expect(scheduleOf('row-gray')).toBe('gray');
            expect(
                el().querySelector('app-block-card .block-card')?.getAttribute('data-color'),
            ).toBe('green');
        });

        it('paints coloured footers on single contents, as the Single Playlist Page does', async () => {
            await render([imageRow('row-image', SCHEDULES.doNotPlay)]);

            const footer = el().querySelector(
                '[data-testid="content-row-image"] .thumbnail-item__info',
            );
            expect(footer, 'pantry footer is rendered').toBeTruthy();
            // bg-danger-main — anything but the pantry's default white/#fafafa footer.
            const background = getComputedStyle(footer as Element).backgroundColor;
            expect(background).not.toBe('rgb(255, 255, 255)');
            expect(background).not.toBe('rgba(0, 0, 0, 0)');
        });
    });

    describe('A channel inside a Block shows its set Duration, not its full length', () => {
        it("fetches the Block's saved entries alongside the Block", async () => {
            await render([blockRow(SCHEDULES.defaultPlay)]);

            expect(blocksService.getBlockById).toHaveBeenCalledTimes(1);

            expect(blocksService.getBlockById).toHaveBeenCalledWith('blk-test');
            expect(blocksService.getBlockContents).toHaveBeenCalledTimes(1);
            expect(blocksService.getBlockContents).toHaveBeenCalledWith('blk-test');
            expect(state.blockEntries()['blk-test']).toEqual(BLOCK_ENTRIES);
        });

        it('gives the channel its set Duration (239s), not its full length (3600s)', async () => {
            await render([blockRow(SCHEDULES.defaultPlay)]);

            const channel = blockItems().find((item) => item.type === 'channel');
            expect(channel?.duration).toBe(239);
            expect(channel?.duration).not.toBe(3600);
        });

        it('shows the set Duration on the channel card', async () => {
            await render([blockRow(SCHEDULES.defaultPlay)]);

            const durations = Array.from(
                el().querySelectorAll('.mini-card[data-type="channel"] .mini-card__duration'),
            ).map((node) => node.textContent?.trim());
            expect(durations).toEqual(['239 sec']);
        });

        it('gives every entry its own saved Duration', async () => {
            await render([blockRow(SCHEDULES.defaultPlay)]);

            const image = blockItems().find((item) => item.id === 'img-chicken');
            expect(image?.duration).toBe(20);
        });

        it("keeps the Block's total from the Block itself", async () => {
            await render([blockRow(SCHEDULES.defaultPlay)]);

            expect(contentById('row-block')?.duration).toBe(259);
        });

        it('gives a channel listed twice each of its Durations in play order', async () => {
            const row = blockRow(SCHEDULES.defaultPlay);
            row.contents = [row.contents[0], row.contents[0]];
            await render(
                [row],
                of<ApiBlockContent[]>([
                    { ...BLOCK_ENTRIES[1], blockContentId: 'bc-b', sequence: 2, duration: 60 },
                    { ...BLOCK_ENTRIES[1], blockContentId: 'bc-a', sequence: 1, duration: 30 },
                ]),
            );

            const channels = blockItems().filter((item) => item.type === 'channel');
            expect(channels.map((item) => item.duration)).toEqual([30, 60]);
        });

        it('still renders the Block when its saved entries fail to load', async () => {
            await render(
                [blockRow(SCHEDULES.defaultPlay)],
                throwError(() => new Error('boom')),
            );

            expect(blockItems().length).toBe(2);
            expect(contentById('row-block')?.duration).toBe(259);
        });

        it('reuses the cached entries when the step is revisited', async () => {
            await render([blockRow(SCHEDULES.defaultPlay)]);
            fixture.destroy();
            blocksService.getBlockContents.mockClear();
            blocksService.getBlockById.mockClear();

            await render([blockRow(SCHEDULES.defaultPlay)]);

            expect(blocksService.getBlockContents).not.toHaveBeenCalled();
            const channel = blockItems().find((item) => item.type === 'channel');
            expect(channel?.duration).toBe(239);
        });
    });
});
