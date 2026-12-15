/** Third Party Imports */
import { ScreenTemplateDefinition } from '@ntv360/component-pantry';

/** Local Imports */
import { CreateScreenZoneAssignment } from './create-screen.interface';

/**
 * The editable fields of the Single Screen page's Screen Information card.
 */
export interface SingleScreenInfo {
    /** Screen Title. */
    screenName: string;
    /** Description. */
    description: string;
    /** Screen type id. */
    screenTypeId: string;
    /** Owner id of the dealer (Business Name). */
    ownerId: string;
    /** Host location id. */
    hostLocationId: string;
    /** Free-text notes, kept in the screen's `metadata.notes`. */
    notes: string;
}

/** A zone's box in the preview skeleton, as percentages of the template canvas */
export interface SingleScreenZoneSkeleton {
    /** Zone id, or its name when it has none */
    key: string;
    /** Left edge, as a percentage of the canvas width */
    left: number;
    /** Top edge, as a percentage of the canvas height */
    top: number;
    /** Width, as a percentage of the canvas width */
    width: number;
    /** Height, as a percentage of the canvas height */
    height: number;
}

/**
 * A text field of the Screen Information card, drawn from a list.
 */
export interface SingleScreenTextField {
    /** The Screen Information field it edits. */
    key: 'screenName' | 'description';
    /** Field label. */
    label: string;
    /** Placeholder text. */
    placeholder: string;
    /** `data-testid` of the field. */
    testId: string;
}

/**
 * One template zone of the screen with the playlist assigned to it.
 */
export interface SingleScreenZoneRow {
    /** Template zone id. */
    zoneId: string;
    /** Zone name. */
    name: string;
    /** Assigned playlist id, or empty when the zone has none. */
    playlistId: string;
    /** Assigned playlist name, or empty until it loads. */
    playlistName: string;
}

/** A zone whose playlist was removed or swapped in its editor, waiting on Save. */
export interface SingleScreenZonePlaylistChange {
    /** The zone, with the playlist it has now. */
    zone: SingleScreenZoneRow;
    /** The playlist picked for it, or `null` when its playlist was removed. */
    playlist: CreateScreenZoneAssignment | null;
}

/**
 * The Internet Speed badge of a license row.
 */
export interface SingleScreenSpeedCell {
    /** Reading shown in the badge, e.g. `39.65 Mbps`, or `—` when nothing was measured. */
    label: string;
    /** Text colour, or `null` to leave an empty reading uncoloured. */
    color: string | null;
    /** Fill colour, or `null` to leave an empty reading uncoloured. */
    background: string | null;
}

/** What the Change Template modal hands back on Save Changes */
export interface ChangeTemplateResult {
    /** The newly picked template */
    template: ScreenTemplateDefinition;
    /** Playlist assigned to each of its zones, keyed by zone id */
    assignments: Record<string, CreateScreenZoneAssignment>;
}

/** What the Clone Screen modal collects for the new screen */
export interface CloneScreenDraft {
    /** Name of the new screen */
    screenName: string;
    /** Optional description of the new screen */
    description: string;
    /** Screen type id from `/api/screen-types` */
    screenTypeId: string;
    /** Owner id of the dealer the new screen belongs to */
    dealerId: string;
    /** Host location id the new screen is installed at, one of the dealer's hosts */
    hostId: string;
    /** Whether the Tag as Demo switch is on (UI only for now) */
    isDemo: boolean;
}

/**
 * A row of the License List table.
 */
export interface SingleScreenLicenseRow {
    /** License id. */
    id: string;
    /** License key. */
    licenseKey: string;
    /** License status: `Active`, `Inactive`, `Pending` or `Unassigned`. */
    status: string;
    /** Colour of the status dot beside the key. */
    statusColor: string;
    /** License alias. */
    alias: string;
    /** Internet type, e.g. `Wired`. */
    internetType: string;
    /** Internet Speed badge. */
    internetSpeed: SingleScreenSpeedCell;
    /** Whether the license is activated, shown by the Action toggle. */
    isActivated: boolean;
}

/** Outcome of an Assign Licenses request, which picks the result modal shown */
export type SingleScreenAssignResult = 'success' | 'error';

/** Copy of the Assign Licenses picker */
export interface SingleScreenAssignPickerCopy {
    /** Modal heading */
    title: string;
    /** Helper line under the heading */
    subtitle: string;
    /** Submit button label */
    submitText: string;
    /** Shown in place of the list when no license can be assigned */
    emptyText: string;
}

/** Copy of the Blacklisting loading modal */
export interface SingleScreenAssignLoadingCopy {
    /** Modal heading */
    title: string;
    /** Body line under the heading */
    message: string;
}

/** Copy of the Assign Licenses result modals */
export interface SingleScreenAssignResultCopy {
    /** Success modal heading */
    successTitle: string;
    /** Success modal body */
    successMessage: string;
    /** Error modal heading */
    errorTitle: string;
    /** Error modal body when the API gives no reason */
    errorMessage: string;
    /** Error modal body when a license already plays another screen (409) */
    conflictMessage: string;
}

/** Copy of the Unassign License confirmation modal */
export interface SingleScreenUnassignConfirmCopy {
    /** Modal heading */
    title: string;
    /** Warning under the heading */
    message: string;
    /** Confirm button label */
    confirmText: string;
    /** Cancel button label */
    cancelText: string;
}

/** Copy of the Unassign Licenses result modals */
export interface SingleScreenUnassignResultCopy {
    /** Success modal heading */
    successTitle: string;
    /** Success modal body */
    successMessage: string;
    /** Error modal heading */
    errorTitle: string;
    /** Error modal body when the API gives no reason */
    errorMessage: string;
}
