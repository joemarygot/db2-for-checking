import type { MockedObject } from 'vitest';
/** Angular Imports */
import { provideZonelessChangeDetection } from '@angular/core';
import { TestBed } from '@angular/core/testing';
import { Observable, of, Subject, throwError } from 'rxjs';

/** Core Imports */
import { PlaylistsService } from '@core';

/** Shared Imports */
import { BlockCardItem } from '@shared/components';

/** Feature Imports */
import { CreateScreenPreviewContent } from '@features/screens/interfaces';

/** Local Imports */
import {
    CreateScreenContentsStore,
    toTemplatePreviewContents,
} from './create-screen-contents.store';

/** Wraps a fixture in an observable of whatever type the spied method returns. */
function reply<T = any>(value: unknown): Observable<T> {
    return of(value as T);
}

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

/** A playlist content of the given type holding the given entries. */
function content(
    id: string,
    contentType: string,
    entries: unknown[],
    extra: Record<string, unknown> = {},
): Record<string, unknown> {
    return {
        playlistContentId: id,
        contentType,
        channelId: '',
        duration: 20,
        metadata: null,
        contents: entries,
        ...extra,
    };
}

/** A `GET /api/playlists/:id/contents` response carrying the given contents. */
const page = (contents: unknown[]): Observable<any> =>
    reply({ data: { playlistContents: contents } });

describe('CreateScreenContentsStore', () => {
    let store: CreateScreenContentsStore;
    let playlistsService: MockedObject<PlaylistsService>;

    beforeEach(() => {
        playlistsService = {
            getPlaylistContents: vi.fn().mockName('PlaylistsService.getPlaylistContents'),
        } as unknown as MockedObject<PlaylistsService>;
        playlistsService.getPlaylistContents.mockReturnValue(page([]));

        TestBed.configureTestingModule({
            providers: [
                provideZonelessChangeDetection(),
                CreateScreenContentsStore,
                { provide: PlaylistsService, useValue: playlistsService },
            ],
        });
        store = TestBed.inject(CreateScreenContentsStore);
    });

    it('[E21] fetches a playlist once, asking for the first 9 contents', () => {
        store.load('playlist-a');
        store.load('playlist-a');

        expect(playlistsService.getPlaylistContents).toHaveBeenCalledTimes(1);
        expect(playlistsService.getPlaylistContents).toHaveBeenCalledWith('playlist-a', {
            page: 1,
            limit: 9,
        });
    });

    it('[E22] maps Blocks, videos, images and Channel feeds into preview tiles', () => {
        playlistsService.getPlaylistContents.mockReturnValue(
            page([
                content('pc-1', 'media', [entry('c-1', 'Sunrise.jpg', 'image/jpeg')]),
                content('pc-2', 'media', [entry('c-2', 'Intro.mp4', 'video/mp4')]),
                content('pc-3', 'media', [entry('c-3', 'News', 'image/jpeg')], {
                    channelId: 'channel-1',
                }),
                content(
                    'pc-4',
                    'Block',
                    [
                        entry('c-4', 'Coffee.jpg', 'image/jpeg'),
                        entry('c-5', 'Bagel.jpg', 'image/jpeg'),
                    ],
                    { metadata: { name: 'Morning Block' } },
                ),
                content('pc-5', 'block', [], { metadata: { name: '' } }),
            ]),
        );

        store.load('playlist-a');
        const tiles = store.contents()['playlist-a'];

        expect(tiles.map((tile) => [tile.title, tile.type])).toEqual([
            ['Sunrise.jpg', 'IMAGE'],
            ['Intro.mp4', 'VIDEO'],
            ['News', 'FEED'],
            ['Morning Block', 'IMAGE'],
            ['Untitled Block', 'IMAGE'],
        ]);
        expect(tiles[0].isBlock).toBeUndefined();
        expect(tiles[3].isBlock).toBe(true);
        expect(tiles[3].blockItemCount).toBe(2);
        expect(tiles[3].blockItems?.map((item) => item.name)).toEqual(['Coffee.jpg', 'Bagel.jpg']);
        expect(tiles[4].blockItemCount).toBe(0);
    });

    it('[E23] stores an empty list for a playlist whose contents fail to load', () => {
        playlistsService.getPlaylistContents.mockReturnValue(throwError(() => new Error('down')));

        store.load('playlist-a');

        expect(store.contents()['playlist-a']).toEqual([]);
    });

    it('[E24] reload clears the cache, refetches each playlist once and shows loading until done', () => {
        store.load('playlist-a');
        const response = new Subject<unknown>();
        playlistsService.getPlaylistContents.mockReturnValue(response as Observable<any>);

        store.reload(['playlist-a', 'playlist-a']);

        expect(store.contents()).toEqual({});
        expect(playlistsService.getPlaylistContents).toHaveBeenCalledTimes(2);
        expect(store.isReloading()).toBe(true);

        response.next({ data: { playlistContents: [] } });
        response.complete();

        expect(store.isReloading()).toBe(false);
        expect(store.contents()['playlist-a']).toEqual([]);
    });

    it('[NTV-680 AC4b] names a Block from the API block record when its metadata has no name', () => {
        playlistsService.getPlaylistContents.mockReturnValue(
            page([content('pc-1', 'block', [], { block: { blockName: 'QA 463 Block' } })]),
        );

        store.load('playlist-a');

        expect(store.contents()['playlist-a'][0].title).toBe('QA 463 Block');
    });

    it('[NTV-680 AC4b] plays a Block in the zone preview as its own entries, never an empty image', () => {
        playlistsService.getPlaylistContents.mockReturnValue(
            page([
                content('pc-1', 'block', [
                    {
                        channelId: 'channel-1',
                        channelName: 'Spongebob',
                        thumbnailUrl: 'https://cdn.test/sponge.png',
                        duration: 108,
                    },
                    entry('c-1', 'Grill.webm', 'video/webm'),
                ]),
                content('pc-2', 'media', [entry('c-2', 'Sunrise.jpg', 'image/jpeg')]),
            ]),
        );

        store.load('playlist-a');
        const preview = store.templateContents('playlist-a');

        expect(preview.map((item) => [item.title, item.type, item.src])).toEqual([
            ['Spongebob', 'IMAGE', 'https://cdn.test/sponge.png'],
            ['Grill.webm', 'VIDEO', 'https://cdn.test/Grill.webm'],
            ['Sunrise.jpg', 'IMAGE', 'https://cdn.test/Sunrise.jpg'],
        ]);
        expect(preview.every((item) => !!item.src)).toBe(true);
    });

    it('[NTV-680 AC4b] keeps the Block as one tile in the content list', () => {
        playlistsService.getPlaylistContents.mockReturnValue(
            page([content('pc-1', 'block', [entry('c-1', 'Coffee.jpg', 'image/jpeg')])]),
        );

        store.load('playlist-a');

        expect(store.contents()['playlist-a'].length).toBe(1);
        expect(store.contents()['playlist-a'][0].isBlock).toBe(true);
    });

    it('[E25] maps a Channel inside a Block as a channel item, falling back to "Untitled" for its name', () => {
        playlistsService.getPlaylistContents.mockReturnValue(
            page([
                content('pc-1', 'block', [
                    {
                        channelId: 'channel-1',
                        channelName: 'News',
                        thumbnailUrl: 'https://cdn.test/n.jpg',
                    },
                    { channelId: 'channel-2' },
                ]),
            ]),
        );

        store.load('playlist-a');
        const items = store.contents()['playlist-a'][0].blockItems!;

        expect(items.map((item) => [item.id, item.name, item.type, item.thumbnail])).toEqual([
            ['channel-1', 'News', 'channel', 'https://cdn.test/n.jpg'],
            ['channel-2', 'Untitled', 'channel', ''],
        ]);
    });

    it('[NTV-680 E32] previews nothing for a playlist that has not loaded', () => {
        expect(store.templateContents('playlist-unknown')).toEqual([]);
    });

    it('[NTV-680 E33] prefers the API block name over the metadata name, and ignores a non-string metadata name', () => {
        playlistsService.getPlaylistContents.mockReturnValue(
            page([
                content('pc-1', 'block', [], {
                    block: { blockName: 'API Name' },
                    metadata: { name: 'Metadata Name' },
                }),
                content('pc-2', 'block', [], { metadata: { name: 42 } }),
            ]),
        );

        store.load('playlist-a');

        expect(store.contents()['playlist-a'].map((tile) => tile.title)).toEqual([
            'API Name',
            'Untitled Block',
        ]);
    });
});

describe('toTemplatePreviewContents', () => {
    /** A Block preview tile holding the given entries. */
    function block(items?: Partial<BlockCardItem>[]): CreateScreenPreviewContent {
        return {
            id: 'pc-1',
            title: 'Block',
            type: 'IMAGE',
            src: '',
            thumbnail: '',
            isBlock: true,
            blockItems: items as BlockCardItem[] | undefined,
        } as CreateScreenPreviewContent;
    }

    it('[NTV-680 E26] returns no entries for a Block without items', () => {
        expect(toTemplatePreviewContents(block(undefined))).toEqual([]);
    });

    it('[NTV-680 E27] plays an image entry from its thumbnail when it has no media url', () => {
        const [item] = toTemplatePreviewContents(
            block([{ name: 'Coffee', type: 'image', thumbnail: 'https://cdn.test/t.jpg' }]),
        );

        expect(item.src).toBe('https://cdn.test/t.jpg');
    });

    it('[NTV-680 E28] plays a channel entry from its media url, then an empty src, without a thumbnail', () => {
        const items = toTemplatePreviewContents(
            block([
                { name: 'News', type: 'channel', thumbnail: '', mediaUrl: 'https://cdn.test/n' },
                { name: 'Blank', type: 'channel', thumbnail: '' },
            ]),
        );

        expect(items.map((item) => item.src)).toEqual(['https://cdn.test/n', '']);
    });

    it('[NTV-680 E29] gives a video entry without url or duration an empty src and no duration', () => {
        const [item] = toTemplatePreviewContents(
            block([{ name: 'Clip', type: 'video', thumbnail: '', duration: null }]),
        );

        expect(item.type).toBe('VIDEO');
        expect(item.src).toBe('');
        expect(item.duration).toBeUndefined();
    });

    it('[NTV-680 E30] plays a non-video entry for 20 seconds when it has no duration', () => {
        const items = toTemplatePreviewContents(
            block([
                { name: 'A', type: 'image', mediaUrl: 'a', thumbnail: '' },
                { name: 'B', type: 'image', mediaUrl: 'b', thumbnail: '', duration: 0 },
                { name: 'C', type: 'image', mediaUrl: 'c', thumbnail: '', duration: 7 },
            ]),
        );

        expect(items.map((item) => item.duration)).toEqual([20, 20, 7]);
    });

    it('[NTV-680 E31] ids each entry by its Block id and position', () => {
        const items = toTemplatePreviewContents(
            block([
                { name: 'A', type: 'image', mediaUrl: 'a', thumbnail: '' },
                { name: 'B', type: 'image', mediaUrl: 'b', thumbnail: '' },
            ]),
        );

        expect(items.map((item) => item.id)).toEqual(['pc-1-0', 'pc-1-1']);
    });
});
