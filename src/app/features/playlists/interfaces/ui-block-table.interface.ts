/** A playlist a Blocks tab row links to, rendered as one clickable name in the Playlist cell */
export interface UiBlockPlaylistLink {
    /** Playlist id, the Single Playlist Page's route param */
    id: string;
    /** Playlist name shown in the cell */
    name: string;
}

/** Row shape rendered by the Blocks tab table (see `BlocksTabComponent`). */
export interface UiBlockTable {
    /** Block id */
    id: string;
    /** Block name shown in the Block Name cell */
    blockName: string;
    /** Comma-joined playlist names, or `'—'` when the block is on no playlist */
    playlistName: string;
    /** Playlists the block is assigned to, each linking to its Single Playlist Page */
    playlists: UiBlockPlaylistLink[];
    /** Owning dealer's full name, or `'—'` when unassigned */
    assignedTo: string;
    /** Owning dealer's user id, the Single Dealer Page's route param; null when unassigned */
    dealerId: string | null;
    /** Number of active content entries in the block */
    totalContent: number;
    /** Block playback length, formatted for display (e.g. `6:40`, `1:17:36`) */
    totalDuration: string;
}
