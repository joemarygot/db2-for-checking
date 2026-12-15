/**
 * Channel Preview Interfaces
 */

/**
 * Interface for genre information
 */
export interface GenreInfo {
    genreId?: string;
    id?: string;
    value?: string;
    genreName?: string;
    name?: string;
    label?: string;
    bgColor?: string;
    textColor?: string;
}

/**
 * Extended carousel item type (compatible with pantry CarouselItemInput)
 */
export interface ExtendedCarouselItem {
    id: string;
    name: string;
    type?: string;
    thumbnail?: string;
    url?: string;
    src?: string;
    size?: string;
    modified?: Date;
    icon?: string;
    metadata?: Record<string, unknown>;
    selected?: boolean;
    favorited?: boolean;
    customDuration?: number;
    durationRaw?: number | string;
    fileSize?: number | string;
    fileType?: string;
    imageUrl?: string;
    thumbnailUrl?: string;
    image?: string;
    duration?: string;
    uploadedBy?: string;
    uploadedAt?: string;
    [key: string]: unknown;
}
