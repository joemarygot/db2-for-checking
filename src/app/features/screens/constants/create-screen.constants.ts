/** Third Party Imports */
import {
    AutocompleteConfig,
    ButtonConfig,
    DropdownConfig,
    StepData,
} from '@ntv360/component-pantry';

/** Local Imports */
import {
    CreateScreenPublishDraft,
    CreateScreenSetup,
    CreateScreenTextField,
} from '../interfaces/create-screen.interface';

/** The three Create Screen steps shown in the progress bar. */
export const CREATE_SCREEN_STEPS: StepData[] = [
    { id: '1', label: 'Setup' },
    { id: '2', label: 'Assign Playlist to Zones' },
    { id: '3', label: 'Publish to Licenses' },
];

/** Label of the last step for a demo screen, which has no licenses to publish to. */
export const CREATE_SCREEN_DEMO_LAST_STEP_LABEL: string = 'Preview';

/** Character limit for the Description field. */
export const CREATE_SCREEN_TEXT_MAX_LENGTH: number = 90;

/** Character limit for the Screen Name field. */
export const CREATE_SCREEN_NAME_MAX_LENGTH: number = 90;

/** The Setup step's text fields, in display order. */
export const CREATE_SCREEN_TEXT_FIELDS: CreateScreenTextField[] = [
    {
        key: 'screenName',
        label: 'Screen Name',
        placeholder: 'Enter Screen Name',
        testId: 'create-screen-setup-screen-name',
        maxLength: CREATE_SCREEN_NAME_MAX_LENGTH,
    },
    {
        key: 'description',
        label: 'Description (Optional)',
        placeholder: 'ex. This screen is used for Medicine',
        testId: 'create-screen-setup-description',
        maxLength: CREATE_SCREEN_TEXT_MAX_LENGTH,
    },
];

/** Page size for the Dealer Business Name search. */
export const CREATE_SCREEN_DEALER_PAGE_SIZE: number = 20;

/**
 * Most options the dealer and host autocompletes draw. The pantry's default of 10 hides every
 * page after the first, so infinite scroll would keep fetching without the list growing.
 */
export const CREATE_SCREEN_AUTOCOMPLETE_MAX_ITEMS: number = 10000;

/** Page size for the templates request; the API's default of 10 would cut the list short. */
export const CREATE_SCREEN_TEMPLATE_LIMIT: number = 100;

/**
 * Template names the Choose Template picker offers, in display order. The templates API also
 * returns test and legacy layouts, which must not be selectable. Matched case-insensitively.
 */
export const CREATE_SCREEN_ALLOWED_TEMPLATES: string[] = [
    'NCT Standard Template',
    '1920x360',
    '4K FS Template',
    'Mainshow With Banner',
    'Mainshow with Banner V2',
    'Fullscreen',
    'Standard Template v2',
    'NTV Standard Template',
    'Main With Ticker',
    'Main With Sidebar',
    'Quad Split',
    'Menu Board Wide',
];

/** How long one page of the dealer search may take before it is given up on, in milliseconds. */
export const CREATE_SCREEN_DEALER_PAGE_TIMEOUT_MS: number = 20000;

/** Dealer fields the Dealer Business Name search matches against. */
export const CREATE_SCREEN_DEALER_SEARCH_FIELDS: string[] = [
    'clientInformation.alias',
    'clientInformation.businessName',
];

/**
 * Screen Type dropdown config: fills the column at the 40px input height, without the
 * pantry's default width clamps.
 */
export const CREATE_SCREEN_TYPE_CONFIG: Partial<DropdownConfig> = {
    placeholder: 'Select',
    fullWidth: true,
    size: 'md',
    minWidth: '0',
    maxWidth: 'none',
};

/** Dealer Business Name search config. */
export const CREATE_SCREEN_DEALER_CONFIG: Partial<AutocompleteConfig> = {
    placeholder: 'Enter Dealer Name',
    searchable: true,
    clearable: true,
    maxDisplayItems: CREATE_SCREEN_AUTOCOMPLETE_MAX_ITEMS,
};

/** Title of the Mark Screen as Demo confirmation. */
export const CREATE_SCREEN_DEMO_MODAL_TITLE: string = 'Mark Screen as Demo';

/** Body of the Mark Screen as Demo confirmation. */
export const CREATE_SCREEN_DEMO_MODAL_MESSAGE: string =
    'Demo screens aren’t tied to a specific dealer, host, or license, so those fields will be disabled for this screen. Are you sure you want to continue?';

/** Look of Proceed / Publish Screen: the pantry primary button (greys out while disabled). */
export const CREATE_SCREEN_PRIMARY_BUTTON: Partial<ButtonConfig> = { variant: 'primary' };

/**
 * Flat #E6E7EA fill for Back. Routed through `color: 'custom'` with the gradient off — a plain
 * CSS background can't override the pantry's gradient.
 */
export const CREATE_SCREEN_SECONDARY_BUTTON: Partial<ButtonConfig> = {
    variant: 'primary',
    color: 'custom',
    customColor: '#e6e7ea',
    gradient: false,
};

/** Navy label on the flat Back button. */
export const CREATE_SCREEN_SECONDARY_TEXT_COLOR: string = '#091635';

/**
 * Builds an empty Setup draft.
 *
 * @returns A fresh draft with every field blank and the demo tag off.
 */
export function createEmptyScreenSetup(): CreateScreenSetup {
    return {
        screenName: '',
        description: '',
        screenType: '',
        dealerId: '',
        templateId: '',
        isDemo: false,
    };
}

/** Widths the playlist picker's skeleton rows cycle through, so they read as names of varied length. */
export const CREATE_SCREEN_SKELETON_WIDTHS: string[] = ['60%', '40%', '50%'];

/** Page size for the playlist picker's paged fetch. */
export const CREATE_SCREEN_PLAYLIST_PAGE_SIZE: number = 20;

/** Most playlist items, Blocks included, loaded for a playlist; covers every step's preview. */
export const CREATE_SCREEN_PLAYLIST_CONTENT_LIMIT: number = 9;

/** Most items the Assign Playlist step's content preview shows. */
export const CREATE_SCREEN_ASSIGN_PREVIEW_LIMIT: number = 9;

/** Sub header under the screen name on the last step when the screen has no description. */
export const CREATE_SCREEN_PUBLISH_DEFAULT_SUBTITLE: string =
    'Preview of how this screen will play.';

/** Most items the Publish step's content preview shows. */
export const CREATE_SCREEN_PUBLISH_PREVIEW_LIMIT: number = 6;

/** `sessionStorage` key of the Create Screen draft that survives a page refresh. */
export const CREATE_SCREEN_DRAFT_STORAGE_KEY: string = 'create-screen-draft';

/** Page size for the Host search. */
export const CREATE_SCREEN_HOST_PAGE_SIZE: number = 20;

/** Most licenses loaded for the chosen host and for the unassigned list. */
export const CREATE_SCREEN_LICENSE_LIMIT: number = 100;

/** Host search config in the Publish step. */
export const CREATE_SCREEN_HOST_CONFIG: Partial<AutocompleteConfig> = {
    placeholder: 'Enter Host Name',
    searchable: true,
    clearable: true,
    maxDisplayItems: CREATE_SCREEN_AUTOCOMPLETE_MAX_ITEMS,
};

/**
 * An empty Publish step draft.
 *
 * @returns No host, no licenses and no dates.
 */
export function createEmptyPublishDraft(): CreateScreenPublishDraft {
    return {
        hostId: '',
        hostName: '',
        selectedLicenseIds: [],
        licenseIdsToAssignToHost: [],
        installDates: {},
    };
}

/** Most licenses one Generate License request can create. */
export const CREATE_SCREEN_MAX_GENERATED_LICENSES: number = 50;

/** Fewest licenses one Generate Licenses request can create. */
export const CREATE_SCREEN_MIN_GENERATED_LICENSES: number = 1;

/** Fewest milliseconds the Generate button spins before the success toast, as in the host flow. */
export const CREATE_SCREEN_GENERATE_MIN_LOADING_MS: number = 2000;
