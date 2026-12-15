/** Editable fields of the Basic Information card. */
export interface SingleUserBasicInfoForm {
    /** First name. */
    firstName: string;
    /** Middle name, may be empty. */
    middleName: string;
    /** Last name. */
    lastName: string;
    /** Contact number, digits only. */
    contactNumber: string;
}

/** Content a tab under the header card opens. */
export type SingleUserTabKey = 'profile' | 'dealers' | 'activity';

/** One tab under the header card. */
export interface SingleUserTab {
    /** Text on the tab. */
    label: string;
    /** Content the tab opens. */
    key: SingleUserTabKey;
}

/** Which confirmation dialog is open on the page. */
export type SingleUserDialog = 'change-email' | 'disable' | 'enable' | 'sign-out' | null;
