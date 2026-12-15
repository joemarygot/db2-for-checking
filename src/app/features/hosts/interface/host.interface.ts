/** Third Party Imports */
import { UploadFile } from '@ntv360/component-pantry';

/** Local Imports */
import {
    BusinessHoursScheduleRow,
    LicenseStatusFilter,
} from '@core/services/licenses/licenses.interfaces';
import { UILicense } from '@features/licenses/interfaces';

export interface Hosts {
    id: string;
    hostName: string;
    dealerName: string;
    address: string;
    city: string;
    state: string;
    postalCode: string;
    timezone: string;
    totalLicenses: number;
}

export interface Contents {
    id: string;
    name: string;
    type: string;
    totalPlayCount: number;
    totalDuration: number;
    uploadDate: string;
    uploadBy: string;
}

/** License tab row, with the resolved screen-type label. */
export interface UIHostLicenseRow extends UILicense {
    type: string;
}

/** The editable date columns of the License tab table. */
export type HostLicenseDateField = 'installationDate' | 'installRequestDate';

/** The license date cell open in the edit-date modal. */
export interface HostLicenseDateEdit {
    licenseId: string;
    field: HostLicenseDateField;
    label: string;
    currentDate: Date | null;
    minDate: Date | null;
    maxDate: Date | null;
    boundsMessage: string;
}

/** Values of the gear menu's quick actions on the License tab. */
export type SingleHostQuickAction =
    'reload' | 'unassign-license' | 'content-update' | 'screenshot' | 'reboot';

/** Quick actions that send a device-control command and need confirming first. */
export type SingleHostDeviceAction = Extract<SingleHostQuickAction, 'content-update' | 'reboot'>;

/** One Status option of the License tab's Filter by dropdown. */
export interface SingleHostStatusFilterOption {
    /** Option id in the filter tree. */
    id: string;
    /** Label shown in the dropdown. */
    label: string;
    /** `licenseStatus` value sent to the API when the option is checked. */
    value: LicenseStatusFilter;
}

/** One item in the gear menu on the License tab. */
export interface SingleHostQuickActionOption {
    /** Menu label */
    label: string;
    /** Action the item triggers */
    value: SingleHostQuickAction;
    /** Sprite symbol id of the item's icon */
    icon: string;
    /** BEM modifier tinting the item's icon */
    modifier: string;
    /** Whether the action needs at least one license on the host to make sense */
    requiresLicenses: boolean;
}

/** A gear menu item as rendered, with the reason it is disabled. */
export interface SingleHostQuickActionItem extends SingleHostQuickActionOption {
    /** Tooltip explaining why the item is disabled, or null when it is enabled */
    disabledReason: string | null;
}

/** Copy for a device action's confirmation modal; `{count}` is replaced with the license count and noun. */
export interface SingleHostDeviceActionCopy {
    /** Confirmation title */
    readonly title: string;
    /** Confirmation body, with a `{count}` placeholder */
    readonly message: string;
    /** Confirm button label */
    readonly confirmText: string;
    /** Result title when the host has no licenses to send to */
    readonly emptyTitle: string;
    /** Result body when the host has no licenses to send to */
    readonly emptyMessage: string;
    /** Result title when the request fails */
    readonly failedTitle: string;
    /** Result body when the request fails */
    readonly failedMessage: string;
}

/** A confirmed device action waiting to be sent; `licenseIds: null` targets every license on the host. */
export interface SingleHostDeviceActionRequest {
    /** Action to send */
    action: SingleHostDeviceAction;
    /** Host whose licenses are targeted when no ids are given */
    hostLocationId: string;
    /** Checked licenses to target, or null for every license on the host */
    licenseIds: string[] | null;
}

/** Result modal shown once a quick action settles. */
export interface SingleHostActionResultModal {
    /** Modal variant */
    type: 'success' | 'warning' | 'error';
    /** Modal title */
    title: string;
    /** Modal body */
    message: string;
}

/** Copy for the delete-host confirmation modal. */
export interface DeleteHostModalCopy {
    readonly title: string;
    /** `innerHTML` — may carry inline markup. */
    readonly message: string;
    readonly confirmText: string;
    /** Confirm label while the delete request is pending. */
    readonly pendingConfirmText: string;
    readonly cancelText: string;
}

/** Copy for the delete-host success modal. */
export interface DeleteHostSuccessCopy {
    readonly title: string;
    readonly confirmText: string;
}

/** Copy for the toast raised when a host delete fails. */
export interface DeleteHostErrorCopy {
    readonly title: string;
    /** Shown when the API returns no message of its own. */
    readonly fallbackMessage: string;
}

/** An API error body carrying a readable message. */
export interface ApiErrorWithMessage {
    message: string;
}

/** A live ApexCharts instance, exposing the config slice the hosts graph patches. */
export interface HostGraphApexInstance {
    w: { config: HostGraphApexConfig };
}

/** One month/week column of the graph skeleton — bar heights as % of the plot height. */
export interface HostGraphSkeletonColumn {
    /** Total Host bar height, 0–100. */
    total: number;
    /** New Host bar height, 0–100. */
    new: number;
}

/**
 * The slice of a live ApexCharts config (`chart.w.config`) the hosts analytics graph patches —
 * see `applyGraphAxes` on the hosts page.
 */
export interface HostGraphApexConfig {
    chart: { type?: string };
    /** `convertedCatToNumeric` is set by ApexCharts when it turned the categories numeric. */
    xaxis: { tickPlacement?: string; convertedCatToNumeric?: boolean };
    yaxis: { tickAmount?: number; forceNiceScale?: boolean }[];
}

/**
 * Interface for host data mapped for the UI.
 */
export interface UIHostData {
    id: { label: string; value: string };
    name: { label: string; value: string };
    image: string;
    status: string;
    assignedDealer: { label: string; value: string };
    createdBy: { label: string; value: string };
    address: { label: string; value: string };
    businessHours: { label: string; value: string; schedule: BusinessHoursScheduleRow[] };
    category: { label: string; value: string };
    notes: { label: string; value: string };
    tags: { label: string; value: string[] };
}

/** Fullscreen error state the single-host page shows when the host fails to load. */
export type SingleHostErrorVariant = '404' | '403' | '500';

/** Dealer, creator and timezone names resolved alongside a host for its header. */
export interface SingleHostResolvedNames {
    /** Full name of the user who created the host, or null when unknown */
    createdByName: string | null;
    /** Business name of the host's dealer, or null when unknown */
    dealerName: string | null;
    /** Name of the host's timezone, e.g. `America/Chicago`, or null when unknown */
    timezoneName: string | null;
}

/** What the uploader emits once the host's replacement profile image has uploaded. */
export interface SingleHostImageUploadEvent {
    /** The uploaded file, with its CDN `url` and, when stored on S3, its `s3Url` */
    file: UploadFile & { url: string; s3Url?: string };
    /** The uploader's own completion callback, marking the file done */
    cb: (fileId: string, url: string) => void;
}

/** A clicked cell in the License tab table. */
export interface SingleHostLicenseCellClick {
    /** Column field of the clicked cell */
    field: string;
    /** Value shown in the clicked cell */
    value: string | number | undefined;
    /** License row the cell belongs to */
    row: UILicense;
}

/** A clicked row action in the License tab table. */
export interface SingleHostLicenseActionClick {
    /** Name of the clicked action */
    action: string;
    /** License row the action belongs to */
    row: UILicense;
}

/** Paging state of the License tab table. */
export interface SingleHostLicensePagination {
    /** 1-based page requested from the licenses API */
    page: number;
    /** License rows requested per page */
    limit: number;
    /** Licenses assigned to the host across all pages, from the last response */
    totalCount: number;
}
