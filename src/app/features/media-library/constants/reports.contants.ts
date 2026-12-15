import { ContentReportExportSegment } from '@core/services/media-library/media-library.interface';
import { TableColumn } from '@shared';
import { ReportTab, SingleMediaLibraryTabs } from '../interfaces';

/**
 * Playlist Tab Table Columns
 */
const PLAYLIST_TABLE_COLUMNS: TableColumn[] = [
    { field: 'playlistName', header: 'Playlist Name', width: '200px', noCapitalize: true },
    { field: 'businessName', header: 'Business Name', width: '200px', noCapitalize: true },
];

/**
 * Playing Where Tab Table Columns
 */
const PLAYING_WHERE_TABLE_COLUMNS: TableColumn[] = [
    {
        field: 'licenseAlias',
        header: 'License Alias',
        width: '200px',
    },
    {
        field: 'hostName',
        header: 'Host',
        width: '200px',
        noCapitalize: true,
    },
    {
        field: 'screenName',
        header: 'Screen Name',
        width: '200px',
        noCapitalize: true,
    },
];

/**
 * History Tab Table Columns
 */
const HISTORY_TABLE_COLUMNS: TableColumn[] = [
    {
        field: 'playlistName',
        header: 'Playlist Name',
        width: '120px',
        type: 'status-copy',
        noCapitalize: true,
    },
    {
        field: 'logAction',
        header: 'Log Action',
        width: '150px',
        type: 'status',
        color: '#8DCB2C',
    },
    {
        field: 'logUser',
        header: 'Log User',
        width: '200px',
        type: 'copy',
    },
    {
        field: 'logDate',
        header: 'Log Date',
        width: '200px',
        type: 'copy',
    },
];

/**
 * Reports card table columns
 */

export const REPORTS_CARD_TABLE_COLUMNS: TableColumn[] = [
    { field: 'hostName', header: 'Host Name', width: '200px', noCapitalize: true },
    { field: 'playlist', header: 'Playlist', width: '200px', noCapitalize: true },
    { field: 'totalPlay', header: 'Total Play', width: '200px' },
    { field: 'totalDuration', header: 'Total Duration', width: '200px', noCapitalize: true },
    { field: 'startDate', header: 'Start Date', width: '200px' },
    { field: 'endDate', header: 'End Date', width: '200px' },
];

/**
 * How many rows a Playlist Reports tab asks for at a time.
 *
 * @remarks
 * A tab opens on one page of this size and grows by another each time `See More` is
 * pressed. A short page is how the card knows it has reached the end, so this has to
 * be the limit actually sent — see `SingleMediaLibraryComponent.loadReports`,
 * `loadPlaylists` and `loadPlayingWhere`.
 */
export const REPORTS_PAGE_SIZE = 15;

/** Export route segment per Playlist Reports tab; tabs left out have no export yet. */
export const REPORT_EXPORT_SEGMENTS: Partial<Record<string, ContentReportExportSegment>> = {
    [SingleMediaLibraryTabs.REPORTS]: 'reports',
    [SingleMediaLibraryTabs.IN_PLAYLIST]: 'playlists',
    [SingleMediaLibraryTabs.PLAYING_WHERE]: 'play-where',
};

/** Playlist Reports tabs whose rows are filtered by a reporting window, so they show the date range picker. */
export const REPORT_DATE_RANGE_TABS: string[] = [
    SingleMediaLibraryTabs.REPORTS,
    SingleMediaLibraryTabs.HISTORY,
];

/** Row cap sent with a Playlist Reports export so the file holds the whole window. */
export const REPORT_EXPORT_LIMIT: number = 10000;

/** Reports Card Tabs Constants with icon keys (iconKey here corresponds to the svg file in sprite) and its columns */
export const REPORTS_CARD_TABS: ReportTab[] = [
    {
        id: 'reports',
        label: 'Reports',
        iconKey: 'file-excel',
        columns: REPORTS_CARD_TABLE_COLUMNS,
        emptyTitle: 'No Reports Data Yet',
        emptyMessage: 'There’s no reports data available for this content yet.',
        searchPlaceholder: 'Search hosts or playlists',
    },
    {
        id: 'in-playlist',
        label: 'In Playlist',
        iconKey: 'file-playlist',
        columns: PLAYLIST_TABLE_COLUMNS,
        emptyTitle: 'No Playlist Data Yet',
        emptyMessage: 'This content hasn’t been added to a playlist.',
        searchPlaceholder: 'Search playlists or businesses',
    },
    {
        id: 'playing-where',
        label: 'Playing Where',
        iconKey: 'file-host',
        columns: PLAYING_WHERE_TABLE_COLUMNS,
        emptyTitle: 'No Playback Data Yet',
        emptyMessage: 'This content hasn’t played on any host or screen.',
        searchPlaceholder: 'Search licenses, hosts or screens',
    },
    {
        id: 'history',
        label: 'History',
        iconKey: 'file-history',
        columns: HISTORY_TABLE_COLUMNS,
        emptyTitle: 'No History Yet',
        emptyMessage: 'No activity has been recorded for this content.',
        searchPlaceholder: 'Search playlists, actions or users',
    },
];

/**
 * Sample reports data
 */
export const REPORTS_DATA = [
    {
        id: '1',
        playlistName: 'Playlist 1',
        businessName: 'Business 1',
    },
    {
        id: '2',
        playlistName: 'Playlist 2',
        businessName: 'Business 2',
    },
    {
        id: '3',
        playlistName: 'Playlist 3',
        businessName: 'Business 3',
    },
];
