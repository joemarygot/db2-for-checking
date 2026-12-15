/** Whether the folder form modal creates a folder or renames an existing one. */
export type FolderFormMode = 'create' | 'rename' | 'reassign';

/** Values collected by the folder form. */
export interface FolderFormValue {
    /** Folder display name */
    name: string;

    /** Display name of the host the folder is assigned to */
    assignedHost: string;

    /** Display name of the advertiser the folder is assigned to */
    assignedAdvertiser: string;

    /** `hostLocationId` of the assigned host, empty when none was selected */
    assignedHostId: string;

    /** `advertiserId` of the assigned advertiser, empty when none was selected */
    assignedAdvertiserId: string;
}

/** Copy shown by the folder form modal for a given {@link FolderFormMode}. */
export interface FolderFormModeLabels {
    /** Heading shown at the top of the modal */
    title: string;

    /** Supporting copy shown beneath the heading */
    subtitle: string;

    /** Label of the submit button */
    submitText: string;

    /** Label of the host field */
    hostLabel: string;

    /** Label of the advertiser field */
    advertiserLabel: string;

    /** Hint shown in place of the advertiser field until a host is picked */
    advertiserHint: string;
}

/** Option row shared by the folder form's host and advertiser autocompletes */
export interface FolderFormOption {
    /** Display name */
    label: string;

    /** Host location id or advertiser client information id */
    value: string;
}

/** Field the folder form's shared search stream queries */
export type FolderFormSearchField = 'host' | 'advertiser';

/** Per-mode copy for the folder form modal, keyed by {@link FolderFormMode}. */
export type FolderFormLabelsByMode = Readonly<Record<FolderFormMode, FolderFormModeLabels>>;
