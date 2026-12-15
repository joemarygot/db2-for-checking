/** Lifecycle state of an installation, derived from its date and its license's player. */
export type InstallationStatus = 'scheduled' | 'overdue' | 'installed' | 'expired';

/** The two ways the Installations page can show its data. */
export type InstallationView = 'calendar' | 'list';

/** An installation mapped for the page. */
export interface UIInstallation {
    /** Unique id of the installation. */
    id: string;
    /** Id of the license being installed. */
    licenseId: string;
    /** Display name of the license, e.g. `License #528`. */
    licenseAlias: string;
    /** License key. */
    licenseKey: string;
    /** Id of the host. */
    hostId: string;
    /** Host business name. */
    hostName: string;
    /** One-line host address. */
    address: string;
    /** Alias of the dealer that owns the host. */
    dealerAlias: string;
    /** Lifecycle state. */
    status: InstallationStatus;
    /** Readable lifecycle state, e.g. `Due/Overdue`. */
    statusLabel: string;
    /** Player state of the license. */
    playerStatus: string;
    /** Booked installation date, at local midnight. */
    installationDate: Date;
    /** Booked installation date as a sortable `yyyymmdd` number. */
    dayKey: number;
    /** Date the installation was requested. */
    requestDate: Date;
    /** Booked installation date as `MM/DD/YYYY`. */
    installationDateLabel: string;
    /** Request date as `MM/DD/YYYY`. */
    requestDateLabel: string;
    /** Whether the license has an installation checklist at all. */
    hasChecklist: boolean;
    /** Checklist completion as a whole percent. */
    progressPercent: number;
    /** Checklist completion as text, e.g. `2 of 15 tasks`. */
    progressLabel: string;
    /** Completion of each checklist section. */
    sections: UIInstallationSection[];
}

/** Completion of one checklist section, ready to render. */
export interface UIInstallationSection {
    /** Section title. */
    title: string;
    /** Completed tasks. */
    done: number;
    /** Tasks in the section. */
    total: number;
    /** Completion as a whole percent. */
    percent: number;
}

/** Steps of the license modal on the Installations page. */
export type InstallationModalStep = 'preview' | 'reschedule';

/** Quick chips above the list that narrow it to upcoming or late installations. */
export type InstallationUpcomingFilter = 'all' | 'next3' | 'week';

/** One upcoming chip. */
export interface InstallationUpcomingChip {
    /** Filter the chip applies. */
    key: InstallationUpcomingFilter;
    /** Chip text. */
    label: string;
}

/** The licenses of one host that share a status, shown as one card or one calendar tag. */
export interface InstallationHostGroup {
    /** Stable key made of status, host and dealer. */
    key: string;
    /** Lifecycle state shared by the licenses. */
    status: InstallationStatus;
    /** Readable lifecycle state. */
    statusLabel: string;
    /** Id of the host. */
    hostId: string;
    /** Host business name. */
    hostName: string;
    /** One-line host address. */
    address: string;
    /** Dealer alias. */
    dealerAlias: string;
    /** Licenses in the group, e.g. `6 Licenses`. */
    countLabel: string;
    /** The licenses in the group. */
    rows: UIInstallation[];
}

/** A host tag inside a calendar day. */
export interface InstallationCalendarTag {
    /** Stable key of the group. */
    key: string;
    /** Lifecycle state, used for the colour. */
    status: InstallationStatus;
    /** Host business name. */
    name: string;
    /** Number of licenses at the host that day. */
    count: number;
}

/** One day cell of the month grid. */
export interface InstallationCalendarCell {
    /** Stable track key, the day as `yyyymmdd`. */
    key: number;
    /** The day, at local midnight. */
    date: Date;
    /** Day of month shown in the cell. */
    dayNumber: number;
    /** Whether the day belongs to the previous or next month. */
    isOtherMonth: boolean;
    /** Whether the day is today. */
    isToday: boolean;
    /** Whether the day is the one open in the side panel. */
    isSelected: boolean;
    /** Whether a host hidden behind "more" has an overdue installation. */
    hasHiddenOverdue: boolean;
    /** Spoken description of the day. */
    label: string;
    /** The first hosts of the day, up to the cell's limit. */
    tags: InstallationCalendarTag[];
    /** Text for the hosts that did not fit, e.g. `+3 more Hosts`, or empty. */
    moreLabel: string;
}

/** The filter groups of the page, each mapped to the ids ticked in the dropdown. */
export interface InstallationFilters {
    /** Ticked status labels. */
    status: string[];
    /** Ticked player status labels. */
    player: string[];
    /** Ticked dealer aliases. */
    alias: string[];
}

/** A legend entry. */
export interface InstallationLegendItem {
    /** Status the swatch stands for. */
    status: InstallationStatus;
    /** Text next to the swatch. */
    label: string;
}
