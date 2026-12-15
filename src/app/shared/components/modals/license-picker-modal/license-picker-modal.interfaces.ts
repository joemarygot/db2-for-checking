/** A license listed in a license picker modal. */
export interface UIAssignableLicense {
    /** License UUID */
    id: string;
    /** Alias, falling back to the license key */
    label: string;
    /** Whether the checkbox is locked, e.g. the license already plays another screen */
    disabled?: boolean;
}
