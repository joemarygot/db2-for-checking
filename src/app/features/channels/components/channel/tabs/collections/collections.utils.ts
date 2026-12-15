/** Core Imports */
import {
    ApiContentChannel,
    ChannelApiContent,
    ContentMetadata,
} from '@core/services/channels/channel-library.interfaces';
import {
    ApiChannelContentItem,
    ApiChannelContentRow,
} from '@core/services/channels/channel.interfaces';
import {
    CollectionChannelWrapper,
    CollectionDetails,
} from '@core/services/channels/collection.interfaces';
import { ApiGetAllResponse } from '@core/services/interfaces';
import { ApiUser } from '@core/services/users/users.interface';

/** Shared Imports */
import { getContentType, toMediaThumbnailUrl } from '@shared/utils';

/** Local Imports */
import {
    GenreItem,
    GenreObject,
} from '@features/channels/components/channel/channels-list/channels-list.interfaces';
import { formatRunningTime } from '@features/channels/utils';
import {
    DISPLAY_NAME_PATTERN,
    SECONDS_PER_HOUR,
    SECONDS_PER_MINUTE,
} from './collections.constants';
import {
    UIChannelOverviewContent,
    UICollection,
    UICollectionChannel,
    UIGenreTag,
    UIHeroContentOption,
} from './collections.interfaces';

/**
 * Picks a user's display name: full name, then username, first name, or email.
 *
 * @param user - The user record.
 * @returns The name, or `''` when the record has none.
 */
export function toUserDisplayName(user: ApiUser | undefined): string {
    if (!user) return '';
    if (user.firstName && user.lastName) return `${user.firstName} ${user.lastName}`;
    return user.username || user.firstName || user.emailAddress || '';
}

/**
 * Strips a typed position down to a number: digits, one leading `-` and one `.`.
 *
 * @param value - The raw input value.
 * @returns The value with every other character removed.
 *
 * @example
 * sanitizePositionInput('1a2'); // '12'
 * sanitizePositionInput('-3x'); // '-3'
 * sanitizePositionInput('2..5'); // '2.5'
 */
export function sanitizePositionInput(value: string): string {
    const sign: string = value.trimStart().startsWith('-') ? '-' : '';
    const [whole = '', ...rest] = value.replace(/[^\d.]/g, '').split('.');
    const fraction: string = rest.length > 0 ? `.${rest.join('')}` : '';
    return sign + whole + fraction;
}

/**
 * Whether a `createdBy` value still needs a users lookup — set, and an id rather than a name
 * the API already wrote in.
 *
 * @param createdBy - The raw `createdBy` value.
 * @returns `true` when it should be resolved through the users endpoint.
 */
export function isCreatorIdLookup(createdBy: string): boolean {
    const value: string = createdBy.trim();
    return !!value && !DISPLAY_NAME_PATTERN.test(value);
}

/**
 * Applies a saved Edit Collection change to a list of rows: renames the row and, when a new
 * position was saved, moves it there and renumbers every row's `position` from 1.
 *
 * @param rows - Rows in display order.
 * @param id - The edited collection's id.
 * @param name - Its name after the save.
 * @param position - Its new 1-based position, when it changed.
 * @returns The updated rows; the same list when the row isn't in it.
 */
export function applyCollectionEdit(
    rows: UICollection[],
    id: string,
    name: string,
    position?: number,
): UICollection[] {
    const index: number = rows.findIndex((row) => row.id === id);
    if (index === -1) return rows;

    const next: UICollection[] = [...rows];
    const [row] = next.splice(index, 1);
    const target: number =
        position === undefined ? index : Math.min(Math.max(position - 1, 0), next.length);
    next.splice(target, 0, { ...row, name });
    return position === undefined
        ? next
        : next.map((item, itemIndex) => ({ ...item, position: itemIndex + 1 }));
}

/**
 * Reads a content's `metadata`, which the API sends as an object or a JSON string.
 *
 * @param metadata - The raw `metadata` value.
 * @returns A fresh copy of the metadata object; empty when missing or unparsable.
 */
export function parseContentMetadata(
    metadata: ContentMetadata | string | undefined,
): ContentMetadata {
    if (!metadata) return {};
    if (typeof metadata !== 'string') return { ...metadata };
    try {
        const parsed: unknown = JSON.parse(metadata);
        return typeof parsed === 'object' && parsed !== null ? { ...parsed } : {};
    } catch {
        return {};
    }
}

/**
 * Whether a hero content is shown in the hero row — every content but one flagged
 * `isVisible: false`, on the record or in its `metadata`.
 *
 * @param content - A content from `GET /api/channel-library/hero`.
 * @returns `false` only when the content is explicitly hidden.
 */
export function isHeroContentVisible(content: ChannelApiContent): boolean {
    if (content.isVisible === false) return false;
    return parseContentMetadata(content.metadata).isVisible !== false;
}

/** Stand-in for a collections response of an unknown shape: one empty page */
const EMPTY_COLLECTION_LIST: ApiGetAllResponse<CollectionDetails> = {
    data: [],
    meta: {
        timestamp: '',
        statusCode: 200,
        pagination: {
            totalCount: 0,
            page: 1,
            limit: 0,
            totalPages: 0,
            hasNextPage: false,
            hasPreviousPage: false,
        },
    },
};

/**
 * Formats a channel running time for collection panels, in the same format as the channel tiles.
 *
 * @param seconds - The time in seconds.
 * @returns The label, e.g. `7:11 mins`, or `'—'` when missing.
 */
export function formatCollectionCardDuration(seconds: number | string | undefined): string {
    return formatRunningTime(seconds);
}

/**
 * Formats a content play time, in the same format as the channel tiles.
 *
 * @param seconds - The time in seconds.
 * @returns The label, e.g. `7:11 mins`, or `'—'` when missing.
 */
export function formatClockDuration(seconds: number | string | undefined): string {
    return formatRunningTime(seconds);
}

/**
 * Formats how long a hero slide plays, in the same format as the channel tiles.
 *
 * @param seconds - The time in seconds.
 * @returns The label, e.g. `7:11 mins`, or `'—'` when missing.
 */
export function formatHeroDuration(seconds: number | string | undefined): string {
    return formatRunningTime(seconds);
}

/**
 * Formats a content play time for Edit Hero cards, in the same format as the channel tiles.
 *
 * @param seconds - The time in seconds.
 * @returns The label, e.g. `7:11 mins`, or `'—'` when missing.
 */
export function formatMinutesSeconds(seconds: number | string | undefined): string {
    return formatRunningTime(seconds);
}

/**
 * Maps a channel library content to an Edit Hero card.
 *
 * @param content - The content record.
 * @returns The card's display model.
 */
export function toHeroContentOption(content: ChannelApiContent): UIHeroContentOption {
    const isVideo: boolean = getContentType(content.fileType) === 'video';
    const cover: string = content.thumbnail || (isVideo ? '' : content.url);

    return {
        id: content.contentId,
        title: content.title || content.fileName,
        thumbnail: toMediaThumbnailUrl(cover),
        isVideo,
        durationLabel: formatMinutesSeconds(content.duration),
    };
}

/**
 * Picks the genre tag of a content from the first channel that holds it.
 *
 * @param channels - Channels the content sits in.
 * @param genres - The genre catalogue, for tag colours.
 * @returns The tag, or `null` when no channel has a genre.
 */
export function toContentGenreTag(
    channels: ApiContentChannel[],
    genres: GenreObject[],
): UIGenreTag | null {
    for (const channel of channels) {
        const genreId: string | undefined = channel.genreIds?.[0];
        const name: string = channel.genreNames?.split(',')[0]?.trim() ?? '';
        const genre: GenreObject | undefined = genres.find(
            (item) => item.genreId === genreId || item.genreName === name,
        );
        if (genre) {
            return { name: genre.genreName, bgColor: genre.bgColor, textColor: genre.textColor };
        }
    }
    return null;
}

/**
 * Maps a channel's contents, as `GET /api/channels/:id` returns them, to the overview's content
 * list, in the channel's play order. Handles both the nested `content` payload and rows that
 * inline the content fields.
 *
 * @param rows - The channel's content rows.
 * @returns The list rows.
 */
export function toChannelOverviewContents(
    rows: ApiChannelContentRow[],
): UIChannelOverviewContent[] {
    return [...rows]
        .sort(
            (a, b) =>
                (a.channelMeta?.sequenceOrder ?? a.sequenceOrder ?? 0) -
                (b.channelMeta?.sequenceOrder ?? b.sequenceOrder ?? 0),
        )
        .map((row) => {
            const content: ApiChannelContentItem | undefined = row.content;
            const fileType: string = content?.fileType ?? row.fileType ?? '';
            return {
                id: content?.contentId ?? row.contentId,
                title: content?.title || row.title || content?.fileName || row.fileName || '—',
                thumbnail: toMediaThumbnailUrl(
                    content?.thumbnail || row.thumbnail || content?.url || row.url || '',
                ),
                isVideo: getContentType(fileType) === 'video',
                durationLabel: formatClockDuration(
                    row.channelMeta?.duration ?? content?.duration ?? row.duration,
                ),
            };
        });
}

/**
 * Whether a value looks like one of a channel's content rows.
 *
 * @param value - One entry of the contents list.
 * @returns Whether it is an {@link ApiChannelContentRow}.
 */
function isChannelContentRow(value: unknown): value is ApiChannelContentRow {
    return (
        typeof value === 'object' && value !== null && ('content' in value || 'contentId' in value)
    );
}

/**
 * Reads the `data` envelope of `GET /api/channels/:id/contents`.
 *
 * @param response - Raw response.
 * @returns Its `data`, or the response itself when unwrapped.
 */
function channelContentsData(response: unknown): unknown {
    return typeof response === 'object' && response !== null && 'data' in response
        ? response.data
        : response;
}

/**
 * Pulls the content rows out of `GET /api/channels/:id/contents`.
 *
 * @remarks
 * The endpoint answers `{ data: { ...channel, contents: [...], channelDuration } }` — one
 * channel with its rows nested. A bare `data` array is tolerated too.
 *
 * @param response - Raw response.
 * @returns The content rows, or an empty list for an unknown shape.
 */
export function toChannelContentRows(response: unknown): ApiChannelContentRow[] {
    const data: unknown = channelContentsData(response);
    const rows: unknown =
        typeof data === 'object' && data !== null && !Array.isArray(data) && 'contents' in data
            ? data.contents
            : data;
    return Array.isArray(rows) ? rows.filter(isChannelContentRow) : [];
}

/**
 * Reads the channel's content total from `GET /api/channels/:id/contents` — the endpoint pages
 * its rows, so `meta.pagination.totalCount` is the real count, not the rows it sent.
 *
 * @param response - Raw response.
 * @returns `totalCount`, or `null` when the response has no pagination.
 */
export function toChannelContentsTotalCount(response: unknown): number | null {
    if (typeof response !== 'object' || response === null || !('meta' in response)) return null;
    const meta: unknown = response.meta;
    if (typeof meta !== 'object' || meta === null || !('pagination' in meta)) return null;
    const pagination: unknown = meta.pagination;
    if (typeof pagination !== 'object' || pagination === null || !('totalCount' in pagination)) {
        return null;
    }
    const total: number = Number(pagination.totalCount);
    return Number.isFinite(total) ? total : null;
}

/**
 * Maps a gallery item to the collection row's channel card.
 *
 * @param channel - The channel, already normalized by `mapChannelsToGalleryItems`.
 * @returns The card's display model.
 */
export function toCollectionChannel(channel: GenreItem): UICollectionChannel {
    const totalContents: number = channel.totalContents ?? 0;

    return {
        id: channel.id,
        name: channel.name,
        thumbnail: toMediaThumbnailUrl(channel.src),
        genres: (channel.genreObjects ?? []).map((genre) => ({
            name: genre.genreName,
            bgColor: genre.bgColor,
            textColor: genre.textColor,
        })),
        durationLabel: formatCollectionCardDuration(channel.duration),
        durationSeconds: Number(channel.duration) || 0,
        contentsLabel: `${totalContents} ${totalContents === 1 ? 'Content' : 'Contents'}`,
        totalContents,
        description: channel.metadata?.description ?? '',
        createdAt: channel.metadata?.createdAt ?? '',
        // The creator arrives as a bare user id, or occasionally as an expanded object.
        createdBy: typeof channel.createdBy === 'string' ? channel.createdBy : '',
        createdByName: channel.createdByName ?? '',
    };
}

/**
 * Whether a value from the genre lookup has the fields a genre pill needs.
 *
 * @param value - One entry of the raw genre response.
 * @returns Whether it is a {@link GenreObject}.
 */
export function isGenreObject(value: unknown): value is GenreObject {
    return (
        typeof value === 'object' &&
        value !== null &&
        'genreId' in value &&
        typeof value.genreId === 'string' &&
        'genreName' in value &&
        typeof value.genreName === 'string'
    );
}

/**
 * Narrows the `unknown` collections list response to its envelope.
 *
 * @param value - Raw response from `GET /api/collections/channels`.
 * @returns Whether it carries a `data` array.
 */
export function isCollectionListResponse(
    value: unknown,
): value is ApiGetAllResponse<CollectionDetails> {
    return (
        typeof value === 'object' && value !== null && 'data' in value && Array.isArray(value.data)
    );
}

/**
 * Narrows an `unknown` collections list response, treating an unexpected shape as an empty
 * list.
 *
 * @param value - Raw response from `GET /api/collections/channels`.
 * @returns The response envelope.
 */
export function toCollectionListResponse(value: unknown): ApiGetAllResponse<CollectionDetails> {
    return isCollectionListResponse(value) ? value : EMPTY_COLLECTION_LIST;
}

/**
 * Pulls channel rows out of `GET /api/collections/:id/channels`, unwrapping the
 * `{ channel, collectionMeta }` wrapper when present (bare rows are tolerated) and keeping the
 * collection's channel order.
 *
 * @remarks
 * The endpoint answers `{ data: { ...collection, channels: [...] } }` — one collection with its
 * matching channels nested. A `data` array, or a bare array, is tolerated too.
 *
 * @param value - Raw response from the endpoint.
 * @returns The bare channel rows, or an empty list for an unknown shape.
 */
export function toCollectionChannelRows(value: unknown): unknown[] {
    const data: unknown =
        typeof value === 'object' && value !== null && 'data' in value ? value.data : value;
    const rows: unknown =
        typeof data === 'object' && data !== null && !Array.isArray(data) && 'channels' in data
            ? data.channels
            : data;
    if (!Array.isArray(rows)) return [];

    return [...rows]
        .sort((a, b) => sequenceOrderOf(a) - sequenceOrderOf(b))
        .map((row) => (isCollectionChannelWrapper(row) ? row.channel : row));
}

/**
 * Whether a channel row arrives wrapped as `{ channel, collectionMeta }`.
 *
 * @param value - One row of a collection's channel list.
 * @returns Whether it is a {@link CollectionChannelWrapper}.
 */
export function isCollectionChannelWrapper(value: unknown): value is CollectionChannelWrapper {
    return (
        typeof value === 'object' &&
        value !== null &&
        'channel' in value &&
        typeof value.channel === 'object' &&
        value.channel !== null
    );
}

/**
 * Reads a channel row's position in its collection.
 *
 * @param value - One row of a collection's channel list.
 * @returns Its `collectionMeta.sequenceOrder`, or `0` for a bare row.
 */
function sequenceOrderOf(value: unknown): number {
    return isCollectionChannelWrapper(value) ? (value.collectionMeta?.sequenceOrder ?? 0) : 0;
}

/**
 * Normalizes the genre lookup, which arrives either bare or wrapped in `{ data }`, keeping
 * only entries shaped like a genre.
 *
 * @param response - Raw response from `ChannelService.getGenres()`.
 * @returns The genre list, or an empty list for an unknown shape.
 */
export function toGenreList(response: unknown): GenreObject[] {
    if (Array.isArray(response)) return response.filter(isGenreObject);
    if (typeof response === 'object' && response !== null && 'data' in response) {
        const data: unknown = response.data;
        if (Array.isArray(data)) return data.filter(isGenreObject);
    }
    return [];
}
