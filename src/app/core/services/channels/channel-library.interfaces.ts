import { BaseQueryParams } from '@shared/interfaces';
import { QueryParams } from '@shared/utils/query-builder.util';

import { ApiGetAllResponse, ApiSingleResponse } from '../interfaces';

/** Query params of `GET /api/channel-library` */
export interface ChannelLibraryQueryParams extends BaseQueryParams {
    /** Leaves out contents already in this channel */
    excludeChannelId?: string;
}

/** Upload/conversion metadata attached to a content record. May arrive stringified. */
export interface ContentMetadata {
    uuid?: string;
    upload?: { provider?: string; handleId?: string };
    /** `true` on the hero channel's contents shown in the hero row; absent otherwise */
    isVisible?: boolean;
    /** Any other keys the API stores — kept as-is when the record is patched */
    [key: string]: unknown;
}

/** Raw content record returned by the channel library BFF. */
export interface ChannelApiContent {
    contentId: string;
    title: string;
    ownerId?: string;
    ownerName?: string;
    fileName: string;
    fileType: string;
    fileSize: number;
    url: string;
    thumbnail?: string;
    duration?: number;
    isConverted: boolean;
    /** True when the video's conversion permanently failed */
    isConvertingFailed?: boolean;
    uuid?: string;
    /** Conversion/upload metadata — object from the API, but tolerate a JSON string */
    metadata?: ContentMetadata | string;
    /** Free-text description */
    description?: string;
    /** Whether the content is protected from edits and deletion */
    isProtected?: boolean;
    /** Whether the content was uploaded for channel use */
    isChannel?: boolean;
    /** Hero visibility, when the API flattens it out of `metadata` */
    isVisible?: boolean;
    /** Id of the user who created the content */
    createdBy?: string;
    /** Display name of the user who created the content (Proposed) */
    createdByName?: string;
    /** Id of the user who last updated the content */
    updatedBy?: string;
    createdAt: string;
}

/**
 * Full content record sent by `PATCH /api/contents/:id` — the endpoint replaces the record, so
 * every field the content has is resent, with `metadata` as a JSON string.
 */
export interface ContentRecordPatch {
    /** Display title */
    title: string;
    /** Stored file name, with extension */
    fileName: string;
    /** MIME type, e.g. `video/mp4` */
    fileType: string;
    /** CDN URL of the file */
    url: string;
    /** CDN URL of the poster image */
    thumbnail?: string;
    /** Play time in seconds */
    duration?: number;
    /** Stringified {@link ContentMetadata} */
    metadata: string;
    /** Free-text description */
    description?: string;
    /** Id of the dealer that owns the content */
    ownerId?: string;
    /** Whether the content is protected from edits and deletion */
    isProtected?: boolean;
    /** Whether video conversion has finished */
    isConverted?: boolean;
    /** Whether the content was uploaded for channel use */
    isChannel?: boolean;
    /** Id of the user who created the content */
    createdBy?: string;
    /** Id of the user who last updated the content */
    updatedBy?: string;
    /** File size in bytes */
    fileSize?: number;
}

/** Week-over-week count breakdown for a single content-library metric. */
export interface WeekStat {
    overall: number;
    thisWeek: number;
    lastWeek: number;
    twoWeeksAgo: number;
}

/** Header stat counts (Contents / Videos / Images), each with a weekly trend. */
export interface ApiContentsStats {
    totalContents: WeekStat;
    totalVideos: WeekStat;
    totalImages: WeekStat;
}

/** Payload for creating a content record after a successful Filestack upload. */
export interface CreateContentDto {
    title: string;
    description?: string;
    fileName: string;
    fileType: string;
    fileSize: number;
    url?: string;
    thumbnail?: string;
    duration?: number;
    isProtected?: boolean;
    isConverted?: boolean;
    isChannel?: boolean;
    /** Stringified JSON: `{ uuid?, upload: { provider, handleId }, resolution?, isFourK? }` */
    metadata?: string;
    ownerId?: string;
    createdBy?: string;
}

/** Payload for renaming/updating a content record. */
export interface UpdateContentDto {
    title?: string;
    fileName?: string;
}

/** Id/title/duration summary of a channel's shortest or longest content. */
export interface ApiContentChannelContentDetails {
    contentId: string;
    title: string;
    duration: number;
}

/** Display metadata attached to a channel record. */
export interface ApiContentChannelMetadata {
    icon?: string;
    language?: string;
    priority?: number;
}

/** A channel that uses a given content, as returned by `GET /api/channel-library/{id}/channels`. */
export interface ApiContentChannel {
    channelId: string;
    channelName: string;
    description?: string;
    genreIds?: string[];
    /** Joined genre labels, e.g. `'Documentary'` */
    genreNames?: string;
    /** Total runtime in seconds */
    duration?: number;
    totalContents?: number;
    /** Shortest content duration in seconds */
    shortestContent?: number;
    shortestContentDetails?: ApiContentChannelContentDetails;
    /** Longest content duration in seconds */
    longestContent?: number;
    longestContentDetails?: ApiContentChannelContentDetails;
    /** Suggested minimum play time in seconds */
    suggestedMinimumPlayTime?: number;
    thumbnailUrl?: string;
    isHero?: boolean;
    metadata?: ApiContentChannelMetadata;
    createdAt: string;
    createdBy: string;
    createdByName?: string;
    updatedAt?: string;
    updatedBy?: string;
    deletedAt?: string | null;
    deletedBy?: string | null;
}

/** Channel-library report request parameter */
export interface ChannelContentReportParams extends QueryParams {
    /** First day of the report period, `YYYY-MM-DD` */
    startDate: string;
    /** Last day of the report period, `YYYY-MM-DD`; not earlier than `startDate` */
    endDate: string;
}

/** Channel-library report download request: the report's window and search, plus the file name */
export interface ChannelContentReportExportParams extends ChannelContentReportParams {
    /** Name for the download */
    fileName?: string;
}

/** A channel, playlist and block combination where a content plays */
export interface ApiChannelContentReport {
    /** The name of the channel */
    channelName: string;
    /** The name of the playlist the content plays in */
    playlistName: string;
    /** The name of the block, inside that playlist, that holds the channel */
    blockName: string;
    /** Total number of times the content played in this combination within the date range */
    totalPlay: number;
    /** `YYYY-MM-DD` */
    startDate: string;
    /** `YYYY-MM-DD` */
    endDate: string;
}

/** Type alias for all possible response types stored in the Channel Library cache. */
export type ChannelLibraryCacheType =
    | ApiGetAllResponse<ChannelApiContent>
    | ApiSingleResponse<ChannelApiContent>
    | ChannelApiContent
    | ApiSingleResponse<ApiContentsStats>
    | ApiContentChannel[];
