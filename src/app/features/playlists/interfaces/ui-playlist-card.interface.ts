import type { ApiBlock, ApiBlockContent, ApiPlaylistContentSchedule } from '@core';
import type { UiThumbnailContent } from '@features/media-library/interfaces';
import type {
    BlockCardColor,
    BlockCardPart,
} from '@shared/components/block-card/block-card.interface';

/** Kind badge shown on a single content card. */
export type UiPlaylistCardType = 'image' | 'video' | 'channel';

/** A single playlist content item (Image, Video or Channel) as one grid card. */
export interface UiPlaylistSingleCard {
    kind: 'single';
    /** Playlist-content id, used as the selection key. */
    id: string;
    /**
     * Id of the underlying media/channel content this row points to — also how a Block's items
     * address what Modify Block edits. Not sent to the API by Settings save or the Fullscreen
     * toggle (NTV-497's `/settings` endpoint doesn't take it) — kept here for display and for
     * Swap Content, which still needs it to know what's currently playing.
     */
    contentId: string;
    /** 1-based position of the card in the playlist's display order. */
    position: number;
    /** File name, or channel name for a channel item. */
    name: string;
    type: UiPlaylistCardType;
    /** Preview image URL. Empty when the asset has none. */
    thumbnail: string;
    /** URL of the media itself, played or shown in the preview. Empty when unknown. */
    mediaUrl?: string;
    /** Duration in seconds, when the item plays for a set time. */
    duration: number | null;
    /** When the item was added to the playlist (ISO date), when known. */
    dateAdded?: string | null;
    /** Name of whoever uploaded the item, when known. */
    uploader?: string;
    /** Whether the item plays fullscreen on the screens. */
    isFullscreen?: boolean;
    /** Schedule the item plays on, when the API sends one; Bulk Modify compares these for Mixed. */
    schedule?: ApiPlaylistContentSchedule;
    /** Playback duration saved on the playlist item, in seconds; Bulk Modify compares these for Mixed. */
    itemDuration?: number | null;
    /** File size in bytes, when the API sends one — shown on the Settings modal's Content Details card. */
    fileSize?: number | null;
    /**
     * True for an empty slot added through Add Slot (Super Admin only): a placeholder with no
     * media, drawn as a "+" card and filled through its menu's Modify. Only ever a top-level card,
     * never an item of a Block. Its `type` is not meaningful until it is filled.
     */
    isSlot?: boolean;
    /**
     * Set when a slot was filled from Configure Slot's Programmatic Content tab: the ad vendor that
     * plays in it. Like an empty slot it has no media, so it is drawn as its own card and left out
     * of selection and Settings; its `type` is not meaningful.
     */
    programmatic?: UiPlaylistProgrammaticFill;
    /**
     * Set on a slot once Configure Slot filled it — with an asset or an ad network — so Modify
     * reopens the picker on the same tab with the same pick selected. A card carrying it keeps the
     * slot's menu (Quick Move, Modify, Remove).
     */
    slotPick?: UiPlaylistSlotPick;
}

/** What filled a slot, as Configure Slot's picker handed it back. */
export interface UiPlaylistSlotPick {
    /** The picked asset or ad network, in the picker's own item shape. */
    item: UiThumbnailContent;
    /** Id of the picker tab it was picked on, when the picker reported one. */
    tabId?: number;
}

/** The ad vendor a slot was filled with from Configure Slot's Programmatic Content tab. */
export interface UiPlaylistProgrammaticFill {
    /** Id of the vendor, from `/api/programmatic/vendors`. */
    vendorId: string;
    /** Vendor name, shown on the card. */
    vendorName: string;
}

/** Colour a Block is drawn in: its border, tint and the footer of its channel. */
export type UiPlaylistBlockColor = BlockCardColor;

/** A Block: a named group of content that plays in its internal order. */
export interface UiPlaylistBlockCard {
    kind: 'block';
    /** Colour the Block is drawn in. Orange when not set. */
    color?: UiPlaylistBlockColor;
    /** Playlist-content id, used as the selection key. */
    id: string;
    /** Id of the Block the playlist content points to, when known. */
    blockId?: string;
    /** 1-based position of the card in the playlist's display order. */
    position: number;
    name: string;
    /** Freeform data stored on the Block, sent back whole when it is updated. */
    metadata?: Record<string, unknown> | null;
    /** Description stored on the Block, when it has one. */
    description?: string;
    /** Whether the Block plays fullscreen. */
    isFullscreen?: boolean;
    /** Custom schedule the Block plays on, when it has one. */
    schedule?: ApiPlaylistContentSchedule;
    /** Sum of the durations, in seconds, of every item inside the block. */
    totalDuration: number;
    /** Number of contents the Block holds, when the API reports it without the items themselves. */
    totalContent?: number;
    /** The block's items in their internal order. */
    items: UiPlaylistSingleCard[];
    /** When the item was added to the playlist (ISO date), when known. */
    dateAdded?: string | null;
    /** Name of whoever uploaded the item, when known. */
    uploader?: string;
}

/** One card in the Media Contents grid. */
export type UiPlaylistCard = UiPlaylistSingleCard | UiPlaylistBlockCard;

/** Which part of a Block a grid cell holds: all of it, or one row of a Block that wraps. */
export type UiPlaylistBlockPart = BlockCardPart;

/**
 * One box of the Media Contents grid: a single card, or the part of a Block that sits on one row.
 * A Block too wide for what is left of its row is cut there and carries on in the next row, as
 * two or more cells.
 */
export type UiPlaylistGridCell =
    | {
          kind: 'single';
          /** Unique key of the cell. */
          key: string;
          /** Index of the card in the playlist's card list. */
          index: number;
          card: UiPlaylistSingleCard;
      }
    | {
          kind: 'block';
          key: string;
          index: number;
          card: UiPlaylistBlockCard;
          /** The Block's items that sit in this cell, in order. */
          items: UiPlaylistSingleCard[];
          /** Columns the cell spans. */
          span: number;
          part: UiPlaylistBlockPart;
      };

/** Colour of a card menu option's icon (and label, for a destructive one). */
export type UiCardMenuTone = 'default' | 'info' | 'warning' | 'success' | 'danger';

/** One option of a card's 3-dot menu. Fullscreen, Quick Move, Settings, Swap Content and Remove are wired. */
export interface UiCardMenuOption {
    key: string;
    label: string;
    /** Sprite icon id, or `fullscreen` for the inline expand glyph. */
    icon: string;
    tone: UiCardMenuTone;
    /** Draws a divider above the option. */
    divider?: boolean;
    /** Greys the option out and blocks picking it — e.g. Fullscreen once already on. */
    disabled?: boolean;
}

/** What a Block card is filled from beyond its playlist row — the Block and its saved entries. */
export interface UiPlaylistBlockDetails {
    /** The Block itself, or null when it could not be fetched. */
    block: ApiBlock | null;
    /** The Block's saved entries with the duration each plays for; empty when not fetched. */
    entries: ApiBlockContent[];
}

/** A content item of the sidebar library, as it travels into the Media Contents grid. */
export interface UiPlaylistLibraryItem {
    /** Id of the media content in the library. */
    id: string;
    name: string;
    type: 'image' | 'video';
    /** Preview image URL. Empty when the asset has none. */
    thumbnail: string;
    /** URL of the media itself. Empty when unknown. */
    mediaUrl: string;
    /** Duration in seconds, when the asset has one. */
    duration: number | null;
    /** Name of whoever uploaded the asset, when known. */
    uploader: string;
}
