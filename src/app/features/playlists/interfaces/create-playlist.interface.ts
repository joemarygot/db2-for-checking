/** Shape emitted when the user confirms playlist creation. */
export interface CreatePlaylistFormValue {
    /** The playlist name (required). */
    playlistName: string;

    /** The playlist description (optional). */
    playlistDescription: string;

    /** The dealer owner id this playlist is to be assigned to (required). */
    ownerId: string;

    /** Display name of the assigned dealer, for showing the new row without a refetch. */
    ownerName: string;
}
