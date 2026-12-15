import { ApiContent } from '@core/services/media-library/media-library.interface';
import { ThumbnailItem } from '@ntv360/component-pantry';

export type UiThumbnailContent = ThumbnailItem &
    Omit<ApiContent, 'fileType'> & {
        createdAt: string;
        uuid?: string;
        /** The record's own poster URL, shown once it exists */
        posterUrl?: string;
    };
