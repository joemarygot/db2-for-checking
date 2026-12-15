/**
 * Single media library content reports tab interface
 */
export interface Reports {
    id: string;
    hostName: string;
    playlist: string; // for now
    totalPlay: number;
    totalDuration: string;
    startDate: Date | string;
    endDate: Date | string;
}

/**
 * Single media library content In-Playlist tab interface
 */
export interface Playlist {
    playlistId: string;
    playlistName: string;
    businessName: string;
}

/**
 * Single media library content history tab interface
 */
export interface PlaylistHistory {
    id: string;
    playlistId: string;
    playlistName: string;
    businessName: string;
    logAction: string; // probably enum
    logUser: string; // object for sure
    logDate: Date | string;
}

/**
 * Single media library content Playing Where tab interface
 */
export interface PlayingWhere {
    id: string;
    licenseAlias: string;
    hostName: string;
    screenName: string;
}

/**
 * Union-type for all tabs
 */
export type PlaylistReports = Reports | Playlist | PlayingWhere | PlaylistHistory;
