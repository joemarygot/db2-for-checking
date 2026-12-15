/** Third Party Imports */
import { AutocompleteConfig, TimePickerConfig, TimeValue } from '@ntv360/component-pantry';

/** Local Imports */
import {
    BulkDayOption,
    BusinessHourWeekday,
    EditHostConfirmCopy,
    EditHostErrorCopy,
    EditHostSuccessCopy,
    EditHostTab,
} from '../interface';

/** `statusId` the API uses for an active host. */
export const HOST_ACTIVE_STATUS_ID: number = 1;

/** `statusId` the API uses for an inactive host. */
export const HOST_INACTIVE_STATUS_ID: number = 2;

/** Tabs of the Edit Host modal. */
export const EDIT_HOST_TABS: readonly EditHostTab[] = [{ label: 'Details' }, { label: 'Hours' }];

/** Page size for the dealer lookup behind the Dealer Business Name field. */
export const DEALER_LOOKUP_LIMIT: number = 9999;

/** Page size for a category name search (returns every match). */
export const CATEGORY_SEARCH_LIMIT: number = 10000;

/** Max length of the free-text Details fields; mirrors the Create Host form. */
export const EDIT_HOST_MAX_TEXT_LENGTH: number = 100;

/** Max length of the Contact Number field; mirrors the Create Host form. */
export const EDIT_HOST_CONTACT_NUMBER_LENGTH: number = 10;

/** Max length of the Zip Code field, fitting a spaced Canadian code (A1A 1A1). */
export const EDIT_HOST_ZIP_CODE_LENGTH: number = 7;

/** Largest absolute latitude, in degrees. */
export const EDIT_HOST_LATITUDE_LIMIT: number = 90;

/** Largest absolute longitude, in degrees. */
export const EDIT_HOST_LONGITUDE_LIMIT: number = 180;

/** Characters the Contact Number field accepts while typing. */
export const EDIT_HOST_DIGITS_PATTERN: RegExp = /^\d*$/;

/** Partial decimal coordinate the Latitude/Longitude fields accept while typing (e.g. `-`, `14.`). */
export const EDIT_HOST_COORDINATE_PATTERN: RegExp = /^-?\d*\.?\d*$/;

/** Characters the Zip Code field accepts while typing (US digits or Canadian letters/space). */
export const EDIT_HOST_ZIP_CODE_PATTERN: RegExp = /^[A-Za-z0-9 ]*$/;

/** Minutes in a day; pushes an overnight range's close past midnight for the overlap check. */
export const MINUTES_PER_DAY: number = 1440;

/** Hours tab error for a range that opens and closes at the same time; matches Bulk Edit. */
export const HOURS_SAME_TIME_ERROR: string = 'Opening and closing hours cannot be the same';

/** Hours tab error for a day whose ranges overlap; matches Create Host. */
export const HOURS_OVERLAP_ERROR: string = 'Overlapping time ranges';

/** Cap lifted so every scroll-paged option renders in the async autocompletes. */
export const AUTOCOMPLETE_MAX_DISPLAY_ITEMS: number = 10000;

/** Autocomplete config for reassigning the host's dealer. */
export const EDIT_HOST_DEALER_CONFIG: Partial<AutocompleteConfig> = {
    placeholder: 'Select dealer',
    searchable: true,
    clearable: true,
};

/** Autocomplete config for the Category field. */
export const EDIT_HOST_CATEGORY_CONFIG: Partial<AutocompleteConfig> = {
    placeholder: 'Select category',
    searchable: true,
    clearable: true,
    maxDisplayItems: AUTOCOMPLETE_MAX_DISPLAY_ITEMS,
};

/** Autocomplete config for the City field. */
export const EDIT_HOST_CITY_CONFIG: Partial<AutocompleteConfig> = {
    placeholder: 'Select city',
    searchable: true,
    clearable: false,
    maxDisplayItems: AUTOCOMPLETE_MAX_DISPLAY_ITEMS,
};

/** Autocomplete config for the Timezone field. */
export const EDIT_HOST_TIMEZONE_CONFIG: Partial<AutocompleteConfig> = {
    placeholder: 'Select timezone',
    searchable: true,
    clearable: false,
};

/** Hours tab row and saved business hours day order, Sunday first; the index is the day's `id`. */
export const WEEK_DAYS: readonly BusinessHourWeekday[] = [
    { code: 'SUN', name: 'Sunday' },
    { code: 'MON', name: 'Monday' },
    { code: 'TUE', name: 'Tuesday' },
    { code: 'WED', name: 'Wednesday' },
    { code: 'THU', name: 'Thursday' },
    { code: 'FRI', name: 'Friday' },
    { code: 'SAT', name: 'Saturday' },
];

/** Time picker config shared by the Hours tab and the Bulk Edit popup. */
export const EDIT_HOST_PICKER_CONFIG: Partial<TimePickerConfig> = { border: true, size: 'sm' };

/** Opening time a newly opened day or added range starts with. */
export const DEFAULT_OPEN_TIME: TimeValue = { hours: 0, minutes: 0 };

/** Closing time a newly opened day or added range starts with. */
export const DEFAULT_CLOSE_TIME: TimeValue = { hours: 12, minutes: 0 };

/** Start of an open-24h day. */
export const OPEN_ALL_DAY: TimeValue = { hours: 0, minutes: 0 };

/** End of an open-24h day. */
export const CLOSE_ALL_DAY: TimeValue = { hours: 23, minutes: 59 };

/** Bulk Edit day chips, Sunday first as in the design. */
export const BULK_DAYS: readonly BulkDayOption[] = [
    { code: 'SUN', short: 'Su' },
    { code: 'MON', short: 'Mo' },
    { code: 'TUE', short: 'Tu' },
    { code: 'WED', short: 'We' },
    { code: 'THU', short: 'Th' },
    { code: 'FRI', short: 'Fr' },
    { code: 'SAT', short: 'Sa' },
];

/** Bulk Edit validation message when opening and closing are the same time. */
export const BULK_TIME_ERROR: string = 'Opening and closing hours cannot be the same';

/** Bulk Edit preview text before any day is selected. */
export const BULK_PREVIEW_NO_DAYS: string = 'Select days to preview their hours';

/** Bulk Edit preview label for closed days. */
export const BULK_PREVIEW_CLOSED: string = 'Closed';

/** Bulk Edit preview label for open-24h days. */
export const BULK_PREVIEW_OPEN_24H: string = 'Open 24 hours';

/** Bulk Edit preview suffix for hours that close after midnight. */
export const BULK_PREVIEW_NEXT_DAY: string = '(next day)';

/** Copy for the warning raised when the Active toggle is switched off. */
export const DEACTIVATE_HOST_COPY: EditHostConfirmCopy = {
    title: 'Deactivate Host?',
    message:
        'This action will pause content playback and disable all screens assigned to this host. ' +
        'Do you want to continue?',
    confirmText: 'Deactivate',
    cancelText: 'Cancel',
};

/** Copy for the warning raised when the Active toggle is switched back on. */
export const ACTIVATE_HOST_COPY: EditHostConfirmCopy = {
    title: 'Activate Host?',
    message:
        'This action will activate this host and resume broadcasting content to their ' +
        'assigned screens. Do you want to continue?',
    confirmText: 'Activate',
    cancelText: 'Cancel',
};

/** Flat red fill on the Deactivate confirm button. */
export const DEACTIVATE_CONFIRM_COLOR: string = '#e73535';

/** Copy for the confirmation raised by Update. */
export const UPDATE_HOST_COPY: EditHostConfirmCopy = {
    title: 'Update Host Details',
    message: 'Are you sure you want to proceed?',
    confirmText: 'Continue',
    cancelText: 'Cancel',
};

/** Copy for the success modal shown once an update lands. */
export const UPDATE_HOST_SUCCESS_COPY: EditHostSuccessCopy = {
    title: 'Host Details Updated!',
    message: 'Your changes have been saved',
    confirmText: 'Ok',
};

/** Copy for the toast raised when an update fails. */
export const UPDATE_HOST_ERROR_COPY: EditHostErrorCopy = {
    title: 'Update failed',
    fallbackMessage: 'The host could not be updated. Please try again.',
};
