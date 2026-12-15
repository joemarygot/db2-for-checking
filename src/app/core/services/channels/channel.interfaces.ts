/** Shared Imports */
import { QueryParams } from '@shared/utils/query-builder.util';

/** Local Imports */
import { ApiGetAllResponse, ApiMeta, ApiSingleResponse } from '../interfaces';

/** A channel-content mapping row: one channel referencing one content item. */
export interface ApiChannelContent {
    channelId: string;
    channelName: string;
    contentId: string;
}

/** Type alias for all possible response types stored in the Channel cache. */
export type ChannelCacheType =
    | ApiGetAllResponse<ApiChannelContent>
    | ApiGetAllResponse<ApiChannelContentRow>
    | ChannelResponse;

/**
 * Query parameters accepted by the channels, collections and contents endpoints.
 *
 * @remarks
 * Extends the shared `QueryParams` with the two extras this API family needs:
 * a singular JSON `filter` object and a `userId` for dealer-scoped reads.
 */
export interface ChannelQueryParams extends QueryParams {
    /** Singular JSON filter object — e.g. `GET /contents?filter={"title":"x"}` */
    filter?: Record<string, unknown>;

    /** Dealer-scoped requests carry the authenticated user id */
    userId?: string;
}

/** A content item attached to a channel. */
export interface ApiChannelContentItem {
    contentId: string;
    title: string;
    ownerId: string;
    description: string;
    fileName: string;
    fileType: string;
    fileSize: string;
    url: string;
    thumbnail: string;
    duration: number;
    isProtected: boolean;
    isConverted: boolean;
    isChannel: boolean;
    createdAt: string;
    createdBy: string;
    updatedAt: string;
    updatedBy: string;
}

/** Wrapper row returned by the channel-detail endpoint for each attached content. */
export interface ApiChannelContentEntry {
    content: ApiChannelContentItem;
}

/**
 * A mapping row from `GET /api/channel-contents`.
 *
 * @remarks
 * The row is the channel↔content join, so the content itself may arrive nested under
 * `content` or flattened onto the row depending on the endpoint's `include` behaviour.
 * Both are optional here and the mapper reads whichever is present.
 */
/**
 * Per-channel playback settings for a content row.
 *
 * @remarks This is where a content's *in-channel* duration lives — `content.duration` is the
 * asset's own duration and comes back as `0` for images and unprocessed uploads.
 */
export interface ApiChannelContentMeta {
    sequenceOrder?: number;
    duration?: number;
}

export interface ApiChannelContentRow {
    channelId?: string;
    channelName?: string;
    contentId: string;
    sequenceOrder?: number;
    duration?: number;
    /** Channel-scoped playback settings, including the duration shown in the UI */
    channelMeta?: ApiChannelContentMeta;
    /** Nested content payload, when the endpoint expands it */
    content?: ApiChannelContentItem;
    /** Flattened content fields, when the endpoint inlines them instead */
    title?: string;
    fileName?: string;
    fileType?: string;
    fileSize?: string | number;
    url?: string;
    thumbnail?: string;
    isConverted?: boolean;
    createdAt?: string;
    createdBy?: string;
}

/**
 * A channel as returned by the detail endpoint.
 *
 * @remarks
 * Differs from the list-endpoint `Channel` shape: `genreIds` is an array here and
 * the attached `contents` are included.
 */
export interface ApiChannelDetail {
    channelId: string;
    channelName: string;
    description: string;
    genreId?: string;
    genreIds?: string[];
    thumbnailUrl: string;
    metadata: Record<string, unknown> | null;
    contents: ApiChannelContentRow[];
    /** Total runtime of every content in the channel, in seconds */
    duration: number;
    channelDuration?: number;
    /** Number of contents in the channel */
    totalContents?: number;
    /** Total file size of every content in the channel, in bytes */
    totalSize?: number;
    /** Duration of the channel's shortest content, in seconds */
    shortestContent?: number;
    /** Duration of the channel's longest content, in seconds */
    longestContent?: number;
    /** Sum of the first 3 contents' durations, in seconds */
    suggestedMinimumPlayTime?: number;
    createdAt: string;
    createdBy: string;
    /** Display name of the user who created the channel (Proposed) */
    createdByName?: string;
    updatedAt: string;
    updatedBy: string;
    deletedAt: string | null;
    deletedBy: string;
}

/** Single-channel response envelope. */
export interface ChannelResponse {
    data: ApiChannelDetail;
}

/** A content entry submitted with a channel create/update payload. */
export interface ChannelContentRequest {
    contentId: string;
    sequenceOrder: number;
    duration: number;
    fileType?: string;
}

/** A content entry appended to an existing channel */
export interface AddChannelContentItem {
    /** Content id to append */
    contentId: string;
    /** In-channel duration, in seconds */
    duration: number;
}

/** Payload for `POST /api/channels/:channelId/contents` */
export interface AddChannelContentsRequest {
    /** Contents to append, in order */
    contents: AddChannelContentItem[];
}

/**
 * Payload for creating or updating a channel.
 *
 * @remarks
 * All fields are optional on update — the edit modal sends partial patches, and the
 * hero toggle sends `{ isHero }` alone.
 */
export interface CreateChannelRequest {
    channelName?: string;
    description?: string;
    genreIds?: string | string[];
    thumbnailUrl?: string;
    metadata?: string;
    createdBy?: string;
    contents?: ChannelContentRequest[];
    isHero?: boolean;
}

/** A genre-to-channel mapping row. */
export interface ChannelGenre {
    channelId: string;
    genreId: string;
    createdAt: string;
    createdBy: string;
    updatedAt: string;
    updatedBy: string;
    deletedAt: string | null;
    deletedBy: string;
}

/** Response envelope for genre lookups. */
export interface ChannelGenreResponse {
    data: ChannelGenre[];
    meta: ApiMeta;
}

/** Single-genre response envelope. */
export type ChannelGenreSingleResponse = ApiSingleResponse<ChannelGenre>;
/** A channel row as returned by the channel-gallery search endpoint. */
export interface ApiChannelSummary {
    channelId: string;
    channelName: string;
    description: string;
    thumbnailUrl: string;
    genreIds?: string[];
    duration?: number;
    totalContents?: number;
    createdAt: string;
    createdBy: string;
    /** Display name of the user who created the channel (Proposed) */
    createdByName?: string;
    updatedAt: string;
    deletedAt: string | null;
}

/**
 * A channel as consumed by the Create Collection flow's channel picker and preview.
 *
 * @remarks
 * Deliberately permissive: the picker reads rows from the gallery endpoint and the preview
 * reads them from the detail endpoint, and the two disagree on which fields they populate
 * (`duration` vs `channelDuration`, `genreId` vs `genreIds`, `thumbnail` vs `thumbnailUrl`).
 * Every field is optional so one type covers both without a mapper per call site.
 */
export interface ApiChannel {
    channelId: string;
    channelName: string;
    description?: string;
    /** Present on gallery rows; the detail endpoint uses `genreIds`. */
    genreId?: string;
    genreIds?: string[];
    /** Display-only genre labels; the gallery rows carry either the single or the joined form. */
    genreName?: string;
    genreNames?: string[];
    thumbnailUrl?: string;
    thumbnail?: string;
    createdAt?: string;
    createdBy?: string;
    updatedAt?: string;
    contents?: ApiChannelContentRow[];
    /** Total runtime in seconds. The gallery returns `duration`, the detail `channelDuration`. */
    duration?: number;
    channelDuration?: number;
    totalContents?: number;
    totalContent?: number;
    /** Total file size of every content, in bytes. Only the detail endpoint sends it. */
    totalSize?: number;
}

/** A license on a screen playing the channel — leaf of the Playing Where tree */
export interface ApiChannelPlayingWhereLicense {
    licenseId: string;
    /** Falls back to the license key when the license has no alias */
    licenseAlias: string;
}

/** A host location where a screen plays the block's parent playlist */
export interface ApiChannelPlayingWhereHost {
    hostId: string;
    hostName: string;
    licenses: ApiChannelPlayingWhereLicense[];
}

/** A block inside a playlist that contains the channel */
export interface ApiChannelPlayingWhereBlock {
    blockId: string;
    blockName: string;
    hosts: ApiChannelPlayingWhereHost[];
}

/** A playlist owned by the dealer that contains the channel */
export interface ApiChannelPlayingWherePlaylist {
    playlistId: string;
    playlistName: string;
    blocks: ApiChannelPlayingWhereBlock[];
}

/** One dealer root of `GET /api/channels/:id/playing-where` */
export interface ApiChannelPlayingWhereDealer {
    dealerId: string;
    dealerName: string;
    playlists: ApiChannelPlayingWherePlaylist[];
}
