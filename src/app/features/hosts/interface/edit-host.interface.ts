/** Third Party Imports */
import { TimeValue } from '@ntv360/component-pantry';

/** Core Imports */
import { UpdateHostDto } from '@core';

/** One open-to-close window of a day in the Edit Host → Hours tab. */
export interface HourRange {
    /** Opening time. */
    open: TimeValue;
    /** Closing time; earlier than `open` means the range runs past midnight. */
    close: TimeValue;
}

/** One day row in the Edit Host → Hours tab. */
export interface BusinessHourRow {
    /** Three-letter day code, e.g. `MON`. */
    day: string;
    /** Full day name, e.g. `Monday`. */
    name: string;
    /** Whether the day is open at all; false renders "Closed on [Day]". */
    isOpen: boolean;
    /** Whether the day is open around the clock. */
    is24h: boolean;
    /** The day's time ranges, at least one; more than one is split hours. */
    ranges: HourRange[];
}

/** A weekday, in the order and with the keys the saved business hours use. */
export interface BusinessHourWeekday {
    /** Three-letter day code, e.g. `MON`. */
    code: string;
    /** Full day name, e.g. `Monday`. */
    name: string;
}

/** How the Bulk Edit popup sets the chosen days' hours. */
export type BulkHoursMode = 'custom' | 'open24' | 'closed';

/** The change a Bulk Edit Save applies to the Hours rows. */
export interface BulkHoursChange {
    /** Day codes to update, e.g. `MON`. */
    days: string[];
    /** Whether the days get custom hours, open 24h or closed. */
    mode: BulkHoursMode;
    /** Opening time for custom hours. */
    open: TimeValue;
    /** Closing time for custom hours. */
    close: TimeValue;
}

/** A day chip in the Bulk Edit popup. */
export interface BulkDayOption {
    /** Day code, e.g. `SUN`. */
    code: string;
    /** Chip and preview label, e.g. `Su`. */
    short: string;
}

/** State and region derived from a picked city. */
export interface CityLocation {
    /** State code, e.g. `IL`. */
    state: string;
    /** Region code, e.g. `SW`. */
    region: string;
}

/** A tab in the Edit Host modal. */
export interface EditHostTab {
    /** Tab label. */
    label: string;
}

/** Copy for a Cancel/Confirm warning raised from the Edit Host modal. */
export interface EditHostConfirmCopy {
    /** Modal title. */
    readonly title: string;
    /** Body text. */
    readonly message: string;
    /** Confirm button label. */
    readonly confirmText: string;
    /** Cancel button label. */
    readonly cancelText: string;
}

/** Copy for the success modal shown once a host update lands. */
export interface EditHostSuccessCopy {
    /** Modal title. */
    readonly title: string;
    /** Body text. */
    readonly message: string;
    /** Dismiss button label. */
    readonly confirmText: string;
}

/** Copy for the toast raised when a host update fails. */
export interface EditHostErrorCopy {
    /** Toast title. */
    readonly title: string;
    /** Message used when the API returns none. */
    readonly fallbackMessage: string;
}

/** A host update waiting on, or sent to, `PATCH /api/hosts/:id`. */
export interface HostUpdateRequest {
    /** Host location id to update. */
    hostId: string;
    /** Fields to change. */
    payload: UpdateHostDto;
}
