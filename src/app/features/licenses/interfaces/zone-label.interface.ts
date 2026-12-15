/** A zone's label on the zone map: the playlist it plays and that playlist's item count. */
export interface UiZoneLabel {
    /** Unique id of the zone on the map. */
    id: string;
    /** Left offset of the zone, as a percentage of the canvas. */
    left: number;
    /** Top offset of the zone, as a percentage of the canvas. */
    top: number;
    /** Width of the zone, as a percentage of the canvas. */
    width: number;
    /** Height of the zone, as a percentage of the canvas. */
    height: number;
    /** Name of the playlist the zone plays, or the zone name when it has none. */
    title: string;
    /** Item count of the playlist, e.g. `25 items`, or empty while it loads. */
    subtitle: string;
}
