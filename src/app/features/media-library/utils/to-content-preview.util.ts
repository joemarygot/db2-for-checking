import { ApiContent } from '@core/services/media-library/media-library.interface';
import { getContentType } from '@shared/utils';

import { ContentPreviewItem } from '../interfaces';

/**
 * Reduces an API content record to what a read-only preview card renders.
 *
 * @param item - The raw content record.
 * @returns The preview card's data.
 *
 * @remarks
 * Widgets are stored with `fileType: 'feeds'` (see `FILETYPE_MAP`), which `getContentType`
 * would otherwise report as an image, so they're checked first.
 */
export function toContentPreview(item: ApiContent): ContentPreviewItem {
    const isWidget = item.fileType?.toLowerCase() === 'feeds';

    return {
        contentId: item.contentId,
        name: item.title || item.fileName,
        thumbnail: item.thumbnail || item.url,
        contentType: isWidget
            ? 'widget'
            : getContentType(item.fileType) === 'video'
              ? 'video'
              : 'image',
    };
}
