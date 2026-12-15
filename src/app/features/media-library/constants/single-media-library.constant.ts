import { ErrorStateConfig } from '@ntv360/component-pantry';

import { ContentCount, ContentInfo } from '../interfaces';

/** Page the not-found state's Go Back button returns to. */
export const SINGLE_MEDIA_BACK_PATH: string = '/media-library';

/** Page the not-found state's Go Home button opens. */
export const SINGLE_MEDIA_HOME_PATH: string = '/dashboard';

/**
 * Copy for the fullscreen not-found state, passed through `[config]` so the title is not
 * overridden by the library's generic "Page Not Found" default.
 */
export const SINGLE_MEDIA_NOT_FOUND_STATE: ErrorStateConfig = {
    type: '404',
    title: 'Media Not Found',
    message: 'This media is no longer available. It may have been deleted.',
};

/**
 * Content Information fields, grouped two-per-row the way the card lays them out.
 */
export const CONTENT_INFO_FIELDS: ContentInfo[][] = [
    [
        { label: 'Filename', key: 'fileName' },
        { label: 'Filetype', key: 'fileType' },
    ],
    [
        { label: 'Uploaded by', key: 'ownerName', type: 'text' },
        { label: 'Date Uploaded', key: 'createdAt', type: 'date' },
    ],
];

/**
 * Usage counts rendered underneath the folder chips, grouped two-per-row.
 *
 * @remarks
 * The figures are read off the `assignmentCount` of the loaded content.
 */
export const CONTENT_INFO_COUNTS: ContentCount[][] = [
    [
        { label: 'License Count', key: 'license' },
        { label: 'Host Count', key: 'host' },
    ],
    [
        { label: 'Playlist Count', key: 'playlist' },
        { label: 'Screen Count', key: 'screen' },
    ],
];

/**
 * Number of folder chips shown before the remaining folders collapse behind the
 * "+N More" chip. Sent as the `limit` of every folders request, so the All Folders
 * popover pages in this many at a time as well.
 */
export const FOLDER_CHIP_LIMIT: number = 10;

/**
 * Characters of a folder name shown on its chip before it is cut off with `...`.
 */
export const FOLDER_NAME_CHAR_LIMIT: number = 10;

/**
 * Distance from the end of the All Folders list, in pixels, at which the next page loads.
 *
 * @remarks
 * One row of the list, so the page is asked for just before the last folder scrolls in.
 */
export const FOLDER_LIST_SCROLL_THRESHOLD_PX: number = 32;
