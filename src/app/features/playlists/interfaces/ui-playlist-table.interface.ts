export interface UiPlaylistTable {
    id: string;
    playlistName: string;
    publishedDate: string;
    assignedTo: string;
    totalContent: number;
    assignedLicenses: string[];
    /** 'Assigned' when `assignedLicenses` is non-empty, 'Unassigned' otherwise. */
    status: 'Assigned' | 'Unassigned';
    /** Playlist description, used to seed the Playlist Edit Info modal (NTV-438). */
    description?: string;
}
