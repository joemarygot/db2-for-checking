import { ApiChannelContentRow, ApiChannelDetail } from '@core';
import { formatRunningTime } from '@features/channels/utils';
import { getContentType, getThumbnailToShow, isVideoStillConverting } from '@shared/utils';

import {
    GenreItem,
    GenreObject,
} from '@features/channels/components/channel/channels-list/channels-list.interfaces';
import { SingleChannelContentItem, SingleChannelDetail } from './single-channel.interfaces';

/**
 * Formats the channel card running time, in the same format as the channel tiles.
 *
 * @param seconds - The time in seconds.
 * @returns The label, e.g. `7:11 mins`, or `'—'` when missing.
 */
export function formatDurationMinutes(seconds: number | undefined): string {
    return formatRunningTime(seconds);
}

/**
 * Formats a content play time for the content list, in the same format as the channel tiles.
 *
 * @param seconds - The time in seconds.
 * @returns The label, e.g. `7:11 mins`, or `'—'` when missing.
 */
export function formatDurationDetailed(seconds: number | undefined): string {
    return formatRunningTime(seconds);
}

/**
 * @description Formats a duration in seconds as the preview overlay's `hh:mm:ss` timecode.
 * @param seconds - Duration in seconds.
 * @returns The timecode, or an empty string when the duration is missing/invalid.
 */
export function formatDurationTimecode(seconds: number | undefined): string {
    if (!seconds || !Number.isFinite(seconds) || seconds <= 0) return '';

    const totalSeconds = Math.round(seconds);
    const hours = Math.floor(totalSeconds / 3600);
    const minutes = Math.floor((totalSeconds % 3600) / 60);
    const secs = totalSeconds % 60;

    return [hours, minutes, secs].map((part) => String(part).padStart(2, '0')).join(':');
}

/**
 * @description Formats a byte count as a human-readable size, e.g. `8.7 MB`.
 * @param bytes - Size in bytes, as a number or numeric string.
 * @returns The formatted label, or `'—'` when the size is missing/invalid.
 */
export function formatFileSize(bytes: number | string | undefined): string {
    const numericBytes = typeof bytes === 'string' ? Number(bytes) : bytes;
    if (!numericBytes || !Number.isFinite(numericBytes) || numericBytes <= 0) return '—';

    const units = ['B', 'KB', 'MB', 'GB'];
    let value = numericBytes;
    let unitIndex = 0;
    while (value >= 1024 && unitIndex < units.length - 1) {
        value /= 1024;
        unitIndex += 1;
    }
    return `${parseFloat(value.toFixed(2))} ${units[unitIndex]}`;
}

/** Matches a bare UUID, which is what the API returns in place of a creator name */
const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/**
 * @description Resolves a creator field to a display name.
 * @remarks `createdBy`/`ownerId` come back as bare user ids that do not resolve against the
 * users table, so a raw UUID is shown as the project's empty placeholder rather than leaking
 * an id into the UI — same reasoning as `CREATED_BY_PLACEHOLDER` on the channels list.
 * @param value - The raw creator field from the API.
 * @returns The name, or `'—'` when it is missing or a bare id.
 */
export function resolveCreatorName(value: string | undefined): string {
    const trimmed = value?.trim();
    if (!trimmed || UUID_PATTERN.test(trimmed)) return '—';
    return trimmed;
}

/**
 * @description Whether a creator field is a bare user id, and therefore needs a `GET /users/:id`
 * lookup before it can be displayed.
 * @param value - The raw creator field from the API.
 * @returns True when the value is a UUID.
 */
export function isUserId(value: string | undefined): boolean {
    const trimmed = value?.trim();
    return !!trimmed && UUID_PATTERN.test(trimmed);
}

/**
 * @description Builds a display name from a user record.
 * @param user - The user returned by `GET /users/:id`.
 * @returns `First Last`, the username, or `'—'` when neither is present.
 */
export function formatUserName(user: {
    firstName?: string;
    lastName?: string;
    username?: string;
}): string {
    const fullName = [user.firstName, user.lastName]
        .map((part) => part?.trim())
        .filter((part): part is string => !!part)
        .join(' ');

    return fullName || user.username?.trim() || '—';
}

/**
 * @description Maps one `GET /api/channel-contents` row to the grid/preview item shape.
 * @remarks Reads the nested `content` payload when the endpoint expands it, and falls back to
 * the flattened fields on the row itself when it does not — see {@link ApiChannelContentRow}.
 * @param row - The channel↔content mapping row.
 * @returns The mapped content item.
 */
export function mapChannelContentRowToUi(row: ApiChannelContentRow): SingleChannelContentItem {
    const content = row.content;
    const fileType = content?.fileType ?? row.fileType ?? '';
    const fileName = content?.fileName ?? row.fileName ?? '';
    const url = content?.url ?? row.url ?? '';
    const thumbnail = content?.thumbnail ?? row.thumbnail ?? '';
    // The in-channel duration wins: `content.duration` is the asset's own and is `0` for images
    // and for uploads the encoder never filled in.
    const duration = row.channelMeta?.duration || content?.duration || row.duration;
    const fileSize = content?.fileSize ?? row.fileSize;
    const isVideo = getContentType(fileType) === 'video';
    const uploadedById = content?.createdBy ?? row.createdBy ?? '';

    // Same conversion rule and thumbnail as every other content page
    const conversionFields = {
        fileType,
        fileName,
        url,
        thumbnail,
        isConverted: content?.isConverted ?? row.isConverted,
    };

    return {
        id: content?.contentId ?? row.contentId,
        title: content?.title || row.title || fileName || '—',
        thumbnailUrl: getThumbnailToShow(conversionFields),
        url,
        mediaType: isVideo ? 'video' : 'image',
        duration,
        isConverted: !isVideoStillConverting(conversionFields),
        uploadedBy: resolveCreatorName(uploadedById),
        uploadedById,
        createdAt: content?.createdAt ?? row.createdAt ?? '',
        durationLabel: formatDurationDetailed(duration),
        durationTimecode: formatDurationTimecode(duration),
        sizeLabel: formatFileSize(fileSize),
    };
}

/**
 * @description Maps the channel-detail API response to the header/info card shape.
 * @remarks Contents are **not** read from `detail.contents` — the grid loads them separately
 * from `GET /api/channel-contents` so it can paginate and filter on its own. Channel size comes
 * from {@link ApiChannelDetail.totalSize}, else is summed from those rows.
 * @param detail - The raw channel detail from `GET /channels/:id`.
 * @param genres - The full genre list, used to resolve {@link ApiChannelDetail.genreIds} to names.
 * @param contents - The channel's mapped contents, used to total the channel size when the API
 * sends no `totalSize`.
 * @returns The mapped channel header/info.
 */
export function mapApiChannelDetailToUi(
    detail: ApiChannelDetail,
    genres: GenreObject[],
    contents: ApiChannelContentRow[],
): SingleChannelDetail {
    const genreIdLookup = new Map(genres.map((genre) => [genre.genreId, genre.genreName]));
    const genreIds = detail.genreIds ?? (detail.genreId ? [detail.genreId] : []);
    const resolvedGenres = genreIds
        .map((id) => genreIdLookup.get(id))
        .filter((label): label is string => !!label)
        .map((label) => ({ label }));
    const genreObjects = genreIds
        .map((id) => genres.find((genre) => genre.genreId === id))
        .filter((genre): genre is GenreObject => !!genre);

    const totalSizeBytes =
        detail.totalSize ??
        contents.reduce(
            (sum, row) => sum + (Number(row.content?.fileSize ?? row.fileSize) || 0),
            0,
        );

    return {
        id: detail.channelId,
        name: detail.channelName,
        description: detail.description || '—',
        genres: resolvedGenres,
        genreObjects,
        thumbnailUrl: detail.thumbnailUrl || '',
        createdBy: resolveCreatorName(detail.createdBy),
        createdById: detail.createdBy ?? '',
        createdAt: detail.createdAt,
        durationLabel: formatDurationMinutes(detail.channelDuration ?? detail.duration),
        sizeLabel: formatFileSize(totalSizeBytes),
    };
}

/**
 * @description Adapts the single-channel header shape into the `GenreItem` shape the shared
 * `app-edit-channel-modal` expects (built for the channels-list table's row shape).
 * @remarks Fields the modal never reads (`genreName`, `type`, `duration`, `metadata.genre` beyond
 * its fallback role) are filled with reasonable stand-ins rather than left `as any` — the modal's
 * own `resolveChannelGenreOptions` prefers {@link SingleChannelDetail.genreObjects} over
 * `metadata.genre` whenever it's populated, which it always is here.
 * @param channel - The loaded channel detail.
 * @returns The channel, reshaped for the edit modal.
 */
export function mapSingleChannelDetailToGenreItem(channel: SingleChannelDetail): GenreItem {
    return {
        id: channel.id,
        name: channel.name,
        genreName: channel.genres.map((genre) => genre.label).join(', '),
        genreObjects: channel.genreObjects,
        type: 'video',
        src: channel.thumbnailUrl,
        duration: channel.durationLabel,
        metadata: {
            genre: channel.genreObjects[0]?.genreId ?? '',
            description: channel.description === '—' ? '' : channel.description,
            createdAt: channel.createdAt,
        },
    };
}
