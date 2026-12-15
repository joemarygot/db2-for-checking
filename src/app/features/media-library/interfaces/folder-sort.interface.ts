/** A name order listed under Name in the All Folders Sort by popup */
export interface FolderNameSortOption {
    /** Order sent to the API as `sortOrder` */
    direction: 'asc' | 'desc';

    /** Row label in the popup */
    label: string;
}

/** An asset-count bracket listed under Asset Count in the All Folders Sort by popup */
export interface FolderAssetCountRange {
    /** Stable key, used in the popup's node ids */
    id: string;

    /** Row label in the popup */
    label: string;

    /** Lowest `contentCount` included */
    min: number;

    /** Highest `contentCount` included, or `null` for no upper bound */
    max: number | null;
}
