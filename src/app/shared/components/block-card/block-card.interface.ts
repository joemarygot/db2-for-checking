/** Colour presets of a Block: its border, its tint and the footer of a channel inside it. */
export type BlockCardColor = 'orange' | 'red' | 'green' | 'gray' | 'white';

/**
 * Which part of a Block a card draws. A Block too wide for what is left of its row is cut there and
 * carries on in the next row, and each row is drawn by its own card: `start` for the first, `end`
 * for the last, `middle` for any in between and `whole` for a Block that is not cut.
 */
export type BlockCardPart = 'whole' | 'start' | 'middle' | 'end';

/** One item inside a Block: an image, a video or a channel. */
export interface BlockCardItem {
    /** Unique id of the item. */
    id: string;
    /** File name, or channel name for a channel. */
    name: string;
    /** Kind of the item. A channel takes two columns of the Block, anything else one. */
    type: 'image' | 'video' | 'channel';
    /** Preview image URL. Empty when the item has none. */
    thumbnail: string;
    /** URL of the image or video itself. A video's tile plays it on hover. */
    mediaUrl?: string;
    /** Seconds the item plays, shown on a channel's footer. */
    duration?: number | null;
}
