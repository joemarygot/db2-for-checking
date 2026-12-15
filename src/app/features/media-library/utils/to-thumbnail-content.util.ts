import { ApiContent } from '@core/services/media-library/media-library.interface';
import { FileSizePipe } from '@shared/pipes';
import { getContentType, toMediaThumbnailUrl } from '@shared/utils';

import { UiThumbnailContent } from '../interfaces';

/**
 * Maps a raw content record into the shape the pantry thumbnail card renders.
 *
 * @param item - The raw content record.
 * @returns The thumbnail card's data.
 */
export function toThumbnailContent(item: ApiContent): UiThumbnailContent {
    const { fileType, ...rest } = item;
    return {
        ...rest,
        id: item.contentId,
        name: item.title ?? item.fileName,
        ownerName: item.ownerName,
        type: getContentType(fileType),
        src: item.url,
        thumbnail: toMediaThumbnailUrl(item.thumbnail ?? '') || undefined,
        posterUrl: item.thumbnail || undefined,
        isConverted: !!item.isConverted,
        size: new FileSizePipe().transform(item.fileSize),
        duration: item.duration ? Number(item.duration) : 0,
        modified: item.createdAt ? new Date(item.createdAt) : undefined,
        createdAt: item.createdAt,
    } as UiThumbnailContent;
}
