/** Third Party Imports */
import { ButtonConfig, StepData } from '@ntv360/component-pantry';

/** Shared Imports */
import { SVG_ICONS } from '@shared/constants';

/** Local Imports */
import {
    CollectionsSkeletonBar,
    CollectionsSkeletonBars,
    CollectionsTableColumn,
    CollectionsTableSkeletonCell,
    CollectionsViewOption,
    CollectionVisibilityFilter,
    ShowcasePreviewAction,
    ShowcasePreviewCopy,
    ShowcasePreviewDot,
} from './collections.interfaces';

/** Success modal title after the hero order saves */
export const HERO_REORDERED_TITLE: string = 'Order Updated';

/** Success modal message after the hero order saves */
export const HERO_REORDERED_MESSAGE: string = 'Your new sequence has been saved successfully.';

/** Title of the confirmation modal before the hero order saves */
export const HERO_REORDER_CONFIRM_TITLE: string = 'Save New Order?';

/** Confirmation modal message before the hero order saves */
export const HERO_REORDER_CONFIRM_MESSAGE: string =
    'Are you sure you want to save the updated display sequence?';

/** Title of the hero error modal after a failed reorder */
export const HERO_REORDER_ERROR_TITLE: string = 'Reorder Failed';

/** Hero reorder error — the request to save the new order failed */
export const HERO_REORDER_SAVE_ERROR: string =
    'The hero contents order could not be saved. Please try again.';

/** Success modal message after Edit Hero saves */
export const HERO_SAVED_MESSAGE: string = 'The hero contents have been updated successfully.';

/** Title of the hero error modal after a failed Edit Hero save */
export const HERO_SAVE_ERROR_TITLE: string = 'Hero Not Saved';

/** Hero save error — `POST /api/channel-library/hero` failed */
export const HERO_SAVE_ERROR: string = 'The hero could not be saved. Please try again.';

/** Edit Hero wizard steps (Figma "Edit Hero Modal") */
export const EDIT_HERO_STEPS: StepData[] = [
    { id: '1', label: 'Select Assets' },
    { id: '2', label: 'Preview' },
];

/** Width of the Edit Hero modal (Figma 900px) */
export const EDIT_HERO_MODAL_WIDTH: string = '900px';

/** Most contents the hero holds */
export const HERO_MAX_CONTENTS: number = 5;

/** Contents per page of the Edit Hero content grid — three rows of five */
export const EDIT_HERO_CONTENTS_PAGE_SIZE: number = 15;

/** Field the Edit Hero content grid sorts by — newest first */
export const EDIT_HERO_CONTENT_SORT_BY: string = 'createdAt';

/** Sort direction of the Edit Hero content grid */
export const EDIT_HERO_CONTENT_SORT_ORDER: 'asc' | 'desc' = 'desc';

/** Field "Search Channel Content" matches against */
export const EDIT_HERO_CONTENT_SEARCH_FIELD: string = 'title';

/** Contents per page of the channel overview's content list — each "Show More" adds this many */
export const CHANNEL_OVERVIEW_CONTENTS_PAGE_SIZE: number = 10;

/** Skeleton tiles while the first content page loads */
export const EDIT_HERO_CONTENT_SKELETONS: number[] = Array.from(
    { length: EDIT_HERO_CONTENTS_PAGE_SIZE },
    (_, i) => i,
);

/** Brand-gradient fill for Next / Save Hero */
export const EDIT_HERO_PRIMARY_BUTTON: Partial<ButtonConfig> = { variant: 'primary' };

/**
 * Flat #E6E7EA fill for Previous. Routed through `color: 'custom'` with the gradient off — a
 * plain CSS background can't override the pantry's gradient.
 */
export const EDIT_HERO_SECONDARY_BUTTON: Partial<ButtonConfig> = {
    variant: 'primary',
    color: 'custom',
    customColor: '#e6e7ea',
    gradient: false,
};

/** Navy label on the flat Previous button */
export const EDIT_HERO_SECONDARY_TEXT_COLOR: string = '#091635';

/** Showcase preview modal header buttons, in render order; the shared modal close sits after them */
export const SHOWCASE_PREVIEW_ACTIONS: ShowcasePreviewAction[] = [
    { id: 'reload', iconKey: SVG_ICONS.arrowRotate, title: 'Reload', needsUrl: true },
    { id: 'open', iconKey: SVG_ICONS.newTab, title: 'Open in new tab', needsUrl: true },
];

/** Window-control dots of the showcase preview's browser bar, left to right */
export const SHOWCASE_PREVIEW_DOTS: ShowcasePreviewDot[] = ['close', 'minimize', 'maximize'];

/** Showcase preview modal copy */
export const SHOWCASE_PREVIEW_COPY: ShowcasePreviewCopy = {
    title: 'Showcase Preview',
    subtitle: 'Live view of your public showcase, rendered at desktop size.',
    loading: 'Loading showcase...',
    emptyTitle: 'Showcase URL is not configured',
    emptyText: 'Set it in the runtime config to preview the showcase here.',
};

/**
 * Width the showcase preview lays the site out at — the 1920 the Figma frames use — so its
 * own breakpoints never kick in; the page is then scaled down to the modal's width.
 */
export const SHOWCASE_PREVIEW_VIEWPORT_WIDTH: number = 1920;

/** Extra frame width, past any desktop scrollbar, clipped off to hide the site's scrollbar */
export const SHOWCASE_PREVIEW_SCROLLBAR_PX: number = 20;

/** Height of the browser bar above the framed site — keep in sync with `h-10` in the SCSS */
export const SHOWCASE_PREVIEW_CHROME_PX: number = 40;

/**
 * "+N" genres popover layout, copied from pantry's thumbnail "Tag Excess" popover so both
 * read the same: 220px wide, 6px below its tag, kept 8px inside the viewport, flipped above
 * the tag when its (max) height would run off the bottom.
 */
export const GENRE_POPOVER_WIDTH_PX: number = 220;
export const GENRE_POPOVER_MAX_HEIGHT_PX: number = 320;
export const GENRE_POPOVER_GAP_PX: number = 6;
export const GENRE_POPOVER_MARGIN_PX: number = 8;

/** Grace period for the pointer to travel from the tag onto the popover before it closes */
export const GENRE_POPOVER_HIDE_DELAY_MS: number = 150;

/** Slate outline + label of Figma's "Secondary Button" (pantry takes it as a string input) */
export const SECONDARY_OUTLINE_COLOR: string = '#586176';

/** Grey fill of the neutral buttons — reorder Cancel, disabled hero Edit (pantry string input) */
export const NEUTRAL_BUTTON_COLOR: string = '#e5e7eb';

/** Label of the neutral reorder Cancel button — Figma "Foreground/Primary" (pantry string input) */
export const NEUTRAL_BUTTON_TEXT_COLOR: string = '#091635';

/** Fill of the Edit Collection modal's Cancel — Figma "Primary Color/100" (pantry string input) */
export const MODAL_CANCEL_COLOR: string = '#e6e7ea';

/** Success modal heading after any collection change */
export const COLLECTION_UPDATED_TITLE: string = 'Collection Updated';

/** Success modal heading after a collection is deleted */
export const COLLECTION_DELETED_TITLE: string = 'Collection Deleted';

/** Success modal heading after a channel is removed from a collection */
export const CHANNEL_REMOVED_TITLE: string = 'Channel Removed';

/** BFF thumbnail width for hero stills — the featured tile spans the 4fr column */
export const HERO_THUMBNAIL_WIDTH: number = 800;

/** Accent outline + label of the details panel's Reorder / Edit (pantry string input) */
export const ACCENT_OUTLINE_COLOR: string = '#d10334';

/** Grid / list view toggle segments */
export const VIEW_OPTIONS: CollectionsViewOption[] = [
    {
        mode: 'grid',
        iconKey: SVG_ICONS.gridViewGlyph,
        testId: 'collections-view-grid',
    },
    { mode: 'list', iconKey: SVG_ICONS.listViewGlyph, testId: 'collections-view-list' },
];

/** List-view table columns (Figma "Data Tables") */
export const COLLECTIONS_TABLE_COLUMNS: CollectionsTableColumn[] = [
    { label: 'Drag', fixed: true },
    { label: 'Collection Name', fixed: false },
    { label: 'Channel Count', fixed: false },
    { label: 'Content Count', fixed: false },
    { label: 'Created by', fixed: false },
    { label: 'Show', fixed: false },
    { label: 'Actions', fixed: true },
];

/**
 * One skeleton table row's cells, matching {@link COLLECTIONS_TABLE_COLUMNS} and sized to the
 * real values: grip, a 12px name, two short counts, the creator, the 44×24 toggle, and the
 * two 14px action icons
 */
export const COLLECTIONS_TABLE_SKELETON_CELLS: CollectionsTableSkeletonCell[] = [
    { width: '14px', height: '14px', radius: '2px', fixed: true, center: true },
    { width: '140px', height: '12px', radius: '4px', fixed: false, center: false },
    { width: '20px', height: '12px', radius: '4px', fixed: false, center: false },
    { width: '24px', height: '12px', radius: '4px', fixed: false, center: false },
    { width: '96px', height: '12px', radius: '4px', fixed: false, center: false },
    { width: '44px', height: '24px', radius: '12px', fixed: false, center: false },
    { width: '38px', height: '14px', radius: '4px', fixed: true, center: false },
];

/** Details skeleton header actions: Show toggle, edit, delete */
export const DETAIL_ACTION_SKELETONS: CollectionsSkeletonBar[] = [
    { width: '113px', height: '40px', radius: '6px' },
    { width: '40px', height: '40px', radius: '4px' },
    { width: '40px', height: '40px', radius: '4px' },
];

/** Auto-scroll speed (px per frame) while dragging a collection row near the pane's edge — CDK's default is 2 */
export const COLLECTION_DRAG_AUTO_SCROLL_STEP: number = 10;

/** Collection rows revealed per page of the list; "Show More" adds another page */
export const COLLECTIONS_PER_PAGE: number = 10;

/** Channels each "See more" loads into a collection row; more than fit in view, so it scrolls */
export const CHANNELS_PER_ROW_PAGE: number = 7;

/** Channels per page of the details panel's channel list — each "Show More" adds this many */
export const DETAIL_CHANNELS_PAGE_SIZE: number = 10;

/** Pixels the tab scrolls down before the page folds its title and tab bar away */
export const SCROLL_COLLAPSE_OFFSET: number = 24;

/** How long a collection card slides to a typed-in position, in ms */
export const ROW_MOVE_DURATION_MS: number = 400;

/** "Search Channels" results come back in the collection's own channel order */
export const CHANNEL_SEARCH_SORT_BY: string = 'sequenceOrder';

/** Pause after the last keystroke in "Search Channels" before the API is queried */
export const DETAIL_SEARCH_DEBOUNCE_MS: number = 400;

/** Field the collections search matches against (`filters={"collectionName":{"_ilike":…}}`) */
export const COLLECTION_NAME_FIELD: string = 'collectionName';

/** Field "Search Channels" matches against (`filters={"channelName":…}`) */
export const CHANNEL_NAME_FIELD: string = 'channelName';

/** Field the collection rows are ordered by — their showcase position */
export const COLLECTIONS_SORT_BY: string = 'position';

/** Hero contents shown in the carousel: one featured tile plus four slim ones (Figma 4fr + 4×1fr) */
export const HERO_VISIBLE_COUNT: number = 5;

/** How long a featured hero image stays up before the carousel advances; videos advance on end */
export const HERO_IMAGE_DURATION_MS: number = 20_000;

/** Skeleton collection rows shown while the list loads */
export const COLLECTION_ROW_SKELETONS: number[] = [1, 2, 3];

/** Most skeleton rows drawn while filtering or searching — about one screen's worth */
export const COLLECTION_SKELETON_MAX_ROWS: number = 6;

/** Skeleton cards shown while the collection grid loads */
export const COLLECTION_CARD_SKELETONS: number[] = [1, 2, 3, 4, 5, 6];

/** Sibling skeleton bars per loading placeholder, sized to the real values (rendered in a loop) */
export const COLLECTION_SKELETON_BARS: CollectionsSkeletonBars = {
    cardHead: [
        { width: '80px', height: '16px', radius: '4px' },
        { width: '52px', height: '20px', radius: '6px' },
    ],
    cardStats: [
        { width: '44px', height: '12px', radius: '4px' },
        { width: '52px', height: '12px', radius: '4px' },
    ],
    detailTitle: [
        { width: '200px', height: '28px', radius: '4px' },
        { width: '160px', height: '18px', radius: '4px' },
    ],
    detailStat: [
        { width: '96px', height: '16px', radius: '4px' },
        { width: '32px', height: '16px', radius: '4px' },
    ],
    detailChannelInfo: [
        { width: '120px', height: '20px', radius: '4px' },
        { width: '64px', height: '20px', radius: '6px' },
    ],
    overviewContentInfo: [
        { width: '140px', height: '16px', radius: '4px' },
        { width: '44px', height: '16px', radius: '10px' },
    ],
};

/** A creator value containing whitespace is already a display name, not a user id */
export const DISPLAY_NAME_PATTERN: RegExp = /\s/;

/** Skeleton channel rows in the details panel — about one panel's worth of 64px rows */
export const COLLECTION_DETAIL_ROW_SKELETONS: number[] = [1, 2, 3, 4, 5, 6, 7];

/** Danger fill for the delete confirmation's Delete button (pantry takes it as a string input) */
export const DELETE_CONFIRM_COLOR: string = '#e73535';

/** Query param holding the collection selected for the details panel */
export const COLLECTION_ID_QUERY_PARAM: string = 'collectionId';

/** Seconds in a minute, for the channel card's runtime label */
export const SECONDS_PER_MINUTE: number = 60;

/** Seconds in an hour, for the channel card's runtime label */
export const SECONDS_PER_HOUR: number = 3600;

/** Group label on the Filter by active-filter chip ("Visibility: Shown") */
export const VISIBILITY_FILTER_CHIP_GROUP: string = 'Visibility';

/** Shown / Hidden rows of the Filter by dropdown */
export const VISIBILITY_FILTER_OPTIONS: CollectionVisibilityFilter[] = [
    { id: 'visibility:shown', label: 'Shown', isVisible: true },
    { id: 'visibility:hidden', label: 'Hidden', isVisible: false },
];
