import { ChannelApiContent } from '@core';
import { ThumbnailItem } from '@ntv360/component-pantry';

/**
 * Snapshot of default (non-search) pagination taken when search mode begins.
 */
export interface PreSearchPaginationState {
    mediaItems: ThumbnailItem[];
    allMediaItems: ThumbnailItem[];
    serverTotalCount: number;
    currentPage: number;
}

/**
 * Loose meta shape returned by the channel-library list endpoint. The BFF has shipped several
 * pagination envelopes over time, so every known total-count location is accepted.
 */
export interface ContentListApiMeta {
    pagination?: { totalCount?: number };
    totalCount?: number;
    totalContent?: number;
    total?: number;
}

/** Loose list envelope returned by the channel-library list endpoint. */
export interface ContentListApiResponse<T> {
    data?: T[];
    contents?: T[];
    items?: T[];
    meta?: ContentListApiMeta;
    total?: number;
}

/**
 * Every list shape the channel-library endpoint has returned. `ContentListApiResponse` is a
 * superset of the BFF's current `ApiGetAllResponse`, so the looser historical envelopes stay
 * parseable without an older deployment blanking the gallery.
 */
export type ChannelLibraryContentsResponse =
    ContentListApiResponse<ChannelApiContent> | ChannelApiContent[];
