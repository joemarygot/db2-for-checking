/** Sort option type for the channel list fields */
export type SortOption = 'channelName' | 'createdAt' | 'genre';

/** One of the two orders offered beneath a sort field */
export interface SortDirectionOption {
    /** Order sent to the API as `sortOrder` */
    direction: 'asc' | 'desc';
    /** Row label in the Sort by popup, reused as the chip's value text */
    label: string;
}

/** A sortable field and the directions listed under it */
export interface SortFieldOption {
    /** Group heading in the Sort by popup, reused as the chip's muted prefix */
    label: string;
    /** Field name sent to the API as `sortBy` */
    value: SortOption;
    /** Directions in the order the popup lists them */
    directions: SortDirectionOption[];
}

/** Filter object structure for the active-filters display */
export interface ActiveFilter {
    /** Unique identifier for the filter (e.g., genreId or 'search') */
    id: string;
    /** Muted category prefix rendered before the value (e.g., 'Name', 'Genre') */
    groupLabel?: string;
    /** Human-readable value text for the filter chip */
    label: string;
    /** Source category of the filter */
    type: 'search' | 'genre' | 'sort';
}

/** Grouped object for filters and overflow display logic */
export interface FilterGroup {
    /** Filters that fit within the primary display limit */
    visible: ActiveFilter[];
    /** Filters that exceed the limit and are shown in a popover */
    overflow: ActiveFilter[];
}
