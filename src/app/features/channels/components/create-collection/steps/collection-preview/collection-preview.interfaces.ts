import { ThumbnailItem } from '@ntv360/component-pantry';

/** Genre resolved for display, with the pill colors already defaulted. */
export interface GenreObject {
    /** Unique genre identifier */
    genreId: string;
    /** Human-readable genre name */
    genreName: string;
    /** Background color for the genre pill */
    bgColor: string;
    /** Text color for the genre pill */
    textColor: string;
}

/** Carousel item for the preview, widened for the pantry's info-tag fields. */
export type CollectionCarouselItem = ThumbnailItem & Record<string, unknown>;
