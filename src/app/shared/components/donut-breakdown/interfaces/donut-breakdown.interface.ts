/** Side of the donut the legend sits on. */
export type DonutLegendPosition = 'top' | 'right' | 'bottom' | 'left';

/** One slice of the donut, and the legend row that names it. */
export interface DonutBreakdownItem {
    /** Stable key of the slice, used to track its legend row. */
    key: string;
    /** Name of the slice, shown in the legend and the tooltip. */
    label: string;
    /** Size of the slice, in the unit the breakdown measures. */
    value: number;
    /** CSS colour of the slice; the palette fills in when it is omitted. */
    color?: string;
}

/** A legend row with its value formatted and its share of the total worked out. */
export interface DonutLegendRow {
    /** Key of the slice the row belongs to. */
    key: string;
    /** Name of the slice. */
    label: string;
    /** CSS colour of the slice, drawn as the row's marker. */
    color: string;
    /** Value of the slice, formatted for display. */
    value: string;
    /** Share of the total, formatted for display, e.g. `53%`. */
    percent: string;
}
