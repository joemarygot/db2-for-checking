/** Third Party Imports */
import { ThumbnailItem } from '@ntv360/component-pantry';

/** Core Imports */
import { ChannelApiContent } from '@core';

/** Shared Imports */
import { getContentType, getThumbnailToShow } from '@shared/utils';

/**
 * Maps a host content record into a grid tile.
 *
 * @param content - Content record from the API
 * @returns The tile with thumbnail, media type and title
 */
export function mapHostContentToTile(content: ChannelApiContent): ThumbnailItem {
    const thumbnail = getThumbnailToShow(content);
    return {
        id: content.contentId,
        name: content.title || content.fileName,
        type: getContentType(content.fileType || content.fileName || ''),
        src: content.url,
        url: content.url,
        thumbnail,
    } as ThumbnailItem;
}
