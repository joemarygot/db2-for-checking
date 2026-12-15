/** Player state reported for the license of an installation. */
export type InstallationPlayerStatus = 'Not Paired' | 'Online' | 'Offline' | 'Disabled';

/** One license waiting to be, or already, installed at a host. */
export interface ApiInstallation {
    /** Unique id of the installation. */
    id: string;
    /** Id of the license being installed. */
    licenseId: string;
    /** Display name of the license, e.g. `License #528`. */
    licenseAlias: string;
    /** License key. */
    licenseKey: string;
    /** Id of the host the license is installed at. */
    hostId: string;
    /** Host business name. */
    hostName: string;
    /** One-line host address. */
    hostAddress: string;
    /** Alias of the dealer that owns the host. */
    dealerAlias: string;
    /** Player state of the license. */
    playerStatus: InstallationPlayerStatus;
    /** Date the installation is booked for, as an ISO timestamp. */
    installationDate: string;
    /** Date the installation was requested, as an ISO timestamp. */
    requestDate: string;
    /** Checklist completion of the license. */
    progress: ApiInstallationProgress;
}

/** Completion of one checklist section of a license. */
export interface ApiInstallationSection {
    /** Section title, e.g. `Pre-Install TV`. */
    title: string;
    /** Completed tasks in the section. */
    done: number;
    /** Tasks in the section. */
    total: number;
}

/** Checklist completion of a license, across every section. */
export interface ApiInstallationProgress {
    /** Completed tasks across every section. */
    done: number;
    /** Tasks across every section. */
    total: number;
    /** Completion per section, in checklist order. */
    sections: ApiInstallationSection[];
}

/** Body sent to move a license's installation to another day. */
export interface RescheduleInstallationDto {
    /** New installation date as `YYYY-MM-DD`. */
    installDate: string;
}
