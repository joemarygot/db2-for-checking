import { StepData } from '@ntv360/component-pantry';
import { Tab } from '@shared';

/**
 * Add content stepper steps
 */
export const ADD_CONTENT_STEPS: StepData[] = [
    {
        id: '1',
        label: 'Select Assets',
    },
    {
        id: '2',
        label: 'Preview',
    },
    {
        id: '3',
        label: 'Settings',
    },
];

/**
 * Tab id of the "Channels" tab — the only one backed by the channels API rather than the media
 * library, and the one dropped from {@link ADD_CONTENT_SELECT_ASSETS_TAB} for a single content.
 */
export const ADD_CONTENT_CHANNELS_TAB_ID: number = 2;

/** Tab id of the "Assigned to Dealer" tab — the one scoped by the playlist owner's dealer id */
export const ADD_CONTENT_ASSIGNED_TO_DEALER_TAB_ID: number = 0;

/** Tab id of the "Floating Contents" tab — the one backed by {@link MediaLibraryService.getFloatingContents} */
export const ADD_CONTENT_FLOATING_TAB_ID: number = 1;

/**
 * Tab id of the "Programmatic Content" tab — the active ad vendors from
 * {@link ProgrammaticService.getVendors}. Only shown where a picker asks for it (Configure Slot).
 */
export const ADD_CONTENT_PROGRAMMATIC_TAB_ID: number = 3;

/**
 * Metadata key a programmatic vendor's tile carries its vendor id under, so a host reading the
 * picker's draft can tell a vendor pick from a media pick.
 */
export const PROGRAMMATIC_VENDOR_ID_KEY: string = 'programmaticVendorId';

/** Tab id of the "Widgets" tab: the widget feeds of the playlist's dealer. */
export const ADD_CONTENT_WIDGETS_TAB_ID: number = 4;

/** Metadata key a widget feed's tile carries its feed id under, so it is added as a widget. */
export const WIDGET_FEED_ID_KEY: string = 'widgetFeedId';

/** Metadata key a widget feed's tile carries its widget kind under. */
export const WIDGET_KIND_KEY: string = 'widgetKind';

/** Channel360 showcase opened in a new tab by the Add Content modal's "Explore Channels" link */
export const EXPLORE_CHANNELS_URL: string = 'https://channel360-dev.n-compass.online/';

/** Step 0 note of the Add Content modal for a block, which needs exactly one channel */
export const ADD_CONTENT_BLOCK_NOTE: string =
    'Channel required. Only one (1) channel can be selected per block.';

/** Modify Block's channel note under the picker. */
export const MODIFY_BLOCK_NOTE: string =
    'Channel required. Only one (1) channel can be selected per block.';

/** Records per page the select-assets picker requests, for both media contents and channels */
export const ADD_CONTENT_PAGE_LIMIT: number = 30;

/**
 * Single playlist add content select asset step tabs, in Figma's order — Channels, Assigned to
 * Dealer, Floating Contents, then Programmatic Content (Configure Slot only). Ids are not positional;
 * the fetch logic keys off them.
 */
export const ADD_CONTENT_SELECT_ASSETS_TAB: { id: number; label: string; iconKey: string }[] = [
    {
        id: 2,
        label: 'Channels',
        iconKey: 'globe',
    },
    {
        id: 0,
        label: 'Assigned to Dealer',
        iconKey: 'users',
    },
    {
        id: 1,
        label: 'Floating Contents',
        iconKey: 'ghost',
    },
    {
        id: 4,
        label: 'Widgets',
        iconKey: 'puzzle-piece',
    },
    {
        id: 3,
        label: 'Programmatic Content',
        iconKey: 'code',
    },
];

/** Single playlist add content settings step tabs */
export const ADD_CONTENT_SETTINGS_TAB: { id: number; label: string; iconKey: string }[] = [
    {
        id: 0,
        label: 'Basics',
        iconKey: 'settings',
    },
    {
        id: 1,
        label: 'Play Where',
        iconKey: 'paper-plane',
    },
    {
        id: 2,
        label: 'Content Schedule',
        iconKey: 'clock',
    },
];

/** Single playlist add content setting step sub-tabs */
export const ADD_CONTENT_SETTINGS_SUB_TAB: Tab[] = [
    {
        id: '0',
        label: 'Default Play',
        iconKey: 'settings',
    },
    {
        id: '1',
        label: 'Custom Schedule',
        iconKey: 'paper-plane',
    },
    {
        id: '2',
        label: 'Do Not Play',
        iconKey: 'clock',
    },
];
