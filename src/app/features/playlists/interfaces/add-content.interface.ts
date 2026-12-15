import { UiThumbnailContent } from '@features/media-library/interfaces';
import { PlaylistSettingsData } from './playlist-settings.interface';

export interface AddContentData {
    selectedContents: {
        selectedItems: UiThumbnailContent[];
        /**
         * Id of the picker tab the picks were made on, when the picker has tabs. A picker opened on
         * a draft carrying it opens on that tab with the picks selected — how Configure Slot reopens
         * on whatever filled the slot.
         */
        tabId?: number;
    };
    /** Everything the Settings step's form last emitted */
    settings: PlaylistSettingsData;
}
