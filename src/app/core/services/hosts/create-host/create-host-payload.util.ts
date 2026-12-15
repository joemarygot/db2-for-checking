/** Shared Imports */
import { getContentType } from '@shared/utils';

/** Core Imports */
import { ApiContent } from '../../media-library/media-library.interface';
import {
    CreateHostDetailsDto,
    CreateHostDto,
    CreateHostLicenseDto,
    CreateHostScreenDto,
    CreateHostScreenZoneDto,
    CreateHostZoneContentDto,
} from '../hosts.interfaces';

/** Local Imports */
import {
    BUSINESS_HOURS_DAY_KEYS,
    DEFAULT_CONTENT_DURATION_SECONDS,
    LOCAL_PLAYLIST_ID_PREFIX,
} from './create-host.constants';
import {
    BusinessDayHours,
    CreateHostPayloadInput,
    ScreenSelectedContent,
} from './create-host.interfaces';

/**
 * Serializes the seven-day business-hours editor into the API's JSON string.
 *
 * @remarks
 * Only enabled days appear. A 24-hour day is emitted as `00:00`→`23:59`; days with
 * multiple windows emit their first one, since the API shape carries a single
 * open/close pair per day.
 *
 * @param days - The per-day hours configuration.
 * @returns A JSON string, e.g. `{"mon":{"open":"08:00","close":"17:00"}}`.
 */
export function toBusinessHoursJson(days: BusinessDayHours[]): string {
    const hours: Record<string, { open: string; close: string }> = {};

    for (const day of days) {
        if (!day.enabled) continue;
        const key = BUSINESS_HOURS_DAY_KEYS[day.day];
        if (!key) continue;
        const period = day.is24Hours ? { open: '00:00', close: '23:59' } : day.periods[0];
        if (!period) continue;
        hours[key] = { open: period.open, close: period.close };
    }

    return JSON.stringify(hours);
}

/**
 * Extracts the lower-cased file extension from a filename.
 *
 * @param filename - The file name, e.g. `IMG_9466.jpg`.
 * @returns The extension without the dot, or an empty string when there is none.
 */
function fileExtension(filename: string): string {
    const index = filename.lastIndexOf('.');
    return index > -1 ? filename.slice(index + 1).toLowerCase() : '';
}

/**
 * Normalizes a content duration to whole seconds.
 *
 * @remarks
 * Media rows carry fractional durations (`3.22757`), which an integer-typed API field
 * rejects. Rounds rather than truncating so a sub-second clip doesn't become `0`.
 *
 * @param duration - The raw duration in seconds, if any.
 * @returns The duration as a non-negative integer.
 */
function toWholeSeconds(duration: number | undefined): number {
    return duration ? Math.max(0, Math.round(duration)) : 0;
}

/**
 * @private
 * @description Resolves the play duration submitted for a zone content.
 * @param duration - The content's stored duration in seconds, if any
 * @param isVideo - Whether the content is a video, which keeps its own length
 * @returns The whole-second duration, or {@link DEFAULT_CONTENT_DURATION_SECONDS} for a non-video stored at `0`
 */
function toPlayDuration(duration: number | undefined, isVideo: boolean): number {
    const seconds = toWholeSeconds(duration);
    if (seconds || isVideo) return seconds;
    return DEFAULT_CONTENT_DURATION_SECONDS;
}

/**
 * Converts a local `YYYY-MM-DD` installation date into the API's UTC timestamp.
 *
 * @param installDate - The stored local date string.
 * @returns An ISO timestamp at UTC midnight, or an empty string when unscheduled.
 */
function toInstallTimestamp(installDate: string): string {
    return installDate ? `${installDate}T00:00:00.000Z` : '';
}

/**
 * @public
 * @description Maps a media-library content chosen in the Add Content modal into a `media` zone content entry.
 * @param content - The selected media-library content held in wizard state
 * @param sequence - 1-based position of the content within its zone's playlist
 * @returns The zone content payload entry
 */
export function toZoneContentDto(
    content: ScreenSelectedContent,
    sequence: number,
): CreateHostZoneContentDto {
    const filename = content.fileName ?? content.title;
    return {
        contentId: content.id,
        contentTitle: content.title,
        contentType: 'media',
        dateCreated: content.createdAt ?? '',
        createdBy: content.createdBy ?? '',
        src: content.src,
        thumbnail: content.thumbnail,
        filename,
        fileType: fileExtension(filename),
        duration: toPlayDuration(content.durationSeconds, content.type.toUpperCase() === 'VIDEO'),
        originalDateCreated: content.originalDateCreated ?? content.createdAt ?? '',
        sequence,
    };
}

/**
 * Merges a zone's content lists in order, renumbering `sequence` across the result.
 *
 * @remarks
 * Repeats are kept: a playlist may show the same content more than once, matching the
 * single-playlist add-content flow, which posts its selection as-is and lets the server
 * mint a `playlistContentId` per assignment. Only entries with no content id are dropped.
 *
 * @param lists - Content lists in the order they should appear.
 * @returns The 1-based sequenced list.
 */
export function mergeZoneContents(
    ...lists: CreateHostZoneContentDto[][]
): CreateHostZoneContentDto[] {
    return lists
        .flat()
        .filter((content) => !!content.contentId)
        .map((content, index) => ({ ...content, sequence: index + 1 }));
}

/**
 * @public
 * @description Maps a freshly uploaded media-library content into a `media` zone content entry.
 * @param content - The content row returned by `POST /api/contents`
 * @param sequence - 1-based position of the content within its zone's playlist
 * @returns The zone content payload entry
 */
export function toUploadedZoneContentDto(
    content: ApiContent,
    sequence: number,
): CreateHostZoneContentDto {
    const isVideo = getContentType(content.fileType) === 'video';
    return {
        contentId: content.contentId,
        contentTitle: content.title,
        contentType: 'media',
        dateCreated: content.createdAt ?? '',
        createdBy: content.createdBy ?? '',
        src: content.url,
        thumbnail: content.thumbnail ?? content.url,
        filename: content.fileName,
        fileType: fileExtension(content.fileName) || content.fileType,
        duration: toPlayDuration(content.duration, isVideo),
        originalDateCreated: content.createdAt ?? '',
        sequence,
    };
}

/**
 * Builds the `host` block from the Step 1 draft and its search-derived fields.
 *
 * @param input - The assembled wizard state.
 * @returns The host block of the create-host payload.
 */
function buildHost(input: CreateHostPayloadInput): CreateHostDetailsDto {
    const details = input.hostDetails;
    const googlePlaceId = input.searchHostPlace?.id ?? '';
    return {
        ownerId: details.dealerId,
        businessName: details.businessName,
        latitude: details.latitude,
        longitude: details.longitude,
        address: details.address,
        city: details.city,
        state: details.state,
        region: details.region,
        postalCode: details.postalCode,
        generalCategory: details.generalCategory,
        category: details.category,
        timezone: details.timezone,
        businessHours: toBusinessHoursJson(details.businessHours),
        // Always sent, empty string included — unlike the optional key below.
        contactPerson: details.contactPerson,
        contactNumber: details.contactNumber,
        logo: input.logo,
        ...(googlePlaceId ? { googlePlaceId } : {}),
    };
}

/**
 * Builds the `licenses` block: the licenses checked in Step 1, joined with their
 * Step 3 installation dates.
 *
 * @param input - The assembled wizard state.
 * @returns The license entries of the create-host payload.
 */
function buildLicenses(input: CreateHostPayloadInput): CreateHostLicenseDto[] {
    const entryByLicenseId = new Map(
        input.installationDates.map((entry) => [entry.licenseId, entry]),
    );

    return input.hostDetails.numberOfLicense
        .filter((license) => input.selectedLicenseIds.has(license.licenseId))
        .map((license) => {
            const entry = entryByLicenseId.get(license.licenseId);
            return {
                licenseId: license.licenseId,
                alias: license.name,
                installDate: toInstallTimestamp(entry?.installDate ?? ''),
                bgColor: entry?.bgColor ?? '',
                isGenerated: !!license.isGenerated,
            };
        });
}

/**
 * Builds the `screen` block, resolving each zone's template id, playlist and contents.
 *
 * @remarks
 * A zone assigned an inline-created playlist carries the local prefix on its id; that
 * playlist doesn't exist yet, so `playlistId` is sent as `null` and the backend creates
 * it from the accompanying name and description.
 *
 * @param input - The assembled wizard state.
 * @returns The screen block of the create-host payload.
 */
function buildScreen(input: CreateHostPayloadInput): CreateHostScreenDto {
    const screen = input.screenDetails;
    const zoneIdByName = new Map(
        screen.templateZones.map((zone) => [zone.name, zone.templateZoneId]),
    );

    const zones: CreateHostScreenZoneDto[] = screen.zonePlaylists.map((zone) => {
        const isCreated = zone.playlistId.startsWith(LOCAL_PLAYLIST_ID_PREFIX);
        const created = isCreated ? input.createdPlaylists[zone.playlistId] : undefined;
        const contents = input.zoneContents[zone.zoneName] ?? [];
        return {
            templateZoneId: zoneIdByName.get(zone.zoneName) ?? '',
            playlistId: isCreated ? null : zone.playlistId,
            playlistName: zone.playlistName,
            playlistDescription: created?.description ?? '',
            // A zone with nothing to add drops the key rather than sending an empty array.
            ...(contents.length ? { contents } : {}),
        };
    });

    return {
        screenName: screen.screenName,
        description: screen.description,
        // Already the raw `name` from `/api/screen-types` — sent verbatim, not normalized.
        screenType: screen.screenType,
        templateId: screen.templateId,
        zones,
    };
}

/**
 * Assembles the full `POST /api/hosts` payload from the wizard's four steps.
 *
 * @param input - Every wizard slice, with zone contents already resolved.
 * @returns The request body for {@link HostsService.createHost}.
 */
export function buildCreateHostPayload(input: CreateHostPayloadInput): CreateHostDto {
    return {
        host: buildHost(input),
        licenses: buildLicenses(input),
        screen: buildScreen(input),
    };
}
