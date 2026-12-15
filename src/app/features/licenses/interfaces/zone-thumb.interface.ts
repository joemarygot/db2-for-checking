/** Where a zone sits on its thumbnail, as CSS lengths inside the thumbnail's canvas. */
export interface ZoneFill {
    /** CSS left offset, inset by half the gap. */
    left: string;
    /** CSS top offset, inset by half the gap. */
    top: string;
    /** CSS width, shrunk by the gap. */
    width: string;
    /** CSS height, shrunk by the gap. */
    height: string;
}

/** One template zone as drawn on a playlist row's thumbnail. */
export interface ZoneThumb {
    /** Lowercased zone name. */
    key: string;
    /** Placement inside the thumbnail canvas. */
    fill: ZoneFill;
    /** Whether the zone is the background, drawn as an outline rather than a fill. */
    background: boolean;
    /** Whether the zone is the row's own zone, drawn in red. */
    current: boolean;
}
