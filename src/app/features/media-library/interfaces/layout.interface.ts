import { ApiContentAssignmentCount } from '@core/services/media-library/media-library.interface';
import { TableColumn } from '@ntv360/component-pantry';

/**
 * General detail information for a media item, containing a label, a data key mapping,
 * and an optional formatting pipe (e.g. `date` with a format string).
 */
export interface MediaDetail {
    label: string;
    key: string;
    fallback?: string;
    pipe?: string;
    pipeFormat?: string;
}

/**
 * Technical specification for a media item, extending general details with an icon.
 */
export interface TechnicalDetail extends MediaDetail {
    icon: string;
}

/**
 * Configuration for navigation and action icons within the media details modal.
 */
export interface ModalNavIcon {
    icon: string;
    action?: string;
    color?: string;
    rotate?: number;
    checkDisabled?: string;
}

/**
 * CSS classes for styling trend indicators (up/down) in the media stats cards.
 */
export interface MediaStatsColorClass {
    trendUp: string;
    trendDown: string;
}

/**
 * Detailed configuration for a action button in the media library header or toolbars.
 */
export interface MediaLibraryButton {
    label?: string;
    icon?: string | null;
    action: string;
    variant?: string;
    width?: number;
    height?: number;
    disabled?: string | boolean;
    id?: string;
}

/**
 * Organization of media library control buttons into logical layout groups.
 */
export interface MediaLibraryButtons {
    leftControls: MediaLibraryButton[];

    /** Bulk Move / Bulk Restore (Archives only) / Bulk Delete. */
    rightControls: MediaLibraryButton[];
    viewControls: MediaLibraryButton[];
}

/**
 * Configuration for a tab in the playlist reports section, defining its label, icon, and table columns.
 */
export interface ReportTab {
    id: string;
    label: string;
    iconKey: string;
    columns: TableColumn[];

    /** Heading shown in place of the table while the tab has no rows */
    emptyTitle: string;

    /** Copy shown under {@link emptyTitle} while the tab has no rows */
    emptyMessage: string;

    /** Placeholder of the search bar while the tab is open, naming what it searches */
    searchPlaceholder: string;
}

/**
 * Reporting window picked in the Playlist Reports date range picker.
 */
export interface ReportDateRange {
    start: Date;
    end: Date;
}

/**
 * Layout configuration for displaying a piece of content information, supporting data-driven keys or static values.
 */
export interface ContentInfo {
    label: string;
    key?: string;
    value?: string | number;
    type?: 'text' | 'date' | 'status' | 'tag';
}

/**
 * Layout configuration for a usage count, mapping a label to the assignment count it reads.
 */
export interface ContentCount {
    label: string;
    key: keyof ApiContentAssignmentCount;
}

/**
 * Configuration for primary action icons used in lists or menus.
 */
export interface ActionIcon {
    icon: string;
    name: string;
}
