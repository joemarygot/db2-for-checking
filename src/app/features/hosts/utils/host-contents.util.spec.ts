import { ChannelApiContent } from '@core';

import { mapHostContentToTile } from './host-contents.util';

/** Builds a content record with sane defaults, overridden per test. */
function buildContent(overrides: Partial<ChannelApiContent>): ChannelApiContent {
    return {
        contentId: 'content-1',
        title: '',
        fileName: 'clip.mp4',
        fileType: 'video/mp4',
        fileSize: 1024,
        url: 'https://cdn.example.com/clip.mp4',
        thumbnail: 'https://cdn.example.com/clip-thumb.png',
        isConverted: true,
        createdAt: '2026-10-01T00:00:00Z',
        ...overrides,
    };
}

describe('mapHostContentToTile', () => {
    it('[E10] uses the title when present', () => {
        const tile = mapHostContentToTile(buildContent({ title: 'Clip Title' }));

        expect(tile.name).toBe('Clip Title');
    });

    it('[E10] falls back to the file name when the title is empty', () => {
        const tile = mapHostContentToTile(buildContent({ title: '', fileName: 'clip.mp4' }));

        expect(tile.name).toBe('clip.mp4');
    });

    it('[E10] derives "video" from the file type', () => {
        const tile = mapHostContentToTile(buildContent({ fileType: 'video/mp4' }));

        expect(tile.type).toBe('video');
    });

    it('[E10] derives "image" from the file type', () => {
        const tile = mapHostContentToTile(buildContent({ fileType: 'image/png' }));

        expect(tile.type).toBe('image');
    });

    it('[E10] maps id, url and thumbnail straight through', () => {
        const tile = mapHostContentToTile(
            buildContent({
                contentId: 'content-9',
                url: 'https://cdn.example.com/content-9',
                thumbnail: 'https://cdn.example.com/thumb-9.png',
            }),
        );

        expect(tile.id).toBe('content-9');
        expect(tile.src).toBe('https://cdn.example.com/content-9');
        expect((tile as unknown as { url: string }).url).toBe('https://cdn.example.com/content-9');
        expect(tile.thumbnail).toBe('https://cdn.example.com/thumb-9.png');
    });
});
