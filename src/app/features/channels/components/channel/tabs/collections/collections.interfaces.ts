/** How the collection rows render: `grid` shows each row's channel carousel, `list` only its header */
export type CollectionsViewMode = 'grid' | 'list';

/** Actions in the showcase preview modal's header */
export type ShowcasePreviewActionId = 'reload' | 'open';

/** One icon button in the showcase preview modal's header */
export interface ShowcasePreviewAction {
    readonly id: ShowcasePreviewActionId;
    /** Key into `SVG_ICONS` */
    readonly iconKey: string;
    /** Hover tooltip */
    readonly title: string;
    /** Only shown when a showcase URL is configured */
    readonly needsUrl: boolean;
}

/** Window-control dot in the showcase preview's browser bar */
export type ShowcasePreviewDot = 'close' | 'minimize' | 'maximize';

/** Measured size of the showcase preview's stage */
export interface ShowcasePreviewSize {
    readonly width: number;
    readonly height: number;
}

/** Copy shown by the showcase preview modal */
export interface ShowcasePreviewCopy {
    readonly title: string;
    readonly subtitle: string;
    readonly loading: string;
    readonly emptyTitle: string;
    readonly emptyText: string;
}

/** A dragged or typed channel move awaiting confirmation in the details panel's reorder mode. */
export interface CollectionsChannelMove {
    /** Id of the moved channel */
    channelId: string;
    /** Name of the moved channel */
    channelName: string;
    /** New 1-based position */
    position: number;
}

/** Copy of the success modal shown after a collection change. */
export interface CollectionsSuccessModal {
    /** Modal heading, e.g. `Collection Updated` */
    title: string;
    /** Body text; bound through `innerHTML`, so names must be escaped */
    message: string;
}

/** One row of the channel overview's "Content List" (Figma "Channel Content List"). */
export interface UIChannelOverviewContent {
    /** Content id */
    id: string;
    /** Content title */
    title: string;
    /** Thumbnail image */
    thumbnail: string;
    /** Whether the content is a video (else an image) — drives the VIDEO / IMAGE tag */
    isVideo: boolean;
    /** Play time in the channel, e.g. `01:20` */
    durationLabel: string;
}

/** A genre tag (Figma "Genre Tags"), coloured by the genre. */
export interface UIGenreTag {
    /** Genre name */
    name: string;
    /** Pill fill */
    bgColor: string;
    /** Pill label colour */
    textColor: string;
}

/** The "+N" genres popover, open over a channel card's tag. */
export interface CollectionsGenrePopover {
    /** Channel the popover belongs to, so re-hovering its tag keeps it open */
    channelId: string;
    /** Every genre of the channel */
    genres: UIGenreTag[];
    /** Viewport left edge (the popover is `position: fixed`) */
    x: number;
    /** Viewport top edge when opening below the tag, else `null` */
    top: number | null;
    /** Distance from the viewport bottom when opening above the tag, else `null` */
    bottom: number | null;
    /** Height cap — the room left on the chosen side, at most the design's 320px */
    maxHeight: number;
}

/** A channel card inside a collection row (Figma "Channel Card"). */
export interface UICollectionChannel {
    /** Channel id, used to open the channel */
    id: string;
    /** Channel name */
    name: string;
    /** Cover image */
    thumbnail: string;
    /** Every genre, in order, each with its own colours; empty when the channel has none */
    genres: UIGenreTag[];
    /** Runtime label, e.g. `34 mins` / `1 hr 25 mins` */
    durationLabel: string;
    /** Runtime in seconds, summed into the collection card's running time */
    durationSeconds: number;
    /** Content count label, e.g. `31 Contents` */
    contentsLabel: string;
    /** Raw content count, summed into the row's total */
    totalContents: number;
    /** Channel description, for the channel overview */
    description: string;
    /** ISO creation date, for the channel overview */
    createdAt: string;
    /** Creator's user id, resolved to a name by the channel overview */
    createdBy: string;
    /** Creator's display name, when the API already sends one */
    createdByName: string;
}

/** A collection row as the Collections tab renders it. */
export interface UICollection {
    /** Collection id */
    id: string;
    /** Display name */
    name: string;
    /** Whether the collection is shown on the showcase */
    isVisible: boolean;
    /** Showcase position — the list's sort key, rewritten on drag-to-reorder */
    position: number;
    /** Number of channels in the collection */
    totalChannels: number;
    /** Number of contents across the collection's channels */
    totalContents: number;
    /** Creator's user id, resolved to a name through the users endpoint when needed */
    createdBy: string;
    /** Creator's display name, empty when the API doesn't resolve it */
    createdByName: string;
    /** ISO creation timestamp */
    createdAt: string;
    /** Channel cards in sequence order */
    channels: UICollectionChannel[];
}

/** A content card in the Edit Hero modal */
export interface UIHeroContentOption {
    /** Content id */
    id: string;
    /** Content title */
    title: string;
    /** Thumbnail image; empty when the content has none */
    thumbnail: string;
    /** Whether the content is a video (else an image) — drives the media type tag */
    isVideo: boolean;
    /** Play time as `MM:SS` */
    durationLabel: string;
}

/** A hero content tile. */
export interface UIHeroContent {
    /** Content id */
    id: string;
    /** Title shown on the featured tile */
    title: string;
    /** File the tile plays or shows */
    url: string;
    /** Poster image, shown while a video loads */
    thumbnail: string;
    /** Whether {@link url} is a video, which autoplays muted on a loop */
    isVideo: boolean;
    /** Time the slide holds, e.g. `15 sec` or `3:32` */
    durationLabel: string;
}

/** A segment of the grid/list view toggle. */
export interface CollectionsViewOption {
    /** View the segment switches to */
    mode: CollectionsViewMode;
    /** Sprite symbol id */
    iconKey: string;
    /** `data-testid` for the segment */
    testId: string;
}

/** A column of the list-view table. */
export interface CollectionsTableColumn {
    /** Heading label */
    label: string;
    /** Whether the column is the fixed 100px width (Drag, Actions) */
    fixed: boolean;
}

/** A placeholder bar in a skeleton layout. */
export interface CollectionsSkeletonBar {
    /** CSS width */
    width: string;
    /** CSS height */
    height: string;
    /** CSS border radius */
    radius: string;
}

/** Sibling skeleton bars for each loading placeholder, each sized to the value it stands in for. */
export interface CollectionsSkeletonBars {
    /** Card name row: name, tag */
    cardHead: CollectionsSkeletonBar[];
    /** Card stats row: duration, contents */
    cardStats: CollectionsSkeletonBar[];
    /** Collection overview title block: name, creator · date */
    detailTitle: CollectionsSkeletonBar[];
    /** One totals cell: label, value */
    detailStat: CollectionsSkeletonBar[];
    /** One channel row's text: name, genre pill */
    detailChannelInfo: CollectionsSkeletonBar[];
    /** One channel overview content row's text: title, VIDEO / IMAGE tag */
    overviewContentInfo: CollectionsSkeletonBar[];
}

/** One cell of the channel overview's 2×2 details grid. */
export interface UIChannelOverviewDetail {
    /** Cell label, e.g. `Created by` */
    label: string;
    /** Sprite symbol id */
    iconKey: string;
    /** Display value, or `null` while it loads (the cell shows a skeleton) */
    value: string | null;
    /** Skeleton width, sized to the value it stands in for */
    skeletonWidth: string;
}

/** A list-view table skeleton cell. */
export interface CollectionsTableSkeletonCell extends CollectionsSkeletonBar {
    /** Whether the cell is the fixed 100px width */
    fixed: boolean;
    /** Whether the bar is centred in its cell */
    center: boolean;
}

/** A totals cell in the details panel. */
export interface CollectionDetailStat {
    /** Label beside the icon */
    label: string;
    /** Sprite symbol id */
    iconKey: string;
    /** Displayed value */
    value: number;
}

/** An option under "Visibility" in the Filter by dropdown. */
export interface CollectionVisibilityFilter {
    /** Option id, prefixed with the group id */
    id: string;
    /** Option label */
    label: string;
    /** `isVisible` value the option filters on */
    isVisible: boolean;
}
