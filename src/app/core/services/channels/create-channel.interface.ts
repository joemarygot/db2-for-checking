import { ThumbnailItem } from '@ntv360/component-pantry';

/**
 * Interface for Channel Information step state
 */
export interface ChannelInformationState {
    /** Channel name */
    channelName: string;
    /** Genre name */
    genre: string;
    /** Genre IDs */
    genreIds: string[];
    /** Background color */
    bgColor: string;
    /** Text color */
    textColor: string;
    /** Channel description */
    description: string;
    /**
     * Thumbnail URL (preview or final). Carries the sentinel from
     * `getDefaultThumbnailPublicPath()` until the user picks an image of their own.
     */
    thumbnailUrl: string;
    /** Uploaded image name */
    uploadedImageName: string;
    /** Pending image file to be uploaded on channel creation */
    pendingImageFile: File | null;
    /** Blob URL for preview of pending image */
    pendingImageBlobUrl: string;
}

/**
 * Pending file awaiting upload on Submit (deferred from upload modal)
 */
export interface PendingUploadFile {
    /** File to upload */
    file: File;
    /** Temporary ID for file */
    tempId: string;
    /** Thumbnail item */
    item: ThumbnailItem;
}

/**
 * Toast state for background channel submission.
 */
export interface BackgroundUploadToastState {
    /** Unique id for this background upload */
    id: string;
    /** Channel name shown in toast */
    channelName: string;
    /** Progress 0-100 */
    progress: number;
}

/**
 * Interface for Select Content step state
 */
export interface SelectContentState {
    /** Selected items */
    selectedItems: ThumbnailItem[];
    /** Selected IDs */
    selectedIds: string[];
    /** Cached media items with selection state */
    cachedMediaItems: ThumbnailItem[];
    /** Files deferred from upload modal - uploaded on Submit */
    pendingUploadFiles: PendingUploadFile[];
}

/**
 * Interface for Channel Preview step state
 */
export interface ChannelPreviewState {
    // Add any preview-specific state if needed
    isPreviewReady: boolean;
}

/**
 * Complete step state map for the channel creation flow
 */
export interface ChannelCreationStepStateMap {
    /** Channel information state */
    channelInformation: ChannelInformationState;
    /** Select content state */
    selectContent: SelectContentState;
    /** Channel preview state */
    channelPreview: ChannelPreviewState;
}

/**
 * Default values for channel information state
 */
export const DEFAULT_CHANNEL_INFORMATION_STATE: ChannelInformationState = {
    /** Channel name */
    channelName: '',
    /** Genre name */
    genre: '',
    /** Genre IDs */
    genreIds: [],
    /** Background color */
    bgColor: '',
    /** Text color */
    textColor: '',
    /** Channel description */
    description: '',
    /** Thumbnail URL — placeholder; real default is set via {@link ChannelCreationStateService.buildChannelInformationDefaults} */
    thumbnailUrl: '',
    /** Uploaded image name */
    uploadedImageName: 'Default Thumbnail',
    /** Pending image file to be uploaded on channel creation */
    pendingImageFile: null,
    /** Blob URL for preview of pending image */
    pendingImageBlobUrl: '',
};

/**
 * Default values for select content state
 */
export const DEFAULT_SELECT_CONTENT_STATE: SelectContentState = {
    /** Selected items */
    selectedItems: [],
    /** Selected IDs */
    selectedIds: [],
    /** Cached media items with selection state */
    cachedMediaItems: [],
    /** Files deferred from upload modal - uploaded on Submit */
    pendingUploadFiles: [],
};

/**
 * Default values for channel preview state
 */
export const DEFAULT_CHANNEL_PREVIEW_STATE: ChannelPreviewState = {
    /** Whether the preview is ready */
    isPreviewReady: false,
};
