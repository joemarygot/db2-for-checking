/** Third Party Imports */
import { PlaylistContent, ThumbnailItem } from '@ntv360/component-pantry';

/** Shared Imports */
import { BlockCardColor, BlockCardItem, BlockCardPart } from '@shared/components';

/**
 * A contents-grid item, extended with a `pending` flag for held-but-not-yet-uploaded
 * blobs so the template can mark them distinctly.
 */
export interface ScreenContent extends PlaylistContent {
    /** True for a local blob awaiting the deferred submit-time upload. */
    pending?: boolean;
    /** Owner/publisher name (surfaced in the media-details modal). */
    ownerName?: string;
    /** Uploader client-type / role (surfaced in the media-details modal). */
    createdByClientType?: string;
    /** Formatted file size string (surfaced in the media-details modal). */
    size?: string;
    /** Duration display string (surfaced in the media-details modal). */
    durationText?: string;
    /** Upload date ISO string (surfaced in the media-details modal). */
    createdAt?: string;
    /** True when this row is a Block (a named group of entries) rather than one asset. */
    isBlock?: boolean;
    /** The Block's id, set only when {@link isBlock} is true. */
    blockId?: string;
    /** Number of entries the Block holds, set only when {@link isBlock} is true. */
    blockItemCount?: number;
    /**
     * The Block's own entries, set only when {@link isBlock} is true — the contents grid
     * slices these across one `app-block-card` piece per row the Block needs to flow across.
     */
    blockItems?: BlockCardItem[];
    /** True when this row is a Channel entry rather than a stored media asset. */
    isChannel?: boolean;
    /**
     * Schedule status colour, as the Single Playlist Page paints it: gray for Default Play, green
     * for Active, orange for a future schedule and red for Do Not Play (or an ended schedule).
     * Unset for contents not yet saved to a playlist, which play by default.
     */
    scheduleColor?: BlockCardColor;
}

/** A contents-grid item paired with its thumbnail. */
export interface ThumbnailEntry {
    content: ScreenContent;
    item: ThumbnailItem;
}

/** The playlist shown in the Assign Playlist contents panel. */
export interface DisplayPlaylist {
    name: string;
    contents: ScreenContent[];
}

/** A plain content tile in the Assign Playlist contents grid. */
export interface ContentGridEntry extends ThumbnailEntry {
    kind: 'content';
    /** Stable key for `@for` tracking — the content's own id. */
    key: string;
}

/**
 * One row-piece of a Block in the Assign Playlist contents grid. A Block that fits its row
 * entirely is a single `'whole'` piece; one that doesn't is split into a `'start'` piece, any
 * number of `'middle'` pieces, and an `'end'` piece — each carrying only the items that landed
 * in its row.
 */
export interface BlockGridEntry {
    kind: 'block';
    /** Stable key for `@for` tracking — unique per row-piece, not just per Block. */
    key: string;
    /** The owning Block's row, for its title/id/overlay totals. */
    content: ScreenContent;
    /** Only the items that landed in this piece's row. */
    items: BlockCardItem[];
    /** Which row-piece of the Block this is. */
    part: BlockCardPart;
    /** Columns this piece spans, passed straight to `app-block-card`'s `columns` input. */
    columns: number;
}

/** A render-ready entry in the Assign Playlist contents grid. */
export type GridEntry = ContentGridEntry | BlockGridEntry;

/** A playlist-name badge painted over a zone rect in the template preview. */
export interface ZonePlaylistLabel {
    /** The zone the badge sits on (also the `@for` track key). */
    zoneName: string;
    /** The assigned playlist's name. */
    playlistName: string;
    /** Zone left edge, as a percentage of the preview canvas. */
    left: number;
    /** Zone top edge, as a percentage of the preview canvas. */
    top: number;
    /** Zone width, as a percentage of the preview canvas. */
    width: number;
}

/** A template zone drawn on the Assign Playlist canvas, positioned as percentages of the screen. */
export interface CanvasZone {
    /** Zone name, also printed on the zone. */
    name: string;
    /** Left edge, as a percentage of the canvas width. */
    left: number;
    /** Top edge, as a percentage of the canvas height. */
    top: number;
    /** Width, as a percentage of the canvas width. */
    width: number;
    /** Height, as a percentage of the canvas height. */
    height: number;
    /** Whether a playlist is assigned to the zone. */
    assigned: boolean;
    /** Cover image of the assigned playlist, empty when it has none yet. */
    image: string;
    /** Whether the zone is the one receiving assignments. */
    selected: boolean;
}
