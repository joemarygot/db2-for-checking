/** Core Imports */
import {
    ApiContentChannel,
    ChannelApiContent,
} from '@core/services/channels/channel-library.interfaces';

/** Shared Imports */
import { toMediaThumbnailUrl } from '@shared/utils';

/** Local Imports */
import { GenreObject } from '@features/channels/components/channel/channels-list/channels-list.interfaces';
import {
    formatHeroDuration,
    formatMinutesSeconds,
    toContentGenreTag,
    toHeroContentOption,
} from './collections.utils';

/** Builds a channel-library content record with sensible defaults. */
function buildContent(overrides: Partial<ChannelApiContent> = {}): ChannelApiContent {
    return {
        contentId: 'content-1',
        title: 'Alpha',
        fileName: 'alpha.jpg',
        fileType: 'jpg',
        fileSize: 100,
        url: 'https://cdn.test/alpha.jpg',
        isConverted: true,
        createdAt: '2026-01-01T00:00:00.000Z',
        ...overrides,
    };
}

/** Builds a content-channel record with sensible defaults. */
function buildChannel(overrides: Partial<ApiContentChannel> = {}): ApiContentChannel {
    return {
        channelId: 'c1',
        channelName: 'Channel 1',
        createdAt: '2026-01-01T00:00:00.000Z',
        createdBy: 'user-1',
        ...overrides,
    };
}

function buildGenre(overrides: Partial<GenreObject> = {}): GenreObject {
    return {
        genreId: 'genre-1',
        genreName: 'Documentary',
        bgColor: '#fff',
        textColor: '#000',
        ...overrides,
    };
}

describe('formatMinutesSeconds', () => {
    it('[NTV-549 E9] formats seconds in the shared running-time format', () => {
        expect(formatMinutesSeconds(65)).toBe('1:05 min');
    });

    it('[NTV-549 E9] adds hours past an hour', () => {
        expect(formatMinutesSeconds(75 * 60 + 5)).toBe('1:15:05 mins');
    });

    it('[NTV-549 E9] returns — for undefined, negative or non-numeric input', () => {
        expect(formatMinutesSeconds(undefined)).toBe('—');
        expect(formatMinutesSeconds(-5)).toBe('—');
        expect(formatMinutesSeconds('not-a-number')).toBe('—');
    });

    it('[NTV-549 E9] treats zero as a valid duration', () => {
        expect(formatMinutesSeconds(0)).toBe('0:00 secs');
    });
});

describe('toHeroContentOption', () => {
    it('[NTV-549 AC2.4] maps an image content to a card', () => {
        const option = toHeroContentOption(
            buildContent({ contentId: 'img-1', title: 'Sunset', duration: 30 }),
        );

        expect(option).toEqual({
            id: 'img-1',
            title: 'Sunset',
            thumbnail: toMediaThumbnailUrl('https://cdn.test/alpha.jpg'),
            isVideo: false,
            durationLabel: '0:30 secs',
        });
    });

    it('[NTV-549 E10] falls back to the content url when an image has no thumbnail', () => {
        const option = toHeroContentOption(buildContent({ thumbnail: undefined }));
        expect(option.thumbnail).toBe(toMediaThumbnailUrl('https://cdn.test/alpha.jpg'));
    });

    it('[NTV-549 E10] never falls back to the content url for a video with no thumbnail', () => {
        const option = toHeroContentOption(buildContent({ fileType: 'mp4', thumbnail: undefined }));
        expect(option.isVideo).toBe(true);
        expect(option.thumbnail).toBe('');
    });

    it('[NTV-549 E10] uses the thumbnail when a video has one', () => {
        const option = toHeroContentOption(
            buildContent({ fileType: 'mp4', thumbnail: 'https://cdn.test/poster.jpg' }),
        );
        expect(option.thumbnail).toBe(toMediaThumbnailUrl('https://cdn.test/poster.jpg'));
    });

    it('[NTV-549 AC2.4] falls back to the file name when the content has no title', () => {
        const option = toHeroContentOption(buildContent({ title: '', fileName: 'raw.jpg' }));
        expect(option.title).toBe('raw.jpg');
    });
});

describe('toContentGenreTag', () => {
    it('[NTV-549 AC2.4] matches a channel by genreId', () => {
        const channels: ApiContentChannel[] = [buildChannel({ genreIds: ['genre-1'] })];
        const genres = [buildGenre({ genreId: 'genre-1', genreName: 'Documentary' })];

        expect(toContentGenreTag(channels, genres)).toEqual({
            name: 'Documentary',
            bgColor: '#fff',
            textColor: '#000',
        });
    });

    it('[NTV-549 E11] falls back to the first parsed genreNames entry when genreId has no match', () => {
        const channels: ApiContentChannel[] = [buildChannel({ genreNames: 'Comedy, Drama' })];
        const genres = [buildGenre({ genreId: 'genre-2', genreName: 'Comedy' })];

        expect(toContentGenreTag(channels, genres)?.name).toBe('Comedy');
    });

    it('[NTV-549 E11] returns null when no channel resolves to a known genre', () => {
        const channels: ApiContentChannel[] = [buildChannel({ genreNames: 'Unknown' })];
        expect(toContentGenreTag(channels, [buildGenre()])).toBeNull();
    });

    it('[NTV-549 E11] returns null when the content has no channels', () => {
        expect(toContentGenreTag([], [buildGenre()])).toBeNull();
    });
});

describe('formatHeroDuration', () => {
    it('shows seconds under a minute', () => {
        expect(formatHeroDuration(20)).toBe('0:20 secs');
    });

    it('shows minutes and seconds from a minute up', () => {
        expect(formatHeroDuration(212)).toBe('3:32 mins');
        expect(formatHeroDuration(60)).toBe('1:00 min');
    });

    it('adds hours past an hour', () => {
        expect(formatHeroDuration(3725)).toBe('1:02:05 mins');
    });

    it('falls back to an em dash when the time is missing', () => {
        expect(formatHeroDuration(undefined)).toBe('—');
    });
});
