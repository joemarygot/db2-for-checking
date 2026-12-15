/**
 * Folder entry rendered in the media library folders section.
 */
export interface UiMediaFolder {
    /** Unique folder identifier */
    folderId: string;

    /** Display name of the folder */
    name: string;

    /** Display name of the host the folder is assigned to */
    assignedHost?: string;

    /** Display name of the advertiser the folder is assigned to */
    assignedAdvertiser?: string;

    /** Dealer that owns the folder, round-tripped into rename/update requests */
    ownerId?: string;

    /** `hostLocationId` of the assigned host, round-tripped into rename/update requests */
    hostLocationId?: string;

    /** `advertiserId` of the assigned advertiser, round-tripped into rename/update requests */
    advertiserId?: string;

    /** ISO date string of when the folder was created */
    dateCreated?: string;

    /** ISO date string of when the folder was last modified */
    dateModified?: string;

    /** Number of media contents inside the folder */
    contentCount?: number;
}

/** A labelled field in the folder preview panel's details block. */
export interface FolderPreviewDetail {
    /** Field label. */
    label: string;

    /** Folder property the value is read from. */
    key: 'assignedHost' | 'assignedAdvertiser' | 'dateCreated' | 'dateModified';

    /** Whether the value is an ISO date to format. */
    isDate?: boolean;
}
