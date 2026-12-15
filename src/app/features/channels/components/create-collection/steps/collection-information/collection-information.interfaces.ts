/** Genre resolved for display, with the pill colors already defaulted. */
export interface UiGenre {
    /** Unique genre identifier */
    genreId: string;
    /** Human-readable genre name */
    genreName: string;
    /** Background color for the genre pill */
    bgColor: string;
    /** Text color for the genre pill */
    textColor: string;
}
