import { ApiHostLocation } from '@core';
import { UiThumbnailContent } from '@features/media-library/interfaces';
import { PlaylistDealerAssignment } from './playlist-dealer-assignment.interface';
import { PlaylistSettingsData } from './playlist-settings.interface';

export interface CreatePlaylistDraft {
    fillInformation: {
        playlistName: string;
        playlistDescription: string;
        assignToDealer: PlaylistDealerAssignment | string | null;
    };
    selectAssets: {
        selectedContents: UiThumbnailContent[];
        addedPlaylistContents: UiThumbnailContent[];
    };
    selectHosts: ApiHostLocation[];
    settings: PlaylistSettingsData | null;
}
