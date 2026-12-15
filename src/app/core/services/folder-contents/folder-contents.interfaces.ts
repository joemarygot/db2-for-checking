/**
 * Put all interfaces for folder contents service here
 */

/**
 * A content-to-folder link record.
 */
export interface ApiFolderContent {
    folderContentId: string;
    folderId: string;
    contentId: string;
    createdBy: string;
    createdAt: string;
}

/**
 * Body for `POST /api/folder-contents` — places an already-uploaded content into a folder.
 */
export interface CreateFolderContentDto {
    folderId: string;
    contentId: string;
    createdBy: string;
}

/**
 * Body for `POST /api/folders/:id/contents/bulk-assign` — places several contents into a folder.
 */
export interface BulkAssignFolderContentsDto {
    contentIds: string[];
}

/**
 * Body for `POST /api/folders/:id/contents/bulk-delete` — takes several contents out of a folder.
 */
export interface BulkDeleteFolderContentsDto {
    contentIds: string[];
}
