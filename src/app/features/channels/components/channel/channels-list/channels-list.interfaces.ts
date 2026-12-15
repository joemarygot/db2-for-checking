/** Raw metadata block returned with a channel item from the API. */
export interface GenreMetadata {
    genre: string;
    description: string;
    createdAt: string;
    duration?: string;
}

/** A single genre chip, carrying its own display colors. */
export interface GenreObject {
    genreId: string;
    genreName: string;
    bgColor: string;
    textColor: string;
}

/** Expanded creator payload; every field is optional since the API shape varies. */
export interface CreatorDetails {
    firstName?: string;
    lastName?: string;
    creatorName?: string;
    fullName?: string;
    userName?: string;
    email?: string;
}

/** A creator as sent by the API — either a bare id, an expanded object, or absent. */
export type CreatorRef = string | CreatorDetails | null | undefined;

/** A channel item as consumed by the channels list, before mapping to a table row. */
export interface GenreItem {
    id: string;
    name: string;
    genreName: string;
    genreObjects?: GenreObject[];
    type: 'image' | 'video' | 'audio';
    src: string;
    duration: string;
    metadata: GenreMetadata;
    /** Creator reference (id or object) from API */
    createdBy?: CreatorRef;
    /** Creator display name, resolved server-side by `GET /api/channels` */
    createdByName?: string;
    /** Total number of contents in the channel (when provided by API) */
    totalContents?: number;
}

/**
 * One row of the channels table, built by `ChannelsListComponent.tableData`.
 *
 * @remarks
 * Intersected with `Record<string, unknown>` so it satisfies the generic row type
 * `app-table` expects. Display fields are pre-formatted for the template; the
 * untouched source item is kept on `originalItem` for the row action outputs.
 */
export type ChannelsListRowData = Record<string, unknown> & {
    id: string;
    thumbnail: string;
    name: string;
    genre: string;
    genreObjects: GenreObject[];
    genreList: string[];
    /** Genre chips split into the visible slice and the "+N more" overflow. */
    genreRowDisplay: {
        visible: GenreObject[];
        overflow: GenreObject[];
    };
    duration: string;
    uploadDate: string;
    uploader: string;
    totalContents: number;
    originalItem: GenreItem;
};

/**
 * A cell click emitted by `app-table`.
 *
 * @remarks
 * In practice `field` is one of the `hasRedirect` columns (`thumbnail`, `name`), but it stays
 * `string` to match the table's own output type — `strictTemplates` rejects a narrower binding.
 * Those columns both hold strings on `ChannelsListRowData`, so `value` is narrowed instead.
 */
export interface ChannelsListCellClickEvent {
    field: string;
    value: string;
    row: ChannelsListRowData;
}

/**
 * Viewport coordinates for the genre overflow card.
 *
 * @remarks
 * The card is `position: fixed`, so it is measured against the viewport rather than its cell —
 * a table cell clips it (`overflow: clip` on pantry's `<table>`, plus the scrolling
 * `.table-wrapper` above it), which is why an absolutely-positioned card never appeared.
 * `top` and `bottom` are mutually exclusive: whichever side the card opens from carries the
 * value and the other is `null`.
 */
export interface GenrePopoverAnchor {
    left: number;
    top: number | null;
    bottom: number | null;
    placement: 'top' | 'bottom';
}
