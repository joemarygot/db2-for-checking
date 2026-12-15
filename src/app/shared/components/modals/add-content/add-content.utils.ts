import { HttpErrorResponse } from '@angular/common/http';
import {
    ApiBlock,
    ApiChannelDetail,
    ApiPlaylistContent,
    ApiPlaylistContentSchedule,
    ApiPlaylistContentSettingsSchedule,
    ChannelApiContent,
    NewScreenSelectedContent,
} from '@core';
import {
    AssignContentsToPlaylistDto,
    AssignPlaylistContentItemDto,
    AssignPlaylistContentScheduleDto,
    EditPlaylistContentDto,
} from '@core/dto';
import { ContentScheduleRepeat } from '@core/services/content-schedules/content-schedules.interfaces';
import { UiThumbnailContent } from '@features/media-library/interfaces';
import { PlaylistSettingsContentComponent } from '@features/playlists/components/ui/playlist-settings-content/playlist-settings-content.component';
import { WIDGET_FEED_ID_KEY } from '@features/playlists/constants';
import {
    AddContentData,
    PlaylistSettingsChannelInfo,
    PlaylistSettingsData,
} from '@features/playlists/interfaces';
import { UIChannelLibraryItem } from '@shared/interfaces';
import { deriveVideoThumbnailUrl, getContentType, parseContentMetadata } from '@shared/utils';

/** Content duration the Settings step falls back to when its field is left blank, in seconds */
const DEFAULT_CONTENT_DURATION = 20;

/** The fields of a channel a block entry nests under `contents[0]` that the picker reads */
interface NestedChannel {
    channelId?: string;
    channelName?: string;
    thumbnailUrl?: string;
}

/**
 * @description Builds the Modify Block wizard's draft from `GET /api/blocks/{id}` — the block's
 * entries as picks and its name, description, fullscreen, durations and schedule as settings.
 * @remarks A block can sit in several playlists; the entries come from the one being edited,
 * falling back to the first. With no entries the draft is left out entirely, so whatever the host
 * already seeded stays — `GET /api/blocks/{id}` doesn't send a playlist's `playlistContents`
 * today, and the defaults the settings below fall back to (no fullscreen, no schedule, the block's
 * total duration for the channel) would otherwise overwrite the block's real ones.
 *
 * `GET /api/blocks/{id}` also carries no Play Where whitelist for the block's own playlist-content
 * row — that comes from a separate `getPlaylistContentLicenses` fetch the caller runs itself (see
 * `playlist-content-management.component.ts`'s `blockSettingsLicensesResource`) — so `licenses`
 * is passed in rather than read off `block`, and the caller preserves whatever it already had
 * seeded when this fires before or after that fetch resolves, instead of this function stamping
 * it back to empty.
 * @param block - The block as returned by the API.
 * @param playlistId - The playlist the block is being edited from.
 * @param licenses - The block's Play Where whitelist, if already known when this is called.
 * @returns The wizard's starting draft.
 */
export function mapBlockToDraft(
    block: ApiBlock,
    playlistId: string | null,
    licenses: string[] = [],
): Partial<AddContentData> {
    const playlist =
        block.playlists?.find((item) => item.playlistId === playlistId) ?? block.playlists?.[0];
    const allEntries = playlist?.playlistContents ?? [];
    const ownEntries = allEntries.filter((entry) => entry.blockId === block.blockId);
    const entries = [...(ownEntries.length ? ownEntries : allEntries)].sort(
        (a, b) => a.sequence - b.sequence,
    );
    if (!entries.length) return {};

    const items = entries.map(mapBlockEntryToDraftItem);
    const channelEntry = entries.find(isChannelEntry);
    const imageEntry = entries.find(
        (entry) =>
            !isChannelEntry(entry) &&
            getContentType(entry.contents?.[0]?.fileType ?? '') === 'image',
    );
    const schedule = entries[0]?.schedules?.[0];
    const description = block.metadata?.['description'];

    return {
        selectedContents: { selectedItems: items },
        settings: {
            duration: Number(imageEntry?.duration) || DEFAULT_CONTENT_DURATION,
            setFullscreen: entries[0]?.isFullscreen ?? false,
            licenses,
            block: {
                name: block.blockName,
                description: typeof description === 'string' ? description : '',
                duration: Number(channelEntry?.duration) || block.totalDuration,
            },
            ...(schedule ? { schedule: mapScheduleToDraft(schedule) } : {}),
        },
    };
}

/**
 * @description The Settings step's Channel card for the channel picked in the draft, before its
 * playtime figures load — just the name and the link to its page.
 * @param pick - The draft's channel pick, the one typed `feed`.
 * @returns The card with every playtime figure still empty.
 */
export function mapChannelPickToSettingsInfo(
    pick: UiThumbnailContent,
): PlaylistSettingsChannelInfo {
    const channelId: string = pick.contentId || pick.id;

    return {
        name: pick.name || null,
        url: `/channels/${channelId}`,
        averageTime: null,
        longest: null,
        shortest: null,
        suggestedMinimumPlayTime: null,
    };
}

/**
 * @description Maps `GET /api/channels/{id}` onto the Settings step's Channel card.
 * @remarks The average is the channel's total runtime spread across its contents, so it stays
 * empty while either figure is missing.
 * @param channel - The channel as returned by the API.
 * @returns The card's name, link and playtime figures.
 */
export function mapChannelToSettingsInfo(channel: ApiChannelDetail): PlaylistSettingsChannelInfo {
    const totalDuration: number = Number(channel.duration);
    const totalContents: number = Number(channel.totalContents);

    return {
        name: channel.channelName || null,
        url: `/channels/${channel.channelId}`,
        averageTime: totalDuration > 0 && totalContents > 0 ? totalDuration / totalContents : null,
        longest: channel.longestContent ?? null,
        shortest: channel.shortestContent ?? null,
        suggestedMinimumPlayTime: channel.suggestedMinimumPlayTime ?? null,
    };
}

/**
 * @description Whether a block entry is the block's channel rather than a media file.
 * @param entry - The block entry.
 * @returns True for a channel.
 */
function isChannelEntry(entry: ApiPlaylistContent): boolean {
    return (
        String(entry.contentType).toLowerCase() === 'channel' ||
        !!entry.channelId ||
        !!nestedChannelOf(entry)?.channelId
    );
}

/**
 * @description The channel a block entry nests under `contents[0]` — the API's
 * `ChannelWithContentsDto`, which carries a `channelId` and no `contentId`.
 * @param entry - The block entry.
 * @returns The nested channel's fields, or undefined when the entry nests nothing.
 */
function nestedChannelOf(entry: ApiPlaylistContent): NestedChannel | undefined {
    return entry.contents?.[0] as NestedChannel | undefined;
}

/**
 * @description Maps one block entry onto the picker's thumbnail shape, so it opens already picked.
 * @remarks A channel is keyed by its `channelId` — the id the picker's Channels tab lists it
 * under — so it opens checked there too.
 * @param entry - The block entry, its media (or channel) under `contents[0]`.
 * @returns The entry as a draft pick; a channel is the one typed `feed`.
 */
function mapBlockEntryToDraftItem(entry: ApiPlaylistContent): UiThumbnailContent {
    const content = entry.contents?.[0];
    const channel = nestedChannelOf(entry);
    const isChannel = isChannelEntry(entry);
    const contentId = isChannel
        ? entry.channelId || channel?.channelId || content?.contentId || entry.contentId
        : (content?.contentId ?? (entry.channelId || entry.contentId));
    const title = content?.title ?? content?.fileName ?? channel?.channelName ?? '—';
    const type = isChannel ? 'feed' : getContentType(content?.fileType ?? '');
    const url = content?.url ?? channel?.thumbnailUrl ?? '';
    const thumbnail =
        content?.thumbnail || (type === 'video' && url ? deriveVideoThumbnailUrl(url) : url);

    return {
        id: contentId,
        contentId,
        name: title,
        title,
        fileName: content?.fileName ?? title,
        type,
        src: url || thumbnail,
        url: url || thumbnail,
        thumbnail,
        duration: String(entry.duration ?? content?.duration ?? ''),
        isConverted: content?.isConverted ?? true,
        metadata: content?.metadata ?? {},
        ownerName: content?.ownerName,
        createdBy: content?.createdBy,
        createdAt: content?.createdAt ?? entry.createdAt,
    } as UiThumbnailContent;
}

/**
 * @description Maps a stored schedule onto the Settings step's Schedule tab — Do Not Play and
 * Default Play by their flags, otherwise its window as a Custom Schedule.
 * @param schedule - The schedule the content plays on, as a schedule row or as the settings endpoint sends it.
 * @returns The Schedule tab's starting values.
 */
export function mapScheduleToDraft(
    schedule: ApiPlaylistContentSchedule | ApiPlaylistContentSettingsSchedule,
): NonNullable<PlaylistSettingsData['schedule']> {
    const dayMap = PlaylistSettingsContentComponent.DEFAULT_VALUES.DAY_MAP;
    const selectedDays = Object.keys(dayMap).filter((day) =>
        schedule.daysOfWeek?.includes(dayMap[day]),
    );
    const is24hours =
        !!schedule.startTime?.startsWith('00:00') && !!schedule.endTime?.startsWith('23:59');
    const type = schedule.doNotPlay
        ? 'do-not-play'
        : schedule.isCustomSchedule === false
          ? 'default'
          : 'custom';

    const meta: Record<string, unknown> =
        'metadata' in schedule ? (schedule.metadata ?? {}) : { ...schedule };
    const repeat = meta['repeat'] as ContentScheduleRepeat | undefined;
    const contentScheduleId = meta['contentScheduleId'] as string | undefined;

    return {
        type,
        ...(repeat ? { repeat } : {}),
        ...(contentScheduleId ? { contentScheduleId } : {}),
        alternateWeeks:
            'metadata' in schedule
                ? schedule.metadata?.['alternateWeeks'] === true
                : !!schedule.alternateWeeks,
        dateRange: { start: schedule.startDatetime ?? null, end: schedule.endDatetime ?? null },
        playTime: {
            start: is24hours ? null : (schedule.startTime ?? null),
            end: is24hours ? null : (schedule.endTime ?? null),
            is24hours,
        },
        daysToPlay: { selectedDays, playAllDays: selectedDays.length === 7 },
    };
}

/**
 * @description Maps the media-library draft's selected items to the create-host wizard's own
 * content shape, so a zone's not-yet-created playlist can hold them until submit.
 * @param items - The drafted media-library selection.
 * @returns The selection as create-screen contents.
 */
export function mapDraftItemsToScreenContents(
    items: UiThumbnailContent[],
): NewScreenSelectedContent[] {
    return items.map((item) => ({
        id: item.contentId || item.id,
        title: item.title ?? item.name ?? '',
        type: (item.type ?? 'image').toUpperCase(),
        src: item.src ?? item.url ?? '',
        thumbnail: item.thumbnail ?? item.src ?? item.url ?? '',
        ownerName: item.ownerName,
        createdByClientType: item.createdByClientType,
        size: item.size,
        duration: item.duration,
        createdAt: item.createdAt,
        fileName: item.fileName,
        durationSeconds: Number(item.duration) || 0,
        createdBy: item.createdBy,
        originalDateCreated: String(item.metadata?.['originalDateCreated'] ?? ''),
    }));
}

/**
 * @description Builds the `POST /api/playlists/{id}/contents` body from the wizard's draft.
 * @remarks A `single` selection goes in as one entry per item. A `block` selection goes in as one
 * new block holding every item, its channel playing for the block's own duration. Media plays for
 * the Settings duration, except a video, which keeps its own length.
 * @param items - The drafted media-library selection; a channel is the one typed `feed`.
 * @param settings - What the Settings step last emitted, or undefined when it never rendered.
 * @param contentType - Whether the selection plays on its own or as a block.
 * @returns The request body.
 */
export function buildAssignContentsPayload(
    items: UiThumbnailContent[],
    settings: PlaylistSettingsData | undefined,
    contentType: 'single' | 'block',
): AssignContentsToPlaylistDto {
    const entries = buildContentEntries(items, settings);
    const description = settings?.block?.description?.trim();

    return {
        contentIds:
            contentType === 'block'
                ? [
                      {
                          contentType: 'block',
                          blockName: settings?.block?.name.trim() ?? '',
                          ...(description ? { metadata: { description } } : {}),
                          contents: entries,
                      },
                  ]
                : entries,
        isFullscreen: settings?.setFullscreen ?? false,
        schedule: [buildAssignContentsSchedule(settings?.schedule)],
        licenses: settings?.licenses ?? [],
    };
}

/**
 * @description Builds the `PATCH /api/playlists/{id}/contents/{playlistContentId}` body Modify
 * Block saves with — the block's name, description and entries alongside its fullscreen,
 * schedule and Play Where licenses.
 * @remarks `licenseIds` is always sent, the same as the single-content Settings modal's own save
 * (`onSaveContentSettings`). Modify Block now opens with the block's actual saved whitelist
 * already seeded in (see `blockSettingsLicensesResource`/`toDraftSettings`), so an empty array
 * here means every toggle was cleared, not that none ever loaded — omitting the key in that case
 * silently kept the stale whitelist on the backend instead of clearing it.
 * @param items - The drafted media-library selection; a channel is the one typed `feed`.
 * @param settings - What the Settings step last emitted, or undefined when it never rendered.
 * @returns The request body.
 */
export function buildEditBlockPayload(
    items: UiThumbnailContent[],
    settings: PlaylistSettingsData | undefined,
): EditPlaylistContentDto {
    return {
        duration: Number(settings?.duration) || DEFAULT_CONTENT_DURATION,
        isFullscreen: settings?.setFullscreen ?? false,
        licenseIds: settings?.licenses ?? [],
        schedule: buildAssignContentsSchedule(settings?.schedule),
        blockName: settings?.block?.name.trim() ?? '',
        description: settings?.block?.description?.trim() ?? '',
        contents: buildContentEntries(items, settings),
    };
}

/**
 * @description Reduces a draft to what saving it would change — the picks' ids in play order and
 * the settings the way they are sent — so two drafts can be compared for edits, eg. to keep
 * Modify Block's Edit disabled until something differs from the block's saved state.
 * @remarks The Settings form re-emits what it was seeded with in its own fuller shape (a whole
 * Default Play schedule where the draft had none, times reformatted, …), so every field is
 * normalised here rather than compared raw. Nothing time-dependent is read: a custom schedule's
 * missing date stays `null` instead of falling back to "now" as the request body does.
 * @param draft - The draft to reduce.
 * @returns A string equal for two drafts that would save the same.
 */
export function buildDraftSignature(draft: Partial<AddContentData>): string {
    const items = draft.selectedContents?.selectedItems ?? [];
    const settings = draft.settings;

    return JSON.stringify({
        contents: items.map(
            (item) => `${item.type === 'feed' ? 'channel' : 'media'}:${item.contentId || item.id}`,
        ),
        duration: Number(settings?.duration) || DEFAULT_CONTENT_DURATION,
        isFullscreen: settings?.setFullscreen ?? false,
        licenses: [...(settings?.licenses ?? [])].sort(),
        blockName: settings?.block?.name?.trim() ?? '',
        description: settings?.block?.description?.trim() ?? '',
        blockDuration: Number(settings?.block?.duration) || 0,
        schedule: buildScheduleSignature(settings?.schedule),
    });
}

/**
 * @description The part of a Schedule tab value that saving it would send, see
 * {@link buildDraftSignature}.
 * @param schedule - The Schedule tab's value.
 * @returns Its mode, plus the play window for a custom schedule.
 */
function buildScheduleSignature(schedule: PlaylistSettingsData['schedule']): unknown {
    const type = schedule?.type ?? 'default';
    if (!schedule || type !== 'custom') return { type };

    const { dateRange, playTime, daysToPlay } = schedule;
    const toHourMinute = (time: string | null): string | null =>
        time ? PlaylistSettingsContentComponent.formatTime(time, time).slice(0, 5) : null;

    return {
        type,
        start: toIsoDate(dateRange.start),
        end: toIsoDate(dateRange.end),
        playTime: playTime.is24hours
            ? '24h'
            : [toHourMinute(playTime.start), toHourMinute(playTime.end)],
        days: daysToPlay.selectedDays.length === 7 ? 'all' : [...daysToPlay.selectedDays].sort(),
        alternateWeeks: schedule.alternateWeeks ?? false,
        repeat: schedule.repeat ?? null,
        contentScheduleId: schedule.contentScheduleId ?? null,
    };
}

/**
 * @description A date range bound as an ISO string, so a `Date` and its string compare equal.
 * @param value - The bound, as the Schedule tab holds it.
 * @returns The ISO string, the raw value when it isn't a date, or null when unset.
 */
function toIsoDate(value: unknown): string | null {
    if (value === null || value === undefined || value === '') return null;

    const time = new Date(value as string | number | Date).getTime();
    return Number.isNaN(time) ? String(value) : new Date(time).toISOString();
}

/**
 * @description Maps the drafted picks onto the API's content entries. Media plays for the
 * Settings duration, except a video, which keeps its own length; a channel plays for the block's
 * own duration; a widget feed pick is sent as a `widget` entry with the Settings duration.
 * @param items - The drafted media-library selection; a channel is the one typed `feed`.
 * @param settings - What the Settings step last emitted, or undefined when it never rendered.
 * @returns The entries, in the picks' order.
 */
function buildContentEntries(
    items: UiThumbnailContent[],
    settings: PlaylistSettingsData | undefined,
): AssignPlaylistContentItemDto[] {
    const mediaDuration = Number(settings?.duration) || DEFAULT_CONTENT_DURATION;
    const channelDuration = Number(settings?.block?.duration) || mediaDuration;

    return items.map((item): AssignPlaylistContentItemDto => {
        const widgetFeedId = item.metadata?.[WIDGET_FEED_ID_KEY];
        if (typeof widgetFeedId === 'string') {
            return { id: widgetFeedId, contentType: 'widget', duration: mediaDuration };
        }
        return item.type === 'feed'
            ? { id: item.contentId || item.id, contentType: 'channel', duration: channelDuration }
            : {
                  id: item.contentId || item.id,
                  contentType: 'media',
                  duration:
                      getContentType(item.type) === 'video'
                          ? Number(item.duration) || mediaDuration
                          : mediaDuration,
              };
    });
}

/** 24-hour `HH:mm` or `HH:mm:ss`, the time formats the schedule API accepts */
const SCHEDULE_TIME_PATTERN: RegExp = /^([01]\d|2[0-3]):[0-5]\d(:[0-5]\d)?$/;

/**
 * @description Checks a custom schedule before it is sent, so a schedule the API would refuse
 * ("A valid custom schedule is required") is caught with a message saying what to fix. Default
 * Play and Do Not Play carry no play window and always pass.
 * @param schedule - The schedule as the request would send it.
 * @returns What is wrong with it, or null when it is valid.
 * @example
 * getScheduleError({ isCustomSchedule: true, daysOfWeek: [], ... }); // 'Pick at least one day…'
 */
export function getScheduleError(
    schedule: AssignPlaylistContentScheduleDto | undefined,
): string | null {
    if (!schedule?.isCustomSchedule || schedule.doNotPlay) return null;

    const start = new Date(schedule.startDatetime ?? '');
    const end = new Date(schedule.endDatetime ?? '');
    if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) {
        return 'Pick a start and an end date for the custom schedule.';
    }
    if (end < start) return 'The custom schedule must end on or after its start date.';

    const times = [schedule.startTime, schedule.endTime];
    if (times.some((time) => !time || !SCHEDULE_TIME_PATTERN.test(time))) {
        return 'Pick a valid start and end play time for the custom schedule.';
    }

    const days = schedule.daysOfWeek ?? [];
    if (!days.length || days.some((day) => !Number.isInteger(day) || day < 0 || day > 6)) {
        return 'Pick at least one day for the custom schedule to play on.';
    }

    return null;
}

/**
 * @description Reads the reason the API gave for refusing a request — its `errors` list or its
 * `message` — so an error modal can show it instead of a generic line.
 * @param err - What the request failed with.
 * @returns The API's reason, or null when it gave none.
 * @example
 * getApiErrorMessage(new HttpErrorResponse({ error: { errors: ['Bad'] } })); // 'Bad'
 */
export function getApiErrorMessage(err: unknown): string | null {
    if (!(err instanceof HttpErrorResponse)) return null;

    const body: unknown = err.error;
    if (typeof body !== 'object' || body === null) return null;

    if ('errors' in body && Array.isArray(body.errors)) {
        const messages = body.errors.filter(
            (message): message is string => typeof message === 'string' && message.trim() !== '',
        );
        if (messages.length) return messages.join(' ');
    }

    if ('message' in body && typeof body.message === 'string' && body.message.trim()) {
        return body.message;
    }

    return null;
}

/**
 * @description Maps the Settings step's Schedule tab onto the API's schedule shape. Only Custom
 * Schedule sends a play window; Default Play and Do Not Play send just their flags.
 * @param schedule - The Schedule tab's last emitted value.
 * @returns The request's `schedule`.
 */
function buildAssignContentsSchedule(
    schedule: PlaylistSettingsData['schedule'],
): AssignPlaylistContentScheduleDto {
    const type = schedule?.type ?? 'default';
    if (!schedule || type !== 'custom') {
        return { isCustomSchedule: false, doNotPlay: type === 'do-not-play' };
    }

    const defaults = PlaylistSettingsContentComponent.DEFAULT_VALUES;
    const { dateRange, playTime, daysToPlay } = schedule;
    const toHourMinute = (time: string | null, fallback: string): string =>
        PlaylistSettingsContentComponent.formatTime(time, fallback).slice(0, 5);

    return {
        isCustomSchedule: true,
        doNotPlay: false,
        startDatetime: dateRange.start
            ? new Date(dateRange.start).toISOString()
            : PlaylistSettingsContentComponent.defaultStartDatetime,
        endDatetime: dateRange.end
            ? new Date(dateRange.end).toISOString()
            : PlaylistSettingsContentComponent.defaultEndDatetime,
        startTime: playTime.is24hours
            ? defaults.START_TIME.slice(0, 5)
            : toHourMinute(playTime.start, defaults.START_TIME),
        endTime: playTime.is24hours
            ? defaults.END_TIME.slice(0, 5)
            : toHourMinute(playTime.end, defaults.END_TIME),
        daysOfWeek: daysToPlay.playAllDays
            ? defaults.DAYS_OF_WEEK
            : daysToPlay.selectedDays.map((day) => defaults.DAY_MAP[day]),
        alternateWeeks: schedule.alternateWeeks ?? false,
        ...(schedule.repeat ? { repeat: schedule.repeat } : {}),
        ...(schedule.contentScheduleId ? { contentScheduleId: schedule.contentScheduleId } : {}),
    };
}

/**
 * @description Maps a raw Channel Library content record to the shared thumbnail-grid shape.
 * @remarks A trimmed sibling of the Channel Library feature's own mapper — the `channel-library`
 * source doesn't track live conversion-socket updates, so a still-converting video's poster is
 * simply left blank rather than guessed.
 * @param content - The raw content record.
 * @returns The mapped UI item.
 */
export function mapChannelLibraryApiItemToUi(content: ChannelApiContent): UIChannelLibraryItem {
    const metadata = parseContentMetadata(content.metadata);
    const isVideo = getContentType(content.fileType) === 'video';

    let thumbnailUrl: string;
    if (!isVideo) {
        thumbnailUrl = content.thumbnail || content.url;
    } else if (content.isConverted) {
        thumbnailUrl =
            content.thumbnail || (content.url ? deriveVideoThumbnailUrl(content.url) : '');
    } else {
        thumbnailUrl = '';
    }

    return {
        id: content.contentId,
        title: content.title || content.fileName || '—',
        thumbnailUrl,
        mediaType: isVideo ? 'video' : 'image',
        duration: content.duration,
        isConverted: content.isConverted,
        isConvertingFailed: content.isConvertingFailed,
        uuid: metadata?.uuid,
        handleId: metadata?.upload?.handleId,
        url: content.url,
    };
}
