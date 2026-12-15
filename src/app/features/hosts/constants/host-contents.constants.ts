/** Feature Imports */
import { HostContentMediaFilterOption } from '@features/hosts/interface/host-contents.interface';

/** Tiles requested per page */
export const HOST_CONTENT_PAGE_SIZE: number = 20;

/** Height of a content tile, Figma 160.5px */
export const HOST_CONTENT_TILE_HEIGHT: string = '160px';

/** Base path of the Single Media Library page a tile opens */
export const HOST_CONTENT_DETAIL_BASE_PATH: string = '/media-library';

/** Fields the content search matches */
export const HOST_CONTENT_SEARCH_FIELDS: readonly string[] = ['title', 'fileName'];

/** Media-type options of the Filter by dropdown */
export const HOST_CONTENT_MEDIA_FILTERS: HostContentMediaFilterOption[] = [
    { label: 'All', value: 'all' },
    { label: 'Image', value: 'image' },
    { label: 'Video', value: 'video' },
];
