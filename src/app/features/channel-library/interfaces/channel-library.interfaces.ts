/** Shared Imports */
import { TableColumn } from '@shared';
import { ChannelLibraryMediaType } from '@shared/interfaces';

/** Header stats card counts */
export interface Stats {
    contents: number;
    videos: number;
    images: number;
}

/** Week-over-week trend for a single metric */
export interface WeeklyMetric {
    lastWeekPercentageChange: number;
    thisWeekPercentageChange: number;
    lastWeekIsPositive: boolean;
    thisWeekIsPositive: boolean;
}

/** Week-over-week trend for all header stats */
export interface WeeklyStats {
    contents: WeeklyMetric;
    videos: WeeklyMetric;
    images: WeeklyMetric;
}

/** Field the content grid can be sorted by */
export type ContentSortField = 'name' | 'createdAt';

/** Sort state of the content grid */
export interface ContentSort {
    /** Field the grid is sorted by */
    field: ContentSortField;
    /** Direction of the sort */
    direction: 'asc' | 'desc';
}

/** One sortable field and the wording of each of its directions */
export interface ContentSortOption {
    /** Row label in the Sort by popup */
    label: string;
    /** Field this option sorts by */
    value: ContentSortField;
    /** Directions offered under this field */
    directions: { direction: 'asc' | 'desc'; label: string }[];
}

/** Media-type filter option for the filter FAB dropdown */
export type MediaTypeFilter = 'all' | ChannelLibraryMediaType;

/** Channel referencing a content item, used by the delete-association modals */
export interface AssociatedChannel {
    id: string;
    name: string;
}

/** Per-content grouping of associated channels, used by the bulk-delete review step */
export interface BulkAssociatedChannelGroup {
    contentId: string;
    contentName: string;
    mediaType: ChannelLibraryMediaType;
    thumbnailUrl: string | null;
    channels: AssociatedChannel[];
}

/** A labelled usage count shown in the single-content Content Information card */
export interface ContentCount {
    label: string;
    value: number | string;
}

/** How a Channel Reports tab renders its body */
export type ChannelReportView = 'table' | 'cards';

/** A tab in the single-content Channel Reports card */
export interface ChannelReportTab {
    id: string;
    label: string;
    iconKey: string;
    view: ChannelReportView;
    columns?: TableColumn[];
    /** Placeholder of the search bar while the tab is open, naming what it searches */
    searchPlaceholder: string;
}
