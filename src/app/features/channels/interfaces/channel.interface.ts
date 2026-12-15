/** Core Imports */
import {
    ApiGetAllResponse,
    ApiMeta,
    ApiPagination,
} from '@core/services/interfaces/pagination.interface';

/**
 * A channel row as returned by the channels list endpoint.
 *
 * @remarks
 * `genreIds` arrives as a comma-joined string on the list endpoint, not an array.
 * The detail endpoint returns `genreIds` as a string array — see `ChannelDetail`.
 */
export interface Channel {
    /** Unique channel identifier */
    channelId: string;

    /** Display name */
    channelName: string;

    /** Long-form description */
    description: string;

    /** Comma-joined genre ids as sent by the list endpoint */
    genreIds: string;

    /** Absolute thumbnail URL, or a default-thumbnail path */
    thumbnailUrl: string;

    /** Free-form metadata bag; `null` when the channel has none */
    metadata: Record<string, unknown> | null;

    /** Total runtime of the channel's contents */
    duration?: string;

    /** ISO date string */
    createdAt: string;

    /** Creator user id */
    createdBy: string;

    /** Display name of the user who created the channel (Proposed) */
    createdByName?: string;

    /** ISO date string */
    updatedAt: string;

    /** Last editor user id */
    updatedBy: string;

    /** ISO date string, or `null` while the channel is active */
    deletedAt: string | null;

    /** Deleter user id */
    deletedBy: string;

    /** Number of contents in the channel, when the API provides it */
    totalContents?: number;
}

/**
 * Response envelope for the channels list endpoint.
 *
 * @remarks
 * Structurally identical to this repo's `ApiGetAllResponse<Channel>`; aliased rather
 * than redeclared so the channels feature and the rest of the app share one shape.
 */
export type ChannelListResponse = ApiGetAllResponse<Channel>;

/** Meta block on a channels list response. */
export type ResponseMeta = ApiMeta;

/**
 * Pagination block driving every "load more" on the channels page.
 *
 * @remarks
 * Alias of `ApiPagination` — the field names already match the channels API.
 */
export type Pagination = ApiPagination;
