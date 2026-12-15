export type GalleryItemType = 'video' | 'image' | 'document'; // extendable

export interface GalleryItem {
    id: string;
    name: string;
    type: GalleryItemType;
    thumbnail: string;
    size: string;
    duration?: string;
    dateCreated: string;
    uploadedBy: string;
}
