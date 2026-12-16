/** Logo shown on tiles of apps that have none of their own. */
export const APP_SWITCHER_DEFAULT_LOGO = 'assets/app-switcher/ntv-logo.svg';

/** One square of the switcher icon's 3×3 grid. */
export interface AppSwitcherGlyphCell {
    /** Left edge on the 12×12 grid. */
    x: number;
    /** Top edge on the 12×12 grid. */
    y: number;
    /** Steps from the centre square: 0 centre, 1 sides, 2 corners. Staggers the hover pop. */
    ring: number;
}

/** Squares of the switcher icon, row by row. */
export const APP_SWITCHER_GLYPH_CELLS: AppSwitcherGlyphCell[] = [0, 1, 2].flatMap((row) =>
    [0, 1, 2].map((col) => ({
        x: 1.2 + col * 3.75,
        y: 1.2 + row * 3.75,
        ring: Math.abs(col - 1) + Math.abs(row - 1),
    })),
);
