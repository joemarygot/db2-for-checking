/** Local Imports */
import type { ApiPlaylistContent } from '@core';

/** Feature Imports */
import type { UiPlaylistCard } from '@features/playlists/interfaces';

/**
 * Contents loaded so far for one of the license's playlists, as shown in the Playlist Content card.
 */
export interface UiLicensePlaylistBucket {
    /** Playlist the contents belong to. */
    playlistId: string;
    /** Cards loaded so far, in playlist order. */
    cards: UiPlaylistCard[];
    /** Playlist contents fetched so far. A Block counts as one, however many items it holds. */
    loaded: number;
    /** Last page fetched. */
    page: number;
    /** Playlist contents the playlist holds across every page, as reported by the API. */
    total: number;
    /** Whether the playlist has another page to fetch. */
    hasNextPage: boolean;
}

/** One page of a license playlist's contents, as the contents endpoint returned it. */
export interface UiLicensePlaylistPage {
    /** Playlist the page belongs to. */
    playlistId: string;
    /** Page number. */
    page: number;
    /** The playlist contents on this page, before they are mapped to cards. */
    contents: ApiPlaylistContent[];
    /** Playlist contents the playlist holds across every page, as reported by the API. */
    total: number;
    /** Whether the playlist has another page to fetch. */
    hasNextPage: boolean;
}
