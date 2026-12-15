/** A channel tile in the Add Channels modal. */
export interface AddChannelOption {
    /** Channel id */
    id: string;
    /** Channel name */
    name: string;
    /** Cover image; empty when the channel has none */
    thumbnail: string;
}

/** Copy of the Add Channels modal's empty grid. */
export interface AddChannelsEmptyState {
    /** Heading under the animation */
    title: string;
    /** Hint on what to do next */
    description: string;
}
