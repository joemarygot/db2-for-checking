export interface StepperStep {
    id: string;
    label: string;
    subtitle?: string;
    description?: string;
    completed?: boolean;
    active?: boolean;
    disabled?: boolean;
    error?: boolean;
    warning?: boolean;
}

/**
 * User roles
 *
 * We use `"none"` here so we can display a sidebar even before the user select a user-role to create, just a placeholder
 */
export type UserRoles =
    | 'none'
    | 'superAdmin'
    | 'dealer'
    | 'subDealer'
    | 'dealerAdmin'
    | 'techOfficer'
    | 'advertiser'
    | 'guest';

/** ========================================== FOR DRAFT DATA SCHEMA ================================================ */

/**
 * Dealer input information step schema
 */
export interface DealerSteps {
    'input-information': {
        firstName: string;
        lastName: string;
        dealerId: string;
        dealerAlias: string;
        businessName: string;
        contactPerson: string;
        contactPersonPhone: string;
        emailAddress: string;
        city: string;
        state: string;
        region: string;
        password: string;
        passwordConfirmation: string;
    };
    'create-territory': {
        territoryName: string;
        color: string;
        coordinates: number[][];
        assignedTo: string;
        state: string;
        createdAt: Date;
        updatedAt: Date;
        undoedMarkers: { marker: unknown; latLang: unknown }[];
        undoPoints: number;
        area: number;
    };
    profilePicture?: string;
}

/**
 * Sub dealer input information step schema
 */
export interface SubDealerSteps {
    'input-information': {
        firstName: string;
        lastName: string;
        emailAddress: string;
        contactNumber: string;
        password: string;
        passwordConfirmation: string;
    };
    'select-dealer': {
        selectedDealers: SelectedDealer[];
    };
    profilePicture?: string;
}

/** A dealer assigned to the new user on the Assign Dealer step. */
export interface SelectedDealer {
    /** Dealer business name. */
    label: string;
    /** Dealer owner user id. */
    value: string;
    /** Dealer alias. */
    alias?: string;
    /** Number of hosts the dealer has. */
    hostCount?: number;
    /** Number of licenses the dealer has. */
    licenseCount?: number;
}

/**
 * Dealer admin input information step schema
 */
export interface DealerAdminSteps {
    'input-information': {
        firstName: string;
        lastName: string;
        emailAddress: string;
        contactNumber: string;
        password: string;
        passwordConfirmation: string;
    };
    'select-dealer': {
        selectedDealers: SelectedDealer[];
    };
    profilePicture?: string;
}

/**
 * Tech officer input information step schema
 */
export interface TechOfficerSteps {
    'input-information': {
        firstName: string;
        lastName: string;
        emailAddress: string;
        contactNumber: string;
        password: string;
        passwordConfirmation: string;
    };
    profilePicture?: string;
}

/**
 * Advertiser input information step schema
 */
export interface AdvertiserSteps {
    'input-information': {
        firstName: string;
        lastName: string;
        emailAddress: string;
        contactNumber: string;
        password: string;
        passwordConfirmation: string;
    };
    'select-dealer': {
        selectedDealers: SelectedDealer[];
    };
    profilePicture?: string;
}

/**
 * Guest input information step schema
 */
export interface GuestSteps {
    'input-information': {
        firstName: string;
        lastName: string;
        emailAddress: string;
        contactNumber: string;
        password: string;
        passwordConfirmation: string;
    };
    profilePicture?: string;
}

/**
 * Super admin input information step schema
 */
export interface SuperAdminSteps {
    'input-information': {
        firstName: string;
        lastName: string;
        emailAddress: string;
        contactNumber: string;
        password: string;
        passwordConfirmation: string;
    };
    profilePicture?: string;
}

/**
 * An interface to define the schema of the draft data for each step for every user type
 *
 * It defines the shape of the draft data for each step for every user type
 */
export interface CreateUserFlowDraft {
    dealer: DealerSteps;
    subDealer: SubDealerSteps;
    dealerAdmin: DealerAdminSteps;
    techOfficer: TechOfficerSteps;
    advertiser: AdvertiserSteps;
    guest: GuestSteps;
    superAdmin: SuperAdminSteps;
}

/**
 * Select Dealer step roles. Union of roles who can perform this step
 */
export type SelectDealerStepRoles = Extract<UserRoles, 'subDealer' | 'advertiser' | 'dealerAdmin'>;

/**
 * Create territory step roles. Union of roles who can perform this step
 */
export type CreateTerritoryStepRoles = Extract<UserRoles, 'dealer'>;

/**
 * Select dealer step schema. Union of all select dealer step data shapes
 */
export type SelectDealerStepSchema = SubDealerSteps | AdvertiserSteps | DealerAdminSteps;

/**
 * Distributed type for all keys of all user types
 */
export type AllKeys<T> = T extends any ? keyof T : never;
