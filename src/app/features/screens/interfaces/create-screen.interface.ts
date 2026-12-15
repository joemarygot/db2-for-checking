/** Third Party Imports */
import { ButtonConfig, PlaylistContent, ScreenTemplateDefinition } from '@ntv360/component-pantry';

/** Shared Imports */
import { BlockCardItem } from '@shared/components';
import { SVG_ICONS } from '@shared/constants';

/**
 * Draft model behind the Create Screen Setup step (step 1).
 *
 * @remarks
 * Owned by the Create Screen page so it outlives step changes: going Back keeps whatever was
 * entered, per UAC 2.
 */
export interface CreateScreenSetup {
    /** Screen name — required. */
    screenName: string;
    /** Free-text description — optional. */
    description: string;
    /** Raw screen-type `name` from `/api/screen-types` — required. */
    screenType: string;
    /** Owner id of the chosen dealer — required. */
    dealerId: string;
    /** Id of the chosen layout template — required. */
    templateId: string;
    /** Whether the screen is tagged as a demo screen. */
    isDemo: boolean;
}

/**
 * The playlist assigned to one template zone in the Assign Playlist to Zones step (step 2).
 */
export interface CreateScreenZoneAssignment {
    /** Id of the assigned playlist. */
    playlistId: string;
    /** Display name of the assigned playlist, kept so the zone list can show it without a fetch. */
    playlistName: string;
}

/**
 * A playlist item in the Assign Playlist content preview: the pantry's content shape, plus what
 * a Block needs to read as one.
 */
export interface CreateScreenPreviewContent extends PlaylistContent {
    /** Whether the item is a Block rather than a single media or channel entry. */
    isBlock?: boolean;
    /** Number of entries inside the Block. */
    blockItemCount?: number;
    /** The Block's entries, as `app-block-card` draws them. */
    blockItems?: BlockCardItem[];
}

/**
 * What the Publish to Licenses step (step 3) has collected: the host, the licenses that will play
 * the screen and their installation dates.
 */
export interface CreateScreenPublishDraft {
    /** Host location the screen is installed at, or empty until one is picked. */
    hostId: string;
    /** Name of that host, shown in the host picker again after a refresh. */
    hostName: string;
    /** Ids of the licenses that will play the screen. */
    selectedLicenseIds: string[];
    /** The picked licenses that belong to no host yet; the create screen API assigns them to it. */
    licenseIdsToAssignToHost: string[];
    /** Installation date (`YYYY-MM-DD`) per license id. */
    installDates: Record<string, string>;
}

/**
 * A license offered in the Publish step.
 */
export interface CreateScreenLicenseRow {
    /** License id. */
    licenseId: string;
    /** The license key shown in the row. */
    licenseKey: string;
    /** Whether the license already plays a screen, so it can't be picked here. */
    hasScreen: boolean;
    /** Whether the license already belongs to the chosen host. */
    atHost: boolean;
}

/**
 * A text field of the Setup step, drawn from a list.
 */
export interface CreateScreenTextField {
    /** The form field it edits. */
    key: 'screenName' | 'description';
    /** Field label. */
    label: string;
    /** Placeholder text. */
    placeholder: string;
    /** `data-testid` of the field. */
    testId: string;
    /** Maximum characters the input accepts. */
    maxLength: number;
}

/**
 * A button in a row of buttons drawn from a list (the Create Screen footer, the Single Screen
 * header and License List actions).
 */
export interface ScreenActionButton {
    /** Action the button triggers, passed back to the page's click handler. */
    action: string;
    /** Button label. */
    label: string;
    /** Sprite icon key drawn after the label, if any. */
    icon?: keyof typeof SVG_ICONS;
    /** Pantry button look. */
    config?: Partial<ButtonConfig>;
    /** Label colour, or empty for the look's default. */
    textColor?: string;
    /** Whether the button is disabled. */
    disabled?: boolean;
    /** Whether the button shows its spinner. */
    loading?: boolean;
    /** Extra modifier class on the button. */
    modifier?: string;
    /** `data-testid` of the button. */
    testId: string;
}

/**
 * Everything the Create Screen page keeps in `sessionStorage`, so a refresh puts the user back
 * where they were instead of at an empty step 1.
 */
export interface CreateScreenDraft {
    /** Zero-based index of the active step. */
    step: number;
    /** The Setup step's form values. */
    setup: CreateScreenSetup;
    /** Business name of the chosen dealer, shown again in the dealer picker. */
    dealerName: string;
    /** Template picked in step 1. */
    template: ScreenTemplateDefinition | null;
    /** Playlist assigned to each zone, keyed by zone id. */
    assignments: Record<string, CreateScreenZoneAssignment>;
    /** The Publish step's host, licenses and dates. */
    publish?: CreateScreenPublishDraft;
}
