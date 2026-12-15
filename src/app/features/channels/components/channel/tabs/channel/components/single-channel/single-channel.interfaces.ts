import { GenreObject } from '@features/channels/components/channel/channels-list/channels-list.interfaces';
import { UIChannelLibraryItem } from '@shared/interfaces';

/** Media-type filter option for the content grid's filter dropdown */
export type SingleChannelMediaTypeFilter = 'all' | 'image' | 'video';

/** A labelled genre tag rendered on the channel info card */
export interface ChannelGenreTag {
    label: string;
}

/** A labelled stat cell rendered in the channel info card grid (Created by / Date created / …) */
export interface ChannelInfoStat {
    label: string;
    value: string;
}

/** Channel-level detail shown in the header and the channel info card */
export interface SingleChannelDetail {
    id: string;
    name: string;
    description: string;
    genres: ChannelGenreTag[];
    /** Full genre objects (id + name) backing {@link genres} — needed to prefill the edit modal's genre picker, which matches on id */
    genreObjects: GenreObject[];
    /** Channel cover image, shown on the "Change Thumbnail" row */
    thumbnailUrl: string;
    /** Display name — resolved from {@link createdById} via `GET /users/:id` */
    createdBy: string;
    /** Raw creator id from the API, used for the user lookup */
    createdById: string;
    /** ISO date string — formatted in the template via `date` pipe */
    createdAt: string;
    durationLabel: string;
    sizeLabel: string;
}

/** A single channel content tile, extended with the fields the preview panel needs */
export interface SingleChannelContentItem extends UIChannelLibraryItem {
    /** Display name — resolved from {@link uploadedById} via `GET /users/:id` */
    uploadedBy: string;
    /** Raw uploader id from the API, used for the user lookup */
    uploadedById: string;
    /** ISO date string — formatted in the template via `date` pipe */
    createdAt: string;
    durationLabel: string;
    /** `hh:mm:ss` badge shown over the preview player — empty for images */
    durationTimecode: string;
    sizeLabel: string;
}
