/**
 * Device commands offered by the single-license "Take Actions" menu.
 */
export type LicenseAction = 'check-status' | 'sync-content' | 'reboot-pi' | 'unlink-license';

/**
 * A single entry in the "Take Actions" popover.
 */
export interface LicenseActionItem {
    /** Text shown in the menu. */
    label: string;
    /** Command the entry triggers, decoupled from the label so copy can change freely. */
    action: LicenseAction;
    /** Sprite id rendered beside the label. */
    icon: string;
}
