import { TabHeader } from '@ntv360/component-pantry';
import { TableToolbarButton } from '@shared';

/** Tab headers rendered by the Playlists module's tab switcher. */
export const PLAYLISTS_MODULE_TABS: TabHeader[] = [
    { label: 'Playlists', value: 'playlists' },
    { label: 'Blocks', value: 'blocks' },
];

/**
 * Name of the `tab` query param's value for the Blocks tab. The Playlists tab (index 0) is the
 * default and is represented by the param being absent, mirroring `channels.component.ts`.
 */
export const BLOCKS_TAB_QUERY_VALUE: string = 'blocks';

/**
 * Toolbar buttons for the Playlist Data table.
 *
 * @remarks
 * Export is UI-only for now (no wired export flow yet); Bulk Delete stays hidden since the
 * playlists table doesn't enable row selection (`hasCheckBox`).
 */
export const TOOLBAR_BUTTONS: TableToolbarButton[] = [
    {
        buttonName: 'Export',
        icon: 'export',
        variant: 'accent',
    },
];

export const TOOLBAR_BUTTONS_SINGLE_PLAYLIST: TableToolbarButton[] = [
    {
        buttonName: 'Mark All',
        icon: 'outline-check',
        variant: 'primary',
        disabled: true,
    },
    {
        buttonName: 'Bulk Modify',
        icon: 'settings',
        variant: 'accent',
        disabled: true,
    },
    {
        buttonName: 'Bulk Delete',
        icon: 'outline-trash',
        variant: 'primary',
        disabled: true,
    },
];

export const VIEW_CONTROLS_BUTTON = [
    {
        icon: 'grid-view',
        action: 'grid',
    },
    {
        icon: 'list-view',
        action: 'list',
    },
];

/**
 * Layout constant for the fill-information step input fields
 */
export const FILL_INFORMATION_STEP_INPUTS = [
    {
        id: 'playlistName',
        label: 'Playlist Name',
        type: 'text',
        placeholder: 'Enter playlist name',
        required: true,
    },
    {
        id: 'playlistDescription',
        label: 'Playlist Description',
        type: 'text',
        placeholder: 'Enter playlist description',
        required: true,
    },
    {
        id: 'assignToDealer',
        label: 'Assign to Dealer',
        type: 'autocomplete',
        placeholder: 'Select dealer',
        required: true,
    },
];

/**
 * Tabs for the create playlist step - select assets
 */
export const SELECT_ASSETS_STEP_TABS = [
    {
        id: 'assignedToDealer',
        label: 'Assigned to Dealer',
        iconKey: 'play',
        iconSize: 14,
    },
    {
        id: 'floatingContents',
        label: 'Floating Contents',
    },
    {
        id: 'channelContents',
        label: 'Channels',
        iconKey: 'play',
        iconSize: 14,
    },
];

/**
 * Layout constant for the create playlist modal input fields.
 * Mirrors the fill-information step, minus the stepper — description is optional here.
 */
export const CREATE_PLAYLIST_MODAL_INPUTS = [
    {
        id: 'playlistName',
        label: 'Playlist Name',
        type: 'text',
        placeholder: 'Ex. NCTV Playlist',
        required: true,
    },
    {
        id: 'playlistDescription',
        label: 'Description (Optional)',
        type: 'text',
        placeholder: 'Description...',
        required: false,
    },
    {
        id: 'assignToDealer',
        label: 'Assign to Dealer',
        type: 'autocomplete',
        placeholder: 'Search Dealer Name',
        required: true,
    },
];

/**
 * Layout constant for the create playlist modal footer buttons.
 * Rendered in order; `className` carries the per-button style hook and is empty when none applies.
 */
export const CREATE_PLAYLIST_MODAL_ACTIONS = [
    {
        id: 'cancel',
        label: 'Cancel',
        className: '',
        testId: 'create-playlist-cancel-btn',
    },
    {
        id: 'create',
        label: 'Create',
        className: 'create-playlist-modal__submit',
        testId: 'create-playlist-submit-btn',
    },
] as const;

/** Footer button identifiers accepted by the create playlist modal action handler. */
export type CreatePlaylistModalActionId = (typeof CREATE_PLAYLIST_MODAL_ACTIONS)[number]['id'];
