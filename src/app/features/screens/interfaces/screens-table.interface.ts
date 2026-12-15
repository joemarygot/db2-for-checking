/** A row of the Screens table, mapped from `ApiScreen` */
export interface UIScreens {
    /** Screen id */
    id: string;
    /** Screen name */
    screenName: string;
    /** Alias of the dealer that uses the screen */
    dealer: string;
    /** Host location name */
    host: string;
    /** Screen type name */
    type: string;
    /** Template name */
    template: string;
    /** Creation date as `MM/DD/YYYY` */
    creationDate: string;
    /** Name of the user that created the screen */
    createdBy: string;
    /** Comma-separated tag labels */
    tags: string;
}
