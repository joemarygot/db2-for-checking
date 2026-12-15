/** Third Party Imports */
import { ThumbnailItem } from '@ntv360/component-pantry';

/** Shared Imports */
import { ChannelGallerySourceItem } from '@shared/components/channel-gallery/channel-gallery.utils';

/** Draft state for the Collection Information step. */
export interface CollectionInformationState {
    /** Name typed into the collection name field. */
    collectionName: string;
    /** Requested gallery position; `null` until the next free position is fetched. */
    position: number | null;
}

/** Draft state for the channel selection made inside the Collection Information step. */
export interface SelectChannelsState {
    /** Selected channels, held in the order they were picked. */
    selectedChannels: ThumbnailItem[];
    /** Ids of the selected channels, in the same order as {@link selectedChannels}. */
    selectedIds: string[];
    /** Last rendered page of gallery items, used to resolve selections hidden by a search. */
    cachedChannelItems: ChannelGallerySourceItem[];
}

/** Draft state for the Collection Preview step. */
export interface CollectionPreviewState {
    /** Whether the preview has finished its first load. */
    isPreviewReady: boolean;
}

/** Complete step state map for the collection creation flow. */
export interface CollectionCreationStepStateMap {
    /** Collection information state */
    collectionInformation: CollectionInformationState;
    /** Channel selection state */
    selectChannels: SelectChannelsState;
    /** Collection preview state */
    collectionPreview: CollectionPreviewState;
}

/** Flattened draft, shaped for building a create payload. */
export interface CollectionSubmissionPayload {
    /** Name typed into the collection name field. */
    collectionName: string;
    /** Requested gallery position, defaulted when the draft never resolved one. */
    position: number;
    /** Ids of the selected channels, in the order they were picked. */
    channelIds: string[];
}

/** Default values for the collection information step. */
export const DEFAULT_COLLECTION_INFORMATION_STATE: CollectionInformationState = {
    collectionName: '',
    position: null,
};

/** Default values for the channel selection step. */
export const DEFAULT_SELECT_CHANNELS_STATE: SelectChannelsState = {
    selectedChannels: [],
    selectedIds: [],
    cachedChannelItems: [],
};

/** Default values for the collection preview step. */
export const DEFAULT_COLLECTION_PREVIEW_STATE: CollectionPreviewState = {
    isPreviewReady: false,
};
