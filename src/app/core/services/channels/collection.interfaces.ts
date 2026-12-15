/** Local Imports */
import { ApiMeta } from '../interfaces';
import { ApiChannelDetail } from './channel.interfaces';

/** A channel reference carried in a collection create/reorder payload. */
export interface CollectionChannelRequest {
    channelId: string;
    sequenceOrder: number;
    duration: number;
}

/** A channel's new 1-based slot in a collection channel reorder payload. */
export interface CollectionChannelOrder {
    /** Id of the moved channel */
    channelId: string;
    /** New 1-based position within the collection */
    order: number;
}

/** Payload for reordering the channels within a collection. */
export interface ReorderCollectionChannelsRequest {
    /** Only the channels the user moved, each with its new slot */
    channels: CollectionChannelOrder[];
}

/** Payload for creating a collection. */
export interface CreateCollectionRequest {
    collectionName: string;
    position: number;
    isVisible: boolean;
    createdBy: string;
    channels: CollectionChannelRequest[];
}

/**
 * Payload for updating a collection.
 *
 * @remarks
 * Partial by design — the collections tab patches `isVisible`, `isFeatured` and
 * `position` independently of each other.
 */
export interface UpdateCollectionRequest {
    collectionName?: string;
    position?: number;
    isVisible?: boolean;
    isFeatured?: boolean;
    isHero?: boolean;
}

/** A collection row as returned by the collections list endpoint. */
export interface CollectionResponse {
    collectionId: string;
    collectionName: string;
    position: number;
    isVisible: boolean;
    createdBy: string;
    createdAt?: string;
    updatedAt?: string;
    channels?: CollectionChannelRequest[];
}

/** Per-channel ordering metadata inside a collection. */
export interface CollectionChannelMeta {
    sequenceOrder: number;
}

/** A channel row inside a collection, paired with its ordering metadata. */
export interface CollectionChannelWrapper {
    channel: ApiChannelDetail;
    collectionMeta: CollectionChannelMeta;
}

/** A collection with its channels expanded. */
export interface CollectionDetails {
    collectionId: string;
    collectionName: string;
    position: number;
    isVisible: boolean;
    channels: CollectionChannelWrapper[];
    totalChannels: number;
    totalContents: number;
    createdAt: string;
    createdBy: string;
    /** Creator's display name, when the endpoint resolves it alongside `createdBy` */
    createdByName?: string;
    updatedAt: string;
    updatedBy: string;
    deletedAt: string | null;
    deletedBy: string;
}

/** Single-collection response envelope. */
export interface CollectionDetailsResponse {
    data: CollectionDetails;
    meta: ApiMeta;
}
