/** A folder's content, reduced to what a read-only preview card renders. */
export interface ContentPreviewItem {
    /** Content identifier */
    contentId: string;

    /** Display name — the title, falling back to the file name */
    name: string;

    /** Thumbnail URL, falling back to the content URL */
    thumbnail?: string;

    /** Drives the card's type tag */
    contentType: 'image' | 'video' | 'widget';
}
