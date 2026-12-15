import { TableColumn } from '@shared';
import { UIChannelLibraryItem } from '@shared/interfaces';

import {
    AssociatedChannel,
    BulkAssociatedChannelGroup,
    ChannelReportTab,
    ContentCount,
    ContentSortOption,
    Stats,
    WeeklyStats,
} from '../interfaces';

/** Number of stat-card skeletons rendered while stats are loading */
export const STAT_CARDS_COUNT = 3;

/** Default number of columns in the gallery grid */
export const DEFAULT_GALLERY_COLUMNS = 9;

/** Number of skeleton tiles rendered while the gallery grid is loading */
export const GALLERY_SKELETON_COUNT: number = 36;

/** Extra items a Show More load may fetch when this many or fewer would otherwise be left behind */
export const SHOW_MORE_TOLERANCE = 8;

/** Minimum time (ms) the skeleton grid stays up on a reload, so a cached response doesn't flash it */
export const GALLERY_RELOAD_MIN_LOADING_MS: number = 400;

/** Fields offered by the Sort by dropdown, with the wording of each direction */
export const SORT_OPTIONS: ContentSortOption[] = [
    {
        label: 'Name',
        value: 'name',
        directions: [
            { direction: 'asc', label: 'A-Z' },
            { direction: 'desc', label: 'Z-A' },
        ],
    },
    {
        label: 'Date Created',
        value: 'createdAt',
        directions: [
            { direction: 'desc', label: 'Newest first' },
            { direction: 'asc', label: 'Oldest first' },
        ],
    },
];

/** Page identifier sent to the socket gateway so it knows this gallery is listening */
export const CHANNEL_LIBRARY_VIEW_PAGE = 'channellibrary';

/**
 * Feature flag: use local dummy data instead of the real Channel Library API.
 * Flip to `false` once the backend is ready — the real service calls are already
 * wired in `channel-library.component.ts`, just gated behind this flag.
 */
export const USE_DUMMY_DATA = false;

/** Dummy header stat counts, used while {@link USE_DUMMY_DATA} is `true` */
export const DUMMY_STATS: Stats = {
    contents: 1284,
    videos: 342,
    images: 942,
};

/** Dummy week-over-week trend, used while {@link USE_DUMMY_DATA} is `true` */
export const DUMMY_WEEKLY_STATS: WeeklyStats = {
    contents: {
        lastWeekPercentageChange: 4,
        thisWeekPercentageChange: 8,
        lastWeekIsPositive: true,
        thisWeekIsPositive: true,
    },
    videos: {
        lastWeekPercentageChange: -2,
        thisWeekPercentageChange: 5,
        lastWeekIsPositive: false,
        thisWeekIsPositive: true,
    },
    images: {
        lastWeekPercentageChange: 0,
        thisWeekPercentageChange: 3,
        lastWeekIsPositive: true,
        thisWeekIsPositive: true,
    },
};

/** Dummy gallery items, used while {@link USE_DUMMY_DATA} is `true` */
export const DUMMY_MEDIA_ITEMS: UIChannelLibraryItem[] = Array.from(
    { length: 200 },
    (_, index) => ({
        id: `content-${index + 1}`,
        title: `Content ${index + 1}`,
        thumbnailUrl: `https://picsum.photos/seed/channel-library-${index + 1}/320/240`,
        mediaType: index % 3 === 0 ? 'video' : 'image',
        duration: index % 3 === 0 ? 30 + index : undefined,
        isConverted: true,
    }),
);

/** Dummy channels associated with a single content item, used while {@link USE_DUMMY_DATA} is `true` */
export const DUMMY_ASSOCIATED_CHANNELS: AssociatedChannel[] = [
    { id: 'channel-1', name: 'Lobby Display' },
    { id: 'channel-2', name: 'Front Counter' },
];

/** Dummy uploader display name for the single-content page, used while {@link USE_DUMMY_DATA} is `true` */
export const DUMMY_UPLOADED_BY = 'Jen Admin';

/** Dummy usage counts for the single-content Content Information card, ordered row-wise for a 2-column grid */
export const DUMMY_CONTENT_COUNTS: ContentCount[] = [
    { label: 'Channel Count', value: 3 },
    { label: 'Dealer Count', value: 10 },
    { label: 'Playlist Count', value: 18 },
    { label: 'Block Count', value: 20 },
    { label: 'Host Count', value: 27 },
    { label: 'License Count', value: 12 },
];

/** Placeholder usage counts shown before/without a real counts endpoint */
export const EMPTY_CONTENT_COUNTS: ContentCount[] = DUMMY_CONTENT_COUNTS.map(({ label }) => ({
    label,
    value: '—',
}));

/** Reports tab table columns for the single-content Channel Reports card */
const CHANNEL_REPORTS_TABLE_COLUMNS: TableColumn[] = [
    { field: 'channel', header: 'Channel', width: '180px' },
    { field: 'playlist', header: 'Playlist', width: '160px' },
    { field: 'block', header: 'Block', width: '160px' },
    { field: 'totalPlay', header: 'Total Play', width: '140px' },
    { field: 'startDate', header: 'Start Date', width: '160px' },
    { field: 'endDate', header: 'End Date', width: '160px' },
];

/** Tabs for the single-content Channel Reports card */
export const CHANNEL_REPORTS_TABS: ChannelReportTab[] = [
    {
        id: 'reports',
        label: 'Reports',
        iconKey: 'reports',
        view: 'table',
        columns: CHANNEL_REPORTS_TABLE_COLUMNS,
        searchPlaceholder: 'Search channels, playlists or blocks',
    },
    {
        id: 'in-channel',
        label: 'In Channel',
        iconKey: 'play',
        view: 'cards',
        searchPlaceholder: 'Search channels',
    },
];

/**
 * Genre tag colors used by the In Channel cards, keyed by category name.
 *
 * @remarks `Documentary` and `Education` are the two the design names — Semantic Color
 * Information 050/600 and Accent Color 50/600 respectively. The rest have no Figma counterpart
 * and stay as they were.
 */
export const IN_CHANNEL_CATEGORY_COLORS: Record<string, { bg: string; text: string }> = {
    Documentary: { bg: '#EEF4FE', text: '#0854E3' },
    Education: { bg: '#FFEBDC', text: '#CB0333' },
    Entertainment: { bg: '#FEF3C7', text: '#D97706' },
    Lifestyle: { bg: '#FCE7F3', text: '#DB2777' },
    Music: { bg: '#F3E8FF', text: '#9333EA' },
    News: { bg: '#E0E7FF', text: '#4F46E5' },
    Sports: { bg: '#FFEDD5', text: '#EA580C' },
};

/** Neutral tag colors for a category missing from {@link IN_CHANNEL_CATEGORY_COLORS} */
export const IN_CHANNEL_DEFAULT_CATEGORY_COLORS = { bg: '#F3F3F5', text: '#586176' };

/** Dummy per-content channel groupings, used while {@link USE_DUMMY_DATA} is `true` */
export const DUMMY_BULK_ASSOCIATED_CHANNELS: BulkAssociatedChannelGroup[] = [
    {
        contentId: 'content-1',
        contentName: 'Content 1',
        mediaType: 'image',
        thumbnailUrl: 'https://picsum.photos/seed/channel-library-1/320/240',
        channels: [{ id: 'channel-1', name: 'Lobby Display' }],
    },
];
