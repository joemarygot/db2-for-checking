import { BaseQueryParams } from '@shared/interfaces';

/**
 * Query params for `GET /api/media-library`.
 *
 * @remarks `dealerId` is sent as a plain query param (`?dealerId=`), not inside `filters`.
 */
export interface MediaLibraryQueryParams extends BaseQueryParams {
    dealerId?: string;
    /** Whether contents already placed inside a folder are left out of the list */
    excludeFoldered?: boolean;
}

import { ApiGetAllResponse, ApiSingleResponse } from '../interfaces';

export interface ApiContent {
    contentId: string;
    title: string;
    ownerId: string;
    ownerName: string;
    description?: string;
    fileName: string;
    fileType: string;
    fileSize: number;
    duration: number;
    url: string;
    thumbnail?: string;
    isProtected: boolean;
    isConverted: boolean;
    isActive?: number;
    metadata: Record<string, unknown>;
    assignmentCount?: ApiContentAssignmentCount;
    createdAt?: string;
    updatedAt?: string;
    deletedAt?: string;
    createdBy?: string;
    updatedBy?: string;
    deletedBy?: string;
    /** Proposed: whether the content sits in Archives instead of the library. */
    isArchived?: boolean;
    /** Proposed: when the content was archived. */
    archivedAt?: string;
    /** Proposed: who archived the content. */
    archivedBy?: string;
    createdByClientType?: string;
    createdByName?: string;
    uuid?: string;
}

/** Number of records a media content item is assigned to, per assignment type */
export interface ApiContentAssignmentCount {
    playlist: number;
    host: number;
    screen: number;
    license: number;
}

/** Base stats interface */
export interface Stat {
    thisWeek: number;
    lastWeek: number;
    twoWeeksAgo: number;
    overall: number;
}

/** Content stats interface */
export interface ApiContentStats {
    totalContents: Stat;
    totalImages: Stat;
    totalVideos: Stat;
}

export interface AssetStatsMetric {
    thisWeek: number;
    lastWeek: number;
    overall: number;
}

export interface AssetStats {
    totalContents: AssetStatsMetric;
}

/** Suggested non-conflicting name response from the suggest-name endpoint */
export interface SuggestNameResponse {
    suggestedTitle: string;
    suggestedFileName: string;
}

/** Library whose `suggest-name` endpoint a name check runs against */
export type SuggestNameSource = 'media-library' | 'channel-library';

/** Folder that a media content item belongs to */
export interface ApiContentFolder {
    folderId: string;
    folderName: string;
    ownerId: string;
    hostLocationId: string;
    advertiserId: string;
    createdAt?: string;
    createdBy?: string;
    updatedAt?: string;
    updatedBy?: string;
    deletedAt?: string;
    deletedBy?: string;
}

/** Playlist a media content item sits in, with the business that owns it */
export interface ApiContentPlaylist {
    playlistName: string;
    businessName: string;
}

/** Per-host play report entry for a media content item */
export interface ApiContentReport {
    hostName: string;
    playlist: string;
    totalPlay: number;
    totalDuration: number;
    startDate: string | null;
    endDate: string | null;
}

/** Screen a media content item is currently playing on */
export interface ApiContentPlayingWhere {
    licenseAlias: string;
    hostName: string;
    screenName: string;
}

/** Route segment of a Playlist Reports tab's `GET /api/media-library/:id/<segment>/export` */
export type ContentReportExportSegment = 'reports' | 'playlists' | 'play-where';

/** Query for a Playlist Reports tab's list: paging, the search term and an optional reporting window */
export interface ContentReportQueryParams extends BaseQueryParams {
    /** Window start, `yyyy-MM-dd` */
    startDate?: string;
    /** Window end, `yyyy-MM-dd` */
    endDate?: string;
}

/** Query for a Playlist Reports tab's export: paging, the search term and the tab's reporting window, if it has one */
export interface ContentReportExportQueryParams extends BaseQueryParams {
    /** Window start, `yyyy-MM-dd`; sent only by tabs that filter by date */
    startDate?: string;
    /** Window end, `yyyy-MM-dd`; sent only by tabs that filter by date */
    endDate?: string;
    /** Name for the download */
    fileName?: string;
}

/** Type alias for all possible response types stored in the Media Library cache. */
export type MediaLibraryCacheType =
    ApiGetAllResponse<ApiContent> | ApiSingleResponse<ApiContentStats> | AssetStats;
