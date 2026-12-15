/**
 * Put all interfaces for folders service here
 */

import { QueryParams } from '@shared/utils';

/**
 * Query params for `GET /api/folders`.
 *
 * @remarks `dealerId` is sent as a plain query param (`?dealerId=`), not inside `filters`.
 */
export interface FolderQueryParams extends QueryParams {
    dealerId?: string;
}

/**
 * Media library folder record.
 *
 * @remarks `hostLocation` and `advertiser` are optional expanded relations — present when
 * the API embeds them, absent when it only sends the raw ids. Display code should fall
 * back to the raw id when the expanded name is missing.
 */
export interface ApiFolder {
    folderId: string;
    folderName: string;
    ownerId: string;
    hostLocationId: string | null;
    advertiserId: string | null;
    createdBy: string;
    createdAt: string;
    updatedBy?: string | null;
    updatedAt?: string | null;
    contentCount?: number;
    /** Number of contents in the folder, as `GET /api/folders` reports it */
    itemCount?: number;
    hostLocation?: { hostLocationId: string; hostLocationName: string } | null;
    advertiser?: { advertiserLocationId: string; advertiserLocationName: string } | null;
}

/**
 * Body for `POST /api/folders`.
 *
 * @remarks `hostLocationId` and `advertiserId` are optional — a folder can be created
 * without assigning it to a host or advertiser.
 */
export interface CreateFolderDto {
    folderName: string;
    ownerId: string;
    hostLocationId?: string;
    advertiserId?: string;
    createdBy: string;
}

/**
 * Body for `PATCH /api/folders/:id`.
 *
 * @remarks `hostLocationId` and `advertiserId` are optional — omit them to leave the
 * folder's current assignment untouched.
 */
export interface UpdateFolderDto {
    folderName: string;
    ownerId: string;
    hostLocationId?: string;
    advertiserId?: string;
    updatedBy: string;
}
