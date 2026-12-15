/** Wording of the delete confirmation for a channel. */
export interface ChannelDeleteCopy {
    /** Modal title. */
    title: string;
    /** Modal message. */
    message: string;
    /** Confirm button label. */
    confirmText: string;
}

/** Delete wording for roles that delete the channel itself. */
export const CHANNEL_DELETE_COPY: ChannelDeleteCopy = {
    title: 'Delete Channel?',
    message:
        'Are you sure you want to delete this channel? All of its content will be permanently removed.',
    confirmText: 'Delete',
};

/** Remove wording for Dealer and Dealer Admin, who only take the channel off their own Channel page. */
export const CHANNEL_REMOVE_COPY: ChannelDeleteCopy = {
    title: 'Remove Channel?',
    message:
        'This removes the channel from your Channel page. You can add it again from the Showcase.',
    confirmText: 'Remove',
};
