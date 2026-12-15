import { provideZonelessChangeDetection, signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute } from '@angular/router';
import { BlocksService, EnvironmentService, PlaylistsService } from '@core';
import { AuthService } from '@core/services/auth/auth.service';
import { ToastService } from '@shared/components/toast/toast.service';
import { of } from 'rxjs';

import type {
    UiPlaylistBlockCard,
    UiPlaylistCard,
    UiPlaylistLibraryItem,
    UiPlaylistSingleCard,
} from '@features/playlists/interfaces';
import { PlaylistContentManagementComponent } from './playlist-content-management.component';

/** One item of a fixture Block. */
function blockItem(
    id: string,
    type: UiPlaylistSingleCard['type'],
    duration: number,
): UiPlaylistSingleCard {
    return {
        kind: 'single',
        id,
        contentId: id,
        position: 0,
        name: id,
        type,
        thumbnail: '',
        duration,
    };
}

/** A fixture Block made of a channel (2 columns) followed by `images` images (1 column each). */
function fixtureBlock(color: UiPlaylistBlockCard['color'], images: number): UiPlaylistBlockCard {
    const items = [
        blockItem(`${color}-channel`, 'channel', 150),
        ...Array.from({ length: images }, (_, i) => blockItem(`${color}-image-${i}`, 'image', 30)),
    ];
    return {
        kind: 'block',
        color,
        id: `block-${color}`,
        position: 0,
        name: `${color} Block`,
        totalDuration: items.reduce((sum, item) => sum + (item.duration ?? 0), 0),
        items,
    };
}

describe('PlaylistContentManagementComponent', () => {
    let fixture: ComponentFixture<PlaylistContentManagementComponent>;

    /**
     * Lays Blocks around the loaded single card the way the grid tests expect: orange (5 columns)
     * and red (5 columns, so it wraps 3 then 2) first, the single card, then green and gray.
     */
    const seedBlocks = (): void => {
        const cmp = fixture.componentInstance as any;
        const cards: UiPlaylistCard[] = [
            fixtureBlock('orange', 3),
            fixtureBlock('red', 3),
            ...cmp.cards(),
            fixtureBlock('green', 3),
            fixtureBlock('gray', 5),
        ];
        cmp.cards.set(cards.map((card, index) => ({ ...card, position: index + 1 })));
    };

    beforeEach(async () => {
        await TestBed.configureTestingModule({
            imports: [PlaylistContentManagementComponent],
            providers: [
                provideZonelessChangeDetection(),
                {
                    provide: AuthService,
                    useValue: { isRoleReady: signal(true), isDealerScoped: signal(true) },
                },
                {
                    provide: EnvironmentService,
                    useValue: { config: { filestack: { apiKey: 'test-key' } } },
                },
                {
                    provide: ActivatedRoute,
                    useValue: { snapshot: { paramMap: { get: () => 'playlist-1' } } },
                },
                {
                    provide: PlaylistsService,
                    useValue: {
                        getPlaylistContents: () =>
                            of({
                                data: {
                                    playlistContents: [
                                        {
                                            playlistContentId: 'pc-1',
                                            contentType: 'image',
                                            contents: [
                                                { title: 'Jungle Colors.jpeg', fileType: 'jpeg' },
                                            ],
                                        },
                                    ],
                                },
                                meta: { pagination: { totalCount: 1, hasNextPage: false } },
                            }),
                    },
                },
                {
                    provide: BlocksService,
                    useValue: {
                        getBlockById: (blockId: string) =>
                            of({
                                data: {
                                    blockId,
                                    blockName: 'Kitchen Block',
                                    totalContent: 4,
                                    totalDuration: 120,
                                },
                            }),
                        getBlockContents: () => of([]),
                        deleteBlockById: () => of({}),
                    },
                },
            ],
        }).compileComponents();

        fixture = TestBed.createComponent(PlaylistContentManagementComponent);
        await fixture.whenStable();
        seedBlocks();
        await fixture.whenStable();
    });

    it('renders the whole toolbar', () => {
        const text = (fixture.nativeElement as HTMLElement).textContent ?? '';

        expect(text).toContain('Media Contents');
        expect(text).toContain('All contents (1)');
        expect(text).toContain('Filter by');
        expect(text).toContain('Reorder');
        expect(text).toContain('Mark All');
        expect(text).toContain('Bulk Modify');
        expect(text).toContain('Bulk Delete');
    });

    it('shows no active-filter chips until a filter is picked', () => {
        const root = fixture.nativeElement as HTMLElement;

        expect(root.querySelector('[data-testid="single-playlist-active-filters"]')).toBeNull();
    });

    it('renders the search field', () => {
        const root = fixture.nativeElement as HTMLElement;

        expect(root.querySelector('app-searchbar')).toBeTruthy();
    });

    it('renders the content and the Blocks', () => {
        const root = fixture.nativeElement as HTMLElement;

        expect(root.querySelectorAll('.content-card').length).toBe(1);
        const colours = Array.from(root.querySelectorAll('.block-card')).map((block) =>
            block.getAttribute('data-color'),
        );
        expect(new Set(colours)).toEqual(new Set(['orange', 'red', 'green', 'gray']));
    });

    describe('Blocks from the API', () => {
        const cmp = (): any => fixture.componentInstance;
        const blockContent = (contents: unknown[]) => ({
            playlistContentId: 'pc-block',
            contentType: 'block',
            contentId: '',
            blockId: 'block-1',
            createdAt: '2026-10-04T09:32:42.579Z',
            metadata: null,
            contents,
        });

        it('maps a `block` content to a Block card named after the fetched Block', async () => {
            const item = blockContent([
                { title: 'Cafe.jpg', fileType: 'jpg', duration: 30 },
                { title: 'Kawaii', channelId: 'ch-1', duration: 60 },
            ]);
            const blocks = await new Promise<Map<string, unknown>>((resolve) =>
                cmp().loadBlocks([item]).subscribe(resolve),
            );
            cmp().mapDataToUi([item], blocks);

            const [card] = cmp().cards();
            expect(card).toEqual(
                expect.objectContaining({
                    kind: 'block',
                    id: 'pc-block',
                    blockId: 'block-1',
                    name: 'Kitchen Block',
                    totalDuration: 90,
                    totalContent: 2,
                }),
            );
            expect(card.items.map((i: UiPlaylistSingleCard) => i.type)).toEqual([
                'image',
                'channel',
            ]);
        });

        it("plays each item for its saved entry's duration, not the channel's own runtime", async () => {
            vi.spyOn(TestBed.inject(BlocksService), 'getBlockContents').mockReturnValue(
                of([
                    {
                        blockContentId: 'bc-1',
                        blockId: 'block-1',
                        contentType: 'media',
                        contentId: 'img-1',
                        channelId: null,
                        sequence: 1,
                        duration: 20,
                    },
                    {
                        blockContentId: 'bc-2',
                        blockId: 'block-1',
                        contentType: 'channel',
                        contentId: null,
                        channelId: 'ch-1',
                        sequence: 2,
                        duration: 30,
                    },
                ]),
            );
            const item = blockContent([
                { contentId: 'img-1', title: 'Cafe.jpg', fileType: 'jpg', duration: 0 },
                { channelId: 'ch-1', channelName: 'Kawaii', duration: 100 },
            ]);
            const blocks = await new Promise<Map<string, unknown>>((resolve) =>
                cmp().loadBlocks([item]).subscribe(resolve),
            );
            cmp().mapDataToUi([item], blocks);

            const [card] = cmp().cards();
            expect(card.items.map((i: UiPlaylistSingleCard) => i.duration)).toEqual([20, 30]);
            expect(card.totalDuration).toBe(50);
        });

        it('still draws a Block whose items were not sent, using the Block totals', async () => {
            const item = blockContent([]);
            cmp().mapDataToUi(
                [item],
                new Map([
                    [
                        'block-1',
                        {
                            block: {
                                blockId: 'block-1',
                                blockName: 'B',
                                totalContent: 4,
                                totalDuration: 120,
                            },
                            entries: [],
                        },
                    ],
                ]),
            );
            await fixture.whenStable();

            const [card] = cmp().cards();
            expect(card.totalContent).toBe(4);
            expect(card.totalDuration).toBe(120);
            expect(cmp().gridCells()).toEqual([
                expect.objectContaining({ kind: 'block', span: 1 }),
            ]);
            expect(
                (fixture.nativeElement as HTMLElement).querySelectorAll('.block-card').length,
            ).toBe(1);
        });
    });

    describe('reordering with the Reorder button', () => {
        const root = (): HTMLElement => fixture.nativeElement as HTMLElement;
        const cmp = (): any => fixture.componentInstance;
        const ids = (): string[] =>
            cmp()
                .cards()
                .map((card: { id: string }) => card.id);
        const displayed = (): string[] =>
            cmp()
                .displayCards()
                .map((card: { id: string }) => card.id);
        const single = (): HTMLElement => root().querySelector('.content-card') as HTMLElement;

        /** Fires a drag event at an element, with the pointer at `x` */
        const drag = async (type: string, target: Element, x = 0): Promise<void> => {
            const event = new Event(type, { bubbles: true, cancelable: true }) as any;
            event.clientX = x;
            event.dataTransfer = {
                types: ['application/x-ntv-playlist-card'],
                effectAllowed: 'none',
                dropEffect: 'none',
                setData: () => undefined,
                setDragImage: () => undefined,
            };
            target.dispatchEvent(event);
            await fixture.whenStable();
        };

        const turnOn = async (): Promise<void> => {
            (
                root().querySelector(
                    '[data-testid="single-playlist-reorder"] .ntv-button',
                ) as HTMLElement
            ).click();
            await fixture.whenStable();
        };

        /** Exits Reorder mode via the (non-functional) Cancel button shown while it's on. */
        const turnOff = async (): Promise<void> => {
            (
                root().querySelector(
                    '[data-testid="single-playlist-reorder-cancel"] .ntv-button',
                ) as HTMLElement
            ).click();
            await fixture.whenStable();
        };

        it('leaves the cards fixed until Reorder is turned on', async () => {
            expect(single().getAttribute('draggable')).toBeNull();

            await turnOn();
            expect(single().getAttribute('draggable')).toBe('true');
            expect(root().querySelector('app-block-card')?.getAttribute('draggable')).toBe('true');
            expect(
                root().querySelector('[data-testid="single-playlist-reorder-cancel"]'),
            ).toBeTruthy();
            expect(
                root().querySelector('[data-testid="single-playlist-reorder-save"]'),
            ).toBeTruthy();
            expect(root().querySelector('[data-testid="single-playlist-reorder"]')).toBeNull();

            await turnOff();
            expect(single().getAttribute('draggable')).toBeNull();
            expect(root().querySelector('[data-testid="single-playlist-reorder"]')).toBeTruthy();
        });

        it('previews the card at the position it hovers, then makes it the order on drop', async () => {
            await turnOn();
            const before = ids();
            const movedId = single().closest('[data-card-index]') ? cmp().cards()[2].id : '';
            expect(cmp().cards()[2].kind).toBe('single');

            await drag('dragstart', single());
            const first = root().querySelector(
                'app-block-card[data-card-index="0"]',
            ) as HTMLElement;
            await drag('dragover', first, first.getBoundingClientRect().left + 1);

            // The dragged card sits first in the preview; the playlist itself is not changed yet.
            expect(displayed()[0]).toBe(movedId);
            expect(cmp().gridCells()[0].card.id).toBe(movedId);
            expect(ids()).toEqual(before);

            // Cards move rather than being recreated, so the element under the pointer stays put.
            expect(first.isConnected).toBe(true);
            await drag('drop', first);
            expect(ids()[0]).toBe(movedId);
            expect(ids().length).toBe(before.length);
            expect(
                cmp()
                    .cards()
                    .map((card: { position: number }) => card.position),
            ).toEqual(before.map((_, i) => i + 1));
            expect(cmp().draggedCardId()).toBeNull();
        });

        it('re-wraps the Blocks around the card in the preview', async () => {
            await turnOn();
            const cellsOf = (color: string): string[] =>
                cmp()
                    .gridCells()
                    .filter((cell: any) => cell.kind === 'block' && cell.card.color === color)
                    .map((cell: any) => `${cell.part}:${cell.span}`);
            expect(cellsOf('red')).toEqual(['start:3', 'end:2']);

            // Moving the single card in front of the orange Block pushes the Blocks along the row:
            // the red one now has only two columns left on its first row, so it is cut after its
            // channel — 2 then 3 — where it was 3 then 2.
            await drag('dragstart', single());
            const first = root().querySelector(
                'app-block-card[data-card-index="0"]',
            ) as HTMLElement;
            await drag('dragover', first, first.getBoundingClientRect().left + 1);

            expect(cellsOf('red')).toEqual(['start:2', 'end:3']);
        });

        it('puts everything back when the drag ends without a drop', async () => {
            await turnOn();
            const before = ids();

            await drag('dragstart', single());
            const first = root().querySelector(
                'app-block-card[data-card-index="0"]',
            ) as HTMLElement;
            await drag('dragover', first, first.getBoundingClientRect().left + 1);
            expect(displayed()).not.toEqual(before);

            await drag('dragend', single());
            expect(displayed()).toEqual(before);
            expect(ids()).toEqual(before);
        });

        it('cannot be turned on for a narrowed list, and turns off in the list view', async () => {
            await turnOn();
            cmp().searchTerm.set('jungle');
            await fixture.whenStable();
            expect(cmp().canReorder()).toBe(false);

            cmp().searchTerm.set('');
            await fixture.whenStable();
            expect(cmp().canReorder()).toBe(true);

            cmp().onViewModeChange('list');
            await fixture.whenStable();
            expect(cmp().isReorderMode()).toBe(false);
        });
    });

    describe('the 3-dot menus', () => {
        const rows = (): {
            label: string;
            icon: string | null | undefined;
            tone: string | null;
        }[] =>
            Array.from(document.querySelectorAll<HTMLElement>('.card-menu-list__item')).map(
                (item) => ({
                    label: item.textContent?.trim() ?? '',
                    icon: item.querySelector('use')?.getAttribute('href')?.split('#')[1],
                    tone: item.getAttribute('data-tone'),
                }),
            );
        const open = async (testId: string): Promise<void> => {
            (
                (fixture.nativeElement as HTMLElement).querySelector(
                    `[data-testid="${testId}"]`,
                ) as HTMLElement
            ).click();
            await fixture.whenStable();
            await new Promise((resolve) => setTimeout(resolve, 300));
        };

        it('lists the options of an Image or Video as in Figma, each with its 12px icon', async () => {
            await open('single-playlist-card-menu');

            expect(rows()).toEqual([
                { label: 'Quick Move', icon: 'menu-retweet', tone: 'info' },
                { label: 'Swap Content', icon: 'menu-right-left', tone: 'warning' },
                { label: 'Settings', icon: 'menu-gear', tone: 'success' },
                { label: 'Remove', icon: 'menu-x', tone: 'danger' },
            ]);
            const icon = document.querySelector('.card-menu-list__icon') as SVGElement;
            expect(icon.getBoundingClientRect().width).toBeGreaterThan(10);
            expect(icon.getAttribute('viewBox')).toBe('0 0 12 12');
        });

        it('lists the options of a Block: Edit, Duplicate, then Delete after a divider', async () => {
            await open('single-playlist-block-menu');

            expect(rows()).toEqual([
                { label: 'Edit', icon: 'menu-pen-to-square', tone: 'success' },
                { label: 'Duplicate', icon: 'menu-copy', tone: 'warning' },
                { label: 'Delete', icon: 'menu-trash', tone: 'danger' },
            ]);
        });

        it("opens the Delete Block confirmation from a Block's Delete, then removes the Block", async () => {
            const cmp = fixture.componentInstance as any;
            cmp.cards.update((cards: UiPlaylistCard[]) =>
                cards.map((card) =>
                    card.id === 'block-orange' ? { ...card, blockId: 'b-orange' } : card,
                ),
            );
            const blocksService = TestBed.inject(BlocksService);
            const deleteSpy = vi.spyOn(blocksService, 'deleteBlockById');
            await fixture.whenStable();

            await open('single-playlist-block-menu');
            (
                document.querySelector('[data-testid="single-playlist-menu-delete"]') as HTMLElement
            ).click();
            await fixture.whenStable();

            const modal = (fixture.nativeElement as HTMLElement).querySelector(
                '[data-testid="single-playlist-delete-block-modal"]',
            );
            expect(modal).toBeTruthy();

            cmp.onConfirmDeleteBlock();
            await fixture.whenStable();

            expect(deleteSpy).toHaveBeenCalledWith('b-orange');
            expect(cmp.cards().some((card: UiPlaylistCard) => card.id === 'block-orange')).toBe(
                false,
            );
        });
    });

    describe('playing a video card', () => {
        const video = {
            kind: 'single' as const,
            id: 'v1',
            contentId: 'v1',
            position: 1,
            name: 'caterpillar',
            type: 'video' as const,
            thumbnail: 'assets/images/playlist-demo/telescope.jpg',
            mediaUrl: 'https://example.com/caterpillar.mp4',
            duration: 20,
        };

        it('hands the tile the video itself to play, as the media library does, not a modal', async () => {
            (fixture.componentInstance as any).cards.set([video]);
            await fixture.whenStable();
            const root = fixture.nativeElement as HTMLElement;

            const tile = (fixture.componentInstance as any).thumbnailOf(video);
            expect(tile.type).toBe('video');
            expect(tile.url).toBe('https://example.com/caterpillar.mp4');
            expect(tile.thumbnail).toBe('assets/images/playlist-demo/telescope.jpg');

            // Clicking the thumbnail opens nothing over the page.
            (root.querySelector('.content-card .thumbnail-item') as HTMLElement).click();
            await fixture.whenStable();
            expect(root.querySelector('ntv-modal')).toBeNull();
        });

        it('plays a video in its list row thumbnail, one at a time, and stops it on a second click', async () => {
            const other = { ...video, id: 'v2', name: 'bug' };
            (fixture.componentInstance as any).cards.set([video, other]);
            (fixture.componentInstance as any).onViewModeChange('list');
            await fixture.whenStable();
            const root = fixture.nativeElement as HTMLElement;
            const thumbs = (): HTMLElement[] =>
                Array.from(
                    root.querySelectorAll<HTMLElement>(
                        '[data-testid="single-playlist-list-thumbnail"]',
                    ),
                );
            expect(root.querySelector('video')).toBeNull();

            thumbs()[0].click();
            await fixture.whenStable();
            expect(thumbs()[0].querySelector('video')?.getAttribute('src')).toBe(video.mediaUrl);

            thumbs()[1].click();
            await fixture.whenStable();
            expect(thumbs()[0].querySelector('video')).toBeNull();
            expect(thumbs()[1].querySelector('video')).toBeTruthy();

            thumbs()[1].click();
            await fixture.whenStable();
            expect(root.querySelector('video')).toBeNull();
            expect(root.querySelector('ntv-modal')).toBeNull();
        });

        it('does not play an image row', async () => {
            (fixture.componentInstance as any).cards.set([{ ...video, type: 'image' }]);
            (fixture.componentInstance as any).onViewModeChange('list');
            await fixture.whenStable();
            const root = fixture.nativeElement as HTMLElement;

            (
                root.querySelector('[data-testid="single-playlist-list-thumbnail"]') as HTMLElement
            ).click();
            await fixture.whenStable();

            expect(root.querySelector('video')).toBeNull();
        });
    });

    describe('Blocks that do not fit their row', () => {
        const parts = (
            color: string,
        ): {
            part: string | null;
            span: string;
        }[] =>
            Array.from(
                (fixture.nativeElement as HTMLElement).querySelectorAll<HTMLElement>(
                    `.block-card[data-color="${color}"]`,
                ),
            ).map((block) => ({
                part: block.getAttribute('data-part'),
                span: block.style.getPropertyValue('--block-columns'),
            }));

        it('carries the red Block on to the next row, three columns then two', () => {
            expect(parts('red')).toEqual([
                { part: 'start', span: '3' },
                { part: 'end', span: '2' },
            ]);
        });

        it('dims both pieces of a wrapped Block when either is hovered', async () => {
            const root = fixture.nativeElement as HTMLElement;
            const red = (): HTMLElement[] =>
                Array.from(root.querySelectorAll<HTMLElement>('.block-card[data-color="red"]'));
            expect(red().every((piece) => !piece.classList.contains('block-card--hovered'))).toBe(
                true,
            );

            red()[1].dispatchEvent(new Event('mouseenter'));
            await fixture.whenStable();
            expect(red().every((piece) => piece.classList.contains('block-card--hovered'))).toBe(
                true,
            );
            expect(root.querySelector('.block-card[data-color="orange"]')?.classList).not.toContain(
                'block-card--hovered',
            );

            // The overlay itself takes effect, not only the class: it can be clicked (the options
            // button) and is on its way to fully opaque.
            const overlays = red().map(
                (piece) => piece.querySelector('.block-card__overlay') as HTMLElement,
            );
            expect(overlays.map((overlay) => getComputedStyle(overlay).pointerEvents)).toEqual([
                'auto',
                'auto',
            ]);
            expect(
                getComputedStyle(
                    root.querySelector(
                        '.block-card[data-color="orange"] .block-card__overlay',
                    ) as HTMLElement,
                ).pointerEvents,
            ).toBe('none');

            red()[1].dispatchEvent(new Event('mouseleave'));
            await fixture.whenStable();
            expect(red().some((piece) => piece.classList.contains('block-card--hovered'))).toBe(
                false,
            );
        });

        it('keeps a Block dimmed while its 3-dot menu is open, after the pointer leaves it', async () => {
            const root = fixture.nativeElement as HTMLElement;
            const pieces = (): HTMLElement[] =>
                Array.from(root.querySelectorAll<HTMLElement>('.block-card[data-color="red"]'));
            const red = (fixture.componentInstance as any)
                .cards()
                .find((card: { id: string }) => card.id === 'block-red');

            pieces()[0].dispatchEvent(new Event('mouseenter'));
            (fixture.componentInstance as any).menuCard.set(red);
            (fixture.componentInstance as any).isCardMenuOpen.set(true);
            pieces()[0].dispatchEvent(new Event('mouseleave'));
            await fixture.whenStable();
            expect(pieces().every((piece) => piece.classList.contains('block-card--hovered'))).toBe(
                true,
            );

            (fixture.componentInstance as any).isCardMenuOpen.set(false);
            await fixture.whenStable();
            expect(pieces().some((piece) => piece.classList.contains('block-card--hovered'))).toBe(
                false,
            );
        });

        it('has no selection checkbox on a Block, though its options button stays', () => {
            const root = fixture.nativeElement as HTMLElement;

            expect(root.querySelectorAll('.block-card').length).toBeGreaterThan(0);
            expect(root.querySelector('[data-testid="single-playlist-block-check"]')).toBeNull();
            expect(
                root.querySelectorAll('[data-testid="single-playlist-block-menu"]').length,
            ).toBeGreaterThan(0);
        });

        it('draws a dashed line on the cut edge of each piece', () => {
            const [start, end] = Array.from(
                (fixture.nativeElement as HTMLElement).querySelectorAll<HTMLElement>(
                    '.block-card[data-color="red"] .block-card__items',
                ),
            ).map((items) => getComputedStyle(items));

            expect(start.borderRightStyle).toBe('dashed');
            expect(start.borderLeftStyle).toBe('solid');
            expect(end.borderLeftStyle).toBe('dashed');
            expect(end.borderRightStyle).toBe('solid');
        });

        it('keeps a Block that fits whole', () => {
            expect(parts('orange')).toEqual([{ part: 'whole', span: '5' }]);
            expect(parts('gray')).toEqual([{ part: 'whole', span: '7' }]);
        });

        it('moves a Block to the next row when not even its first item fits', () => {
            const item = (id: string, type: 'channel' | 'image') => ({
                kind: 'single' as const,
                id,
                contentId: id,
                position: 0,
                name: id,
                type,
                thumbnail: '',
                duration: null,
            });
            const block = {
                kind: 'block' as const,
                id: 'b',
                position: 0,
                name: 'B',
                totalDuration: 0,
                items: [item('c', 'channel'), item('i', 'image')],
            };
            const singles = Array.from({ length: 7 }, (_, i) => item('s' + i, 'image'));

            (fixture.componentInstance as any).cards.set([...singles, block]);
            const cells = (fixture.componentInstance as any).gridCells();

            expect(cells.filter((cell: { kind: string }) => cell.kind === 'block')).toEqual([
                expect.objectContaining({ part: 'whole', span: 3 }),
            ]);
        });
    });

    describe('adding library content', () => {
        const item = (id: string): UiPlaylistLibraryItem => ({
            id,
            name: id + '.jpg',
            type: 'image',
            thumbnail: '',
            mediaUrl: '',
            duration: null,
            uploader: '',
        });
        const names = (): string[] =>
            (fixture.componentInstance as any).cards().map((card: { name: string }) => card.name);

        it('puts added items first, in order, and counts them', async () => {
            (fixture.componentInstance as any).onLibraryAdd([item('a'), item('b')]);
            await fixture.whenStable();

            expect(names().slice(0, 2)).toEqual(['a.jpg', 'b.jpg']);
            expect((fixture.nativeElement as HTMLElement).textContent).toContain(
                'All contents (3)',
            );
        });

        /**
         * Sidebar drags now follow Reorder's own mechanic: the row's id and thumbnail arrive
         * through {@link onLibraryDragStart} the moment the drag starts (a browser only allows
         * reading the drag's own data on drop, not while hovering), and each `dragover` previews it
         * — via the shared {@link reorderIndex} — at the position under the pointer, the same way an
         * existing card previews while it is reordered.
         */
        const dragOver = (target: Element, clientX: number): void => {
            const event = new Event('dragover', { bubbles: true, cancelable: true }) as any;
            event.dataTransfer = { dropEffect: 'none' };
            event.clientX = clientX;
            target.dispatchEvent(event);
        };
        const drop = (target: Element): void => {
            const event = new Event('drop', { bubbles: true, cancelable: true }) as any;
            event.dataTransfer = {};
            target.dispatchEvent(event);
        };

        it('previews the dragged-in row at the hovered position, like Reorder previews a card', async () => {
            const cmp = fixture.componentInstance as any;
            const root = fixture.nativeElement as HTMLElement;
            cmp.onLibraryDragStart(item('dropped'));
            await fixture.whenStable();

            const block = root.querySelector('app-block-card') as HTMLElement;
            dragOver(block, block.getBoundingClientRect().left);
            await fixture.whenStable();

            // Previewed via `displayCards()`, exactly like a card mid-reorder — not yet in the
            // playlist's own `cards()`.
            expect(cmp.displayCards()[0].name).toBe('dropped.jpg');
            expect(root.querySelector('.is-dragging')).toBeTruthy();
            expect(names()).not.toContain('dropped.jpg');
        });

        it('inserts it where it was previewed on drop, and clears the preview', async () => {
            const cmp = fixture.componentInstance as any;
            const root = fixture.nativeElement as HTMLElement;
            const container = root.querySelector(
                '[data-testid="single-playlist-content"]',
            ) as HTMLElement;
            cmp.onLibraryDragStart(item('dropped'));
            await fixture.whenStable();

            const block = root.querySelector('app-block-card') as HTMLElement;
            dragOver(block, block.getBoundingClientRect().left);
            await fixture.whenStable();
            drop(container);
            await fixture.whenStable();

            expect(names()[0]).toBe('dropped.jpg');
            expect(cmp.draggedLibraryItem()).toBeNull();
            expect(root.querySelector('.is-dragging')).toBeNull();
        });

        it('leaves the preview where it was while the pointer crosses a gap, instead of snapping it to the end', async () => {
            const cmp = fixture.componentInstance as any;
            const root = fixture.nativeElement as HTMLElement;
            const container = root.querySelector(
                '[data-testid="single-playlist-content"]',
            ) as HTMLElement;
            cmp.onLibraryDragStart(item('dropped'));
            await fixture.whenStable();

            const block = root.querySelector('app-block-card') as HTMLElement;
            dragOver(block, block.getBoundingClientRect().left);
            await fixture.whenStable();
            const previewedIndex = cmp.reorderIndex();

            // The pointer passes over the plain container background (no card underneath) on its
            // way between cards — this must not move the preview around.
            dragOver(container, 0);
            await fixture.whenStable();

            expect(cmp.reorderIndex()).toBe(previewedIndex);
            expect(cmp.displayCards()[0].name).toBe('dropped.jpg');
        });

        it('forgets the drag if it leaves the container without dropping', async () => {
            const cmp = fixture.componentInstance as any;
            const root = fixture.nativeElement as HTMLElement;
            const container = root.querySelector(
                '[data-testid="single-playlist-content"]',
            ) as HTMLElement;
            cmp.onLibraryDragStart(item('cancelled'));
            await fixture.whenStable();

            const block = root.querySelector('app-block-card') as HTMLElement;
            dragOver(block, block.getBoundingClientRect().left);
            await fixture.whenStable();
            expect(root.textContent).toContain('cancelled.jpg');

            const leave = new Event('dragleave', { bubbles: true, cancelable: true }) as any;
            Object.defineProperty(leave, 'currentTarget', { value: container });
            container.dispatchEvent(leave);
            await fixture.whenStable();

            // The preview clears, but the drag itself is still remembered — it picks back up if
            // the pointer returns to the container, the same as an existing card's reorder drag.
            expect(root.textContent).not.toContain('cancelled.jpg');
            expect(cmp.draggedLibraryItem()).not.toBeNull();
        });

        it('does not preview or insert a dragged-in row while viewing the list', async () => {
            const cmp = fixture.componentInstance as any;
            const root = fixture.nativeElement as HTMLElement;
            const container = root.querySelector(
                '[data-testid="single-playlist-content"]',
            ) as HTMLElement;
            cmp.onViewModeChange('list');
            await fixture.whenStable();

            cmp.onLibraryDragStart(item('dropped'));
            await fixture.whenStable();

            const row = root.querySelector(
                '[data-testid="single-playlist-list-row"]',
            ) as HTMLElement;
            dragOver(row, row.getBoundingClientRect().left + 1);
            await fixture.whenStable();
            expect(cmp.reorderIndex()).toBeNull();

            drop(container);
            await fixture.whenStable();

            expect(names()).not.toContain('dropped.jpg');
        });

        it('accepts a dragged-in row on an empty playlist, where nothing exists yet to hover', async () => {
            const cmp = fixture.componentInstance as any;
            const root = fixture.nativeElement as HTMLElement;
            const container = root.querySelector(
                '[data-testid="single-playlist-content"]',
            ) as HTMLElement;
            cmp.cards.set([]);
            await fixture.whenStable();

            cmp.onLibraryDragStart(item('dropped'));
            await fixture.whenStable();

            // The empty state's own copy invites dragging here, but there is no
            // `[data-card-index]` element anywhere for the pointer to be hovering.
            dragOver(container, 0);
            await fixture.whenStable();
            expect(cmp.reorderIndex()).toBe(0);

            drop(container);
            await fixture.whenStable();

            expect(names()).toContain('dropped.jpg');
        });
    });

    describe('empty slots (Add Slot)', () => {
        const slotIds = (): string[] =>
            (fixture.componentInstance as any)
                .cards()
                .filter((card: UiPlaylistSingleCard) => card.isSlot)
                .map((card: UiPlaylistSingleCard) => card.id);

        it('puts the slots first, as "+ Slot" cards, and counts them', async () => {
            const cmp = fixture.componentInstance as any;
            const root = fixture.nativeElement as HTMLElement;

            expect(cmp.addSlots(3)).toBe(3);
            await fixture.whenStable();

            const cards: UiPlaylistCard[] = cmp.cards();
            expect(cards.slice(0, 3).every((card) => (card as UiPlaylistSingleCard).isSlot)).toBe(
                true,
            );
            expect(cards.map((card) => card.position)).toEqual(cards.map((_, i) => i + 1));
            expect(root.querySelectorAll('[data-testid="single-playlist-slot-card"]').length).toBe(
                3,
            );
            expect(root.querySelector('[data-card-index="0"]')?.getAttribute('data-testid')).toBe(
                'single-playlist-slot-card',
            );
            expect(root.textContent).toContain('All contents (4)');
        });

        it('gives a slot its own menu: Quick Move, Modify, then Remove after a divider', async () => {
            (fixture.componentInstance as any).addSlots(1);
            await fixture.whenStable();

            (
                (fixture.nativeElement as HTMLElement).querySelector(
                    '[data-testid="single-playlist-slot-menu"]',
                ) as HTMLElement
            ).click();
            await fixture.whenStable();
            await new Promise((resolve) => setTimeout(resolve, 300));

            const labels = Array.from(
                document.querySelectorAll<HTMLElement>('.card-menu-list__item'),
            ).map((item) => item.textContent?.trim());
            expect(labels).toEqual(['Quick Move', 'Configure', 'Remove']);
        });

        it('leaves slots out of Mark All, so they never reach Bulk Modify or Bulk Delete', async () => {
            const cmp = fixture.componentInstance as any;
            cmp.addSlots(2);
            await fixture.whenStable();

            cmp.onToggleMarkAll();

            const selected: Set<string> = cmp.selectedContentIds();
            expect(selected.size).toBeGreaterThan(0);
            expect(slotIds().some((id) => selected.has(id))).toBe(false);
        });

        it("fills a slot in place from Modify's picker, and confirms it in a toast", async () => {
            const cmp = fixture.componentInstance as any;
            const toast = vi.spyOn(TestBed.inject(ToastService), 'success');
            cmp.addSlots(2);
            await fixture.whenStable();
            const [first, second] = slotIds();

            cmp.slotToFill.set(cmp.cards().find((card: UiPlaylistCard) => card.id === second));
            cmp.onSlotDraftSubmitted({
                selectedContents: {
                    selectedItems: [
                        {
                            id: 'media-9',
                            contentId: 'media-9',
                            title: 'Menu Board.jpg',
                            type: 'image',
                            thumbnail: 'thumb.jpg',
                            src: 'menu.jpg',
                            metadata: {},
                        },
                    ],
                },
            });
            await fixture.whenStable();

            const filled = cmp.cards()[1] as UiPlaylistSingleCard;
            expect(filled.id).toBe(second);
            expect(filled.position).toBe(2);
            expect(filled.name).toBe('Menu Board.jpg');
            expect(filled.contentId).toBe('media-9');
            expect(filled.isSlot).toBeFalsy();
            expect(slotIds()).toEqual([first]);
            expect(cmp.slotToFill()).toBeNull();
            expect(toast).toHaveBeenCalledWith(
                'Slot set to “Menu Board.jpg” · push updates to apply',
            );
        });

        it('fills a slot with an ad vendor from the Programmatic tab, keeping its place and slot menu', async () => {
            const cmp = fixture.componentInstance as any;
            const root = fixture.nativeElement as HTMLElement;
            cmp.addSlots(1);
            await fixture.whenStable();
            const [slotId] = slotIds();

            cmp.slotToFill.set(cmp.cards()[0]);
            cmp.onSlotDraftSubmitted({
                selectedContents: {
                    selectedItems: [
                        {
                            id: 'vendor-3',
                            contentId: 'vendor-3',
                            title: 'Example Ad Network',
                            type: 'unknown',
                            metadata: { programmaticVendorId: 'vendor-3' },
                        },
                    ],
                },
            });
            await fixture.whenStable();

            const filled = cmp.cards()[0] as UiPlaylistSingleCard;
            expect(filled.id).toBe(slotId);
            expect(filled.isSlot).toBeFalsy();
            expect(filled.programmatic).toEqual({
                vendorId: 'vendor-3',
                vendorName: 'Example Ad Network',
            });
            expect(filled.duration).toBe(20);
            const card = root.querySelector('[data-testid="single-playlist-programmatic-card"]');
            expect(card?.textContent).toContain('Example Ad Network');
            // Drawn as the reference draws it: still tagged SLOT, with the network's name
            expect(card?.querySelector('.card-tag')?.textContent?.trim()).toBe('Slot');
            expect(cmp.typeLabel(filled)).toBe('slot');

            // Still no media: kept out of Mark All, and keeps the slot menu so Modify can re-fill it
            cmp.menuCard.set(filled);
            expect(cmp.menuOptions().map((option: { key: string }) => option.key)).toEqual([
                'quick-move',
                'modify-slot',
                'remove',
            ]);
            cmp.onToggleMarkAll();
            expect(cmp.selectedContentIds().has(slotId)).toBe(false);
        });

        it('reopens Modify on the tab and pick that filled the slot, for media and networks alike', async () => {
            const cmp = fixture.componentInstance as any;
            cmp.addSlots(2);
            await fixture.whenStable();
            const fill = (index: number, item: object, tabId: number): void => {
                cmp.slotToFill.set(cmp.cards()[index]);
                cmp.onSlotDraftSubmitted({ selectedContents: { selectedItems: [item], tabId } });
            };
            const vendor = {
                id: 'vendor-3',
                contentId: 'vendor-3',
                title: 'Example Ad Network',
                metadata: { programmaticVendorId: 'vendor-3' },
            };
            const media = { id: 'media-9', contentId: 'media-9', title: 'Menu.jpg', metadata: {} };
            fill(0, vendor, 3);
            fill(1, media, 0);
            await fixture.whenStable();

            // Both keep the slot's menu, so Modify stays on offer even for media
            for (const index of [0, 1]) {
                cmp.menuCard.set(cmp.cards()[index]);
                expect(
                    cmp.menuOptions().some((o: { key: string }) => o.key === 'modify-slot'),
                ).toBe(true);
            }

            cmp.slotToFill.set(cmp.cards()[0]);
            expect(cmp.slotPickerDraft()).toEqual({
                selectedContents: { selectedItems: [vendor], tabId: 3 },
            });
            cmp.slotToFill.set(cmp.cards()[1]);
            expect(cmp.slotPickerDraft()).toEqual({
                selectedContents: { selectedItems: [media], tabId: 0 },
            });
        });

        it('opens an empty slot on a clean picker', async () => {
            const cmp = fixture.componentInstance as any;
            cmp.addSlots(1);
            await fixture.whenStable();

            cmp.slotToFill.set(cmp.cards()[0]);

            expect(cmp.slotPickerDraft()).toBeNull();
        });

        it('removes a slot locally, without asking the API, and takes it off the count', async () => {
            const cmp = fixture.componentInstance as any;
            const playlistsService = TestBed.inject(PlaylistsService) as any;
            playlistsService.deletePlaylistContent = vi.fn();
            cmp.addSlots(2);
            await fixture.whenStable();
            const [first] = slotIds();

            cmp.deleteTargetCard.set(cmp.cards()[0]);
            cmp.onConfirmDeleteContent();
            await fixture.whenStable();

            expect(playlistsService.deletePlaylistContent).not.toHaveBeenCalled();
            expect(slotIds()).not.toContain(first);
            expect(slotIds().length).toBe(1);
            expect((fixture.nativeElement as HTMLElement).textContent).toContain(
                'All contents (2)',
            );
        });
    });
});
