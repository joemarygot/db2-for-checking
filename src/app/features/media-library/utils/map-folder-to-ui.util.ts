import { ApiFolder } from '@core';
import { UiMediaFolder } from '../interfaces';

/**
 * Maps an API folder record into the shape the folders UI renders and round-trips into
 * rename/update requests.
 *
 * @param folder - The raw folder record.
 */
export function mapFolderToUi(folder: ApiFolder): UiMediaFolder {
    return {
        folderId: folder.folderId,
        name: folder.folderName,
        assignedHost: folder.hostLocation?.hostLocationName ?? folder.hostLocationId ?? undefined,
        assignedAdvertiser:
            folder.advertiser?.advertiserLocationName ?? folder.advertiserId ?? undefined,
        ownerId: folder.ownerId,
        hostLocationId: folder.hostLocationId ?? undefined,
        advertiserId: folder.advertiserId ?? undefined,
        dateCreated: folder.createdAt,
        dateModified: folder.updatedAt ?? undefined,
        contentCount: folder.contentCount,
    };
}
