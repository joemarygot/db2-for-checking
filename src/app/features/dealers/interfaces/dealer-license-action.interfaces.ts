/** Action of the three-dot menu on a license row of the single dealer Licenses tab. */
export type DealerLicenseAction = 'screenshot' | 'reboot-pi' | 'reboot-player';

/** A license action the user picked, waiting to be confirmed and run. */
export interface DealerLicenseActionRequest {
    /** The action to run */
    action: DealerLicenseAction;
    /** License the action is sent to */
    licenseId: string;
}

/** Where a license action is in its modal flow. */
export type DealerLicenseActionStage = 'confirm' | 'progress' | 'result';

/** Confirmation, in-progress and success copy of one license action. */
export interface DealerLicenseActionCopy {
    /** Confirmation modal title */
    confirmTitle: string;
    /** Confirmation modal body */
    confirmMessage: string;
    /** In-progress modal text, e.g. "Screenshot in progress, Please wait..." */
    progressText: string;
    /** Sprite icon id shown on the in-progress modal */
    progressIcon: string;
    /** Success modal title, e.g. "Screenshot Successful" */
    successTitle: string;
}
