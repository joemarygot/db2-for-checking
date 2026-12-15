/** Angular Imports */
import { HttpStatusCode } from '@angular/common/http';

/** Third Party Imports */
import { DropdownConfig, ErrorStateConfig, StepData } from '@ntv360/component-pantry';

/** Shared Imports */
import { TableColumn } from '@shared/interfaces';

/** Local Imports */
import { CreateScreenTextField, ScreenActionButton } from '../interfaces/create-screen.interface';
import {
    CloneScreenDraft,
    SingleScreenAssignLoadingCopy,
    SingleScreenAssignPickerCopy,
    SingleScreenAssignResultCopy,
    SingleScreenInfo,
    SingleScreenTextField,
    SingleScreenUnassignConfirmCopy,
    SingleScreenUnassignResultCopy,
} from '../interfaces/single-screen.interface';
import {
    CREATE_SCREEN_NAME_MAX_LENGTH,
    CREATE_SCREEN_TEXT_MAX_LENGTH,
} from './create-screen.constants';

/** Screen Information's free-text fields, in display order. */
export const SINGLE_SCREEN_TEXT_FIELDS: SingleScreenTextField[] = [
    {
        key: 'screenName',
        label: 'Screen Title',
        placeholder: 'Enter Screen Title',
        testId: 'single-screen-title-field',
    },
    {
        key: 'description',
        label: 'Description',
        placeholder: 'Enter Description',
        testId: 'single-screen-description-field',
    },
];

/** Header buttons before Save; Clone is only offered to admins. */
export const SINGLE_SCREEN_HEADER_BUTTONS: ScreenActionButton[] = [
    { action: 'clone', label: 'Clone Screen', icon: 'copy', testId: 'single-screen-clone' },
    { action: 'delete', label: 'Delete Screen', icon: 'trash', testId: 'single-screen-delete' },
];

/** License List buttons; Unassign Licenses is UI only for now. */
export const SINGLE_SCREEN_LICENSE_BUTTONS: ScreenActionButton[] = [
    {
        action: 'unassign',
        label: 'Unassign Licenses',
        icon: 'minus',
        testId: 'single-screen-unassign-licenses',
    },
    {
        action: 'assign',
        label: 'Assign Licenses',
        icon: 'plus',
        testId: 'single-screen-assign-licenses',
    },
];

/** Template canvas width, in px, when the template doesn't set one (pantry default) */
export const SINGLE_SCREEN_CANVAS_WIDTH: number = 1920;

/** Template canvas height, in px, when the template doesn't set one (pantry default) */
export const SINGLE_SCREEN_CANVAS_HEIGHT: number = 1080;

/** The two Change Template steps shown in the modal's progress bar */
export const CHANGE_TEMPLATE_STEPS: StepData[] = [
    { id: '1', label: 'Select Template' },
    { id: '2', label: 'Assign Playlist to Zones' },
];

/** Columns of the Change Template modal's template grid (Figma: 4) */
export const CHANGE_TEMPLATE_PICKER_COLUMNS: number = 4;

/** Width of the Change Template modal (Figma: 1400px); the pantry caps it at 90vw */
export const CHANGE_TEMPLATE_MODAL_WIDTH: string = '1400px';

/** Roles that may clone a screen, lower-cased with spaces and underscores removed */
export const SINGLE_SCREEN_CLONE_ROLES: string[] = ['admin', 'superadmin'];

/** Width of the Clone Screen modal (Figma: 658px) */
export const CLONE_SCREEN_MODAL_WIDTH: string = '658px';

/**
 * Copy of the page shown when the screen in the URL does not exist or was deleted. Passed through
 * `[config]`, since `<ntv-error-states>` ignores its separate title and message inputs.
 */
export const SINGLE_SCREEN_NOT_FOUND_CONFIG: ErrorStateConfig = {
    type: '404',
    title: 'Screen Not Found',
    message: 'This screen is no longer available. It may have been deleted.',
};

/** Statuses `GET /api/screens/:id` answers for an unknown, deleted or malformed screen id. */
export const SINGLE_SCREEN_NOT_FOUND_STATUSES: readonly number[] = [
    HttpStatusCode.NotFound,
    HttpStatusCode.BadRequest,
];

/**
 * Screen types the Screen Type dropdowns offer, matched case-insensitively against the type's
 * name. The others (Projection, LCD Display, LED Display) stay in the data but are hidden for now.
 */
export const SELECTABLE_SCREEN_TYPE_NAMES: readonly string[] = ['ad', 'menu', 'closed'];

/** The Clone Screen modal's text fields, matching Create Screen's Setup step */
export const CLONE_SCREEN_TEXT_FIELDS: CreateScreenTextField[] = [
    {
        key: 'screenName',
        label: 'Screen Name',
        placeholder: 'Enter Screen Name',
        testId: 'clone-screen-name',
        maxLength: CREATE_SCREEN_NAME_MAX_LENGTH,
    },
    {
        key: 'description',
        label: 'Description (Optional)',
        placeholder: 'ex. This screen is used for Medicine',
        testId: 'clone-screen-description',
        maxLength: CREATE_SCREEN_TEXT_MAX_LENGTH,
    },
];

/** Width of the Change Template confirmation (Figma: 500px) */
export const CHANGE_TEMPLATE_CONFIRM_WIDTH: string = '500px';

/** Assign Licenses picker copy. */
export const SINGLE_SCREEN_ASSIGN_PICKER: SingleScreenAssignPickerCopy = {
    title: 'Assign Licenses',
    subtitle: 'Check the license/s you want to assign',
    submitText: 'Assign Licenses',
    emptyText: 'No licenses available to assign.',
};

/** Loading modal copy shown while the Play Where rules are applied to the assigned licenses. */
export const SINGLE_SCREEN_ASSIGN_LOADING: SingleScreenAssignLoadingCopy = {
    title: 'Blacklisting',
    message: 'Applying Blacklist Properties, Please wait..',
};

/** Result modal copy after an Assign Licenses request. */
export const SINGLE_SCREEN_ASSIGN_RESULT: SingleScreenAssignResultCopy = {
    successTitle: 'License Assignment Successful',
    successMessage: 'The selected license/s have been successfully assigned to this screen',
    errorTitle: 'License Assignment Failed',
    errorMessage: 'The licenses could not be assigned. Try again.',
    conflictMessage: 'One or more selected licenses already play another screen.',
};

/** Unassign Licenses picker copy. */
export const SINGLE_SCREEN_UNASSIGN_PICKER: SingleScreenAssignPickerCopy = {
    title: 'Unassign Licenses',
    subtitle: 'Check the licenses you want to unassign',
    submitText: 'Unassign Licenses',
    emptyText: 'No licenses to unassign.',
};

/** Unassign License confirmation modal copy. */
export const SINGLE_SCREEN_UNASSIGN_CONFIRM: SingleScreenUnassignConfirmCopy = {
    title: 'Unassign License',
    message:
        'This will remove all screen data associated with this license. Are you sure you want to continue?',
    confirmText: 'Proceed',
    cancelText: 'Cancel',
};

/** Loading modal copy shown while the checked licenses are unassigned. */
export const SINGLE_SCREEN_UNASSIGN_LOADING: SingleScreenAssignLoadingCopy = {
    title: 'Unassigning Licenses',
    message: 'Removing the selected license/s, Please wait..',
};

/** Result modal copy after an Unassign Licenses request. */
export const SINGLE_SCREEN_UNASSIGN_RESULT: SingleScreenUnassignResultCopy = {
    successTitle: 'License/s Unassigned',
    successMessage: 'The selected license/s have been successfully unassigned.',
    errorTitle: 'License Unassignment Failed',
    errorMessage: 'The licenses could not be unassigned. Try again.',
};

/** Shortest time, in ms, the Blacklisting modal stays up so a fast request doesn't flash it. */
export const SINGLE_SCREEN_ASSIGN_MIN_LOADING_MS: number = 1500;

/** Page size used to read every license of the screen's host. */
export const SINGLE_SCREEN_HOST_LICENSE_PAGE_SIZE: number = 100;

/**
 * Height of the License List's scroll area: what its 545px card leaves after the 20px padding,
 * the heading row, the 16px gaps and the card's "Showing X of Y items" footer. A fixed height,
 * rather than the table's fill mode, so every loaded row can be scrolled to.
 */
export const SINGLE_SCREEN_LICENSE_TABLE_HEIGHT: string = '405px';

/** Licenses the License List loads per page; Show More loads the next page. */
export const SINGLE_SCREEN_LICENSE_PAGE_SIZE: number = 10;

/** Most `getTelemetry` requests the License List keeps in flight at once. */
export const SINGLE_SCREEN_TELEMETRY_CONCURRENCY: number = 3;

/** Speed, in Mbps, below which an Internet Speed reading is painted as slow. */
export const SINGLE_SCREEN_LOW_SPEED_MBPS: number = 5;

/** Opacity of the Internet Speed badge's fill, tinted from its text colour. */
export const SINGLE_SCREEN_SPEED_BG_OPACITY: number = 0.12;

/** License status listed in the Change Template confirmation */
export const SINGLE_SCREEN_ACTIVE_LICENSE_STATUS: string = 'Active';

/** Status of a license whose device is offline or not playing. */
export const SINGLE_SCREEN_INACTIVE_LICENSE_STATUS: string = 'Inactive';

/** Status of a license with no host assigned, whatever its device reports. */
export const SINGLE_SCREEN_UNASSIGNED_LICENSE_STATUS: string = 'Unassigned';

/** Colour of the status dot beside a license key, per license status. */
export const SINGLE_SCREEN_LICENSE_STATUS_COLORS: Record<string, string> = {
    Active: '#8DCB2C',
    Pending: '#F97316',
    Inactive: '#EF4444',
    Unassigned: '#94A3B8',
};

/** Colour of an Internet Speed reading at or above {@link SINGLE_SCREEN_LOW_SPEED_MBPS}. */
export const SINGLE_SCREEN_HEALTHY_SPEED_COLOR: string = '#3ADB30';

/** Colour of an Internet Speed reading below {@link SINGLE_SCREEN_LOW_SPEED_MBPS}. */
export const SINGLE_SCREEN_LOW_SPEED_COLOR: string = '#E73535';

/**
 * Marks a License List column as sortable. The pantry table draws its header sort arrow only for
 * a column with `filter` and `filterType: 'date'` (the type routes it to the sort-only branch;
 * it carries no date meaning), on a table with `[sortArrows]="true"`.
 */
const SINGLE_SCREEN_SORTABLE = { filter: true, filterType: 'date' } as const;

/** License List columns, matching the Figma table. */
export const SINGLE_SCREEN_LICENSE_COLUMNS: TableColumn[] = [
    {
        field: 'licenseKey',
        header: 'License Key',
        width: '260px',
        noCapitalize: true,
        ...SINGLE_SCREEN_SORTABLE,
    },
    { field: 'alias', header: 'Alias', width: '150px', ...SINGLE_SCREEN_SORTABLE },
    {
        field: 'internetType',
        header: 'Internet Type',
        width: '130px',
        noCapitalize: true,
        ...SINGLE_SCREEN_SORTABLE,
    },
    { field: 'internetSpeed', header: 'Internet Speed', width: '120px' },
    { field: 'action', header: 'Action', width: '80px' },
];

/** API `sortBy` path behind each sortable License List column. */
export const SINGLE_SCREEN_LICENSE_SORT_FIELDS: Record<string, string> = {
    licenseKey: 'licenseKey',
    alias: 'alias',
    internetType: 'internetMetric.internetType',
};

/** Screen Type dropdown config: fills its column at the 40px input height. */
export const SINGLE_SCREEN_TYPE_CONFIG: Partial<DropdownConfig> = {
    placeholder: 'Select',
    fullWidth: true,
    size: 'md',
    minWidth: '0',
    maxWidth: 'none',
};

/**
 * Builds an empty Screen Information draft.
 *
 * @returns A draft with every editable field blank.
 */
export function createEmptyScreenInfo(): SingleScreenInfo {
    return {
        screenName: '',
        description: '',
        screenTypeId: '',
        ownerId: '',
        hostLocationId: '',
        notes: '',
    };
}

/**
 * Builds an empty Clone Screen draft.
 *
 * @returns A draft with every field blank and the demo tag off.
 */
export function createEmptyCloneScreenDraft(): CloneScreenDraft {
    return {
        screenName: '',
        description: '',
        screenTypeId: '',
        dealerId: '',
        hostId: '',
        isDemo: false,
    };
}
