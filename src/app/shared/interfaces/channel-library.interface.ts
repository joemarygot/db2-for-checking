/** Media type for a channel library content item */
export type ChannelLibraryMediaType = 'image' | 'video';

/** Background-upload state of a placeholder tile whose file has not become content yet */
export type ChannelLibraryUploadStatus = 'uploading' | 'failed';

/** UI gallery thumbnail item for the channel library */
export interface UIChannelLibraryItem {
    id: string;
    title: string;
    thumbnailUrl: string;
    mediaType: ChannelLibraryMediaType;
    duration?: number;
    isConverted?: boolean;
    /** True when the video's conversion permanently failed */
    isConvertingFailed?: boolean;
    /** Filestack conversion uuid, used to poll encoding progress */
    uuid?: string;
    /** Filestack file handle backing the conversion */
    handleId?: string;
    /** Source asset URL, used as a last-resort handle source */
    url?: string;
    /** Where the video's poster lives — the record's own thumbnail, shown once it exists */
    posterUrl?: string;
    /** Set only on a placeholder tile for a file still uploading in the background */
    uploadStatus?: ChannelLibraryUploadStatus;
}
