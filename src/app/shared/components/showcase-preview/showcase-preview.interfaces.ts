/** Showcase Item types */
export interface ShowcaseCollection {
    collectionId: string;
    collectionName: string;
    position: number;
    isVisible: boolean;
    channels: ShowcaseChannel[];
    hasNextPage?: boolean;
    [key: string]: unknown;
}

export interface ShowcaseChannel {
    id: string;
    channelName: string;
    thumbnailUrl: string;
    isHero?: boolean;
    isFeatured?: boolean;
    duration?: number;
    [key: string]: unknown;
}

export interface ShowcaseContent {
    id: string;
    url: string;
    thumbnailUrl?: string;
    type: string;
    duration?: number;
    /** When false or omitted (per API mapping), item may be excluded from hero carousel */
    isVisible?: boolean;
    [key: string]: unknown;
}

/**
 * Controls which actions are shown in the showcase preview footer.
 * - `viewCurrent`: read-only preview (no reorder confirmation)
 * - `reorder`: editing/reordering preview (confirm new order available)
 */
export type ShowcasePreviewMode = 'viewCurrent' | 'reorder';
