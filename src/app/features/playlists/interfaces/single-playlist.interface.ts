/** Local Imports */
import { PlaylistScreensQuery } from '@core';
import { SortOrder } from '@shared';

/** Layout the Screens tab renders */
export type ScreensTabViewMode = 'grid' | 'list';

/** Columns the Assigned Screens table can sort by */
export type PlaylistScreenSortField =
    'screenName' | 'dealer' | 'host' | 'licenseKey' | 'type' | 'template';

/** Active sort of the Assigned Screens table */
export interface PlaylistScreenSort {
    /** Column being sorted */
    field: PlaylistScreenSortField;
    /** Sort direction */
    order: SortOrder;
}

/** Request behind the Screens tab's hosts and screens resources */
export interface PlaylistScreensRequest {
    /** Playlist whose hosts or screens are fetched */
    playlistId: string;
    /** Page, limit, search and sort sent to the endpoint */
    query: PlaylistScreensQuery;
}

/** Result modal shown after Push Updates */
export interface PushUpdatesResultModal {
    /** Modal variant */
    type: 'success' | 'warning' | 'error';
    /** Modal title */
    title: string;
    /** Modal body */
    message: string;
}

/** Result modal shown once a Block delete or edit, or a bulk content removal, settles */
export interface ContentResultModal {
    /** Modal variant */
    type: 'success' | 'error';
    /** Modal title */
    title: string;
    /** Modal body */
    message: string;
    /** Label of the dismiss button, `Close` when not set */
    confirmText?: string;
}
