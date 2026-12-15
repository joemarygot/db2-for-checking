/**
 * UI city interface
 */
export interface UiCity {
    city: string;
    country: string;
    /** State name from the dataset (e.g. Georgia), same as API `state`. */
    state: string;
    /** Optional duplicate when upstream sends a separate display field; prefer `state`. */
    stateName?: string;
    zipCode: string;
    region: string;
}

/**
 * Api city interface
 *
 * The might look the same but the api can return many unwanted properties that's why we have different interfaces
 */
export interface ApiCity {
    city: string;
    country: string;
    state: string;
    stateName?: string;
    /** Two-letter state abbreviation from the dataset (e.g. `AL`). */
    abbreviation?: string;
    zipCode: string;
    region: string;
}

/**
 * Autcomplete city interface
 */
export interface UiAutocompleteCity extends UiCity {
    label: string;
    /** Bound to the city form control: composite key (see {@link selectionKey}), not duplicate-prone city name alone. */
    value: string;
    /** Unique per dataset row; used for selection highlight when `value` repeats (e.g. same city, different states). */
    selectionKey: string;
}
