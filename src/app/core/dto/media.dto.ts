/**
 * DTO for media library upload
 */
export interface MediaLibraryUploadDto {
    /** Required: But since media library upload does not have title input. It will be the same as the filename */
    title: string;
    /** The one who performs the upload */
    ownerId: string;

    fileName: string;
    fileType: string;
    fileSize: number;
    /** s3 content url */
    url: string;
    /** Dynamically generated thumbnail url for content of type videos */
    thumbnail?: string;
    /** Required: But since media library has no duration input. It will default to 0 */
    duration: number;
    isProtected: boolean;
    isConverted: boolean;
    /** The conversion UUID from Filestack for tracking video transcoding status */
    uuid?: string;
    /** Will always be false, since this is for media library contents NOT for channels */
    isChannel: boolean;
    metadata?: string;
    /** Object container to which dealer, host, and advertiser this content is assigned to */
    contentAssignments: {
        hostLocationId?: string;
        dealerId?: string;
        advertiserId?: string;
        metadata?: Record<string, unknown>;
        createdBy?: string;
    };
}
