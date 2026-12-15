/**
 * A single content entry submitted as part of a channel payload.
 */
export interface ChannelContentSubmission {
    /** Content identifier being attached to the channel */
    contentId: string;

    /** Playback position within the channel, 0-indexed */
    sequenceOrder: number;

    /** Playback duration in seconds */
    duration: number;

    /** Source file type, when known */
    fileType?: string;
}

/**
 * Payload shape used when creating or replacing a channel and its contents.
 */
export interface ChannelSubmission {
    /** Display name */
    channelName: string;

    /** Long-form description */
    description: string;

    /** Selected genre ids */
    genreIds: string[];

    /** Absolute thumbnail URL */
    thumbnailUrl: string;

    /** Creator user id */
    createdBy: string;

    /** Ordered contents to attach to the channel */
    contents: ChannelContentSubmission[];
}
