/**
 * The interface for the table columns.
 */
export interface TableColumn {
    field: string;
    header: string;
    width?: string;
    maxWidth?: string;
    minWidth?: string;
    type?: string;
    color?: string;
    colorMap?: Record<string, string>;
    /**
     * Explicit background colour per `badge` value, keyed the same way as `colorMap`
     * (case-insensitive). When set, this wins over the table's default background — a flat
     * 10%-alpha tint of the matched `colorMap` colour — for tags whose own two-tone palette
     * (e.g. Tailwind's `tag.*` tokens) already pairs a foreground with a distinct background.
     */
    bgColorMap?: Record<string, string>;
    hasRedirect?: boolean;
    actions?: TableAction[];
    truncateLimit?: number;
    filter?: boolean;
    filterType?: 'text' | 'number' | 'date' | 'select';
    uppercase?: boolean; // Whether to display the column value in uppercase
    filterOptions?: string[]; // For select type filters
    children?: TableColumn[]; // For grouped/nested columns
    /**
     * Opts a column out of the table's default sentence-case display (first letter
     * capitalized, rest lowercased). Set this for columns holding identifiers such as
     * license keys or MAC addresses, whose casing is meaningful and must render verbatim —
     * the same exemption alias columns already get via `isAliasColumn`.
     */
    noCapitalize?: boolean;
    titleCase?: boolean;
}

/**
 * A legend entry rendered beside the table title.
 */
export interface TableTag {
    label: string;
    variant?: 'success' | 'warning' | 'danger';
    color?: string;
}

/**
 * The interface for the table actions.
 */
export interface TableAction {
    icon: string;
    name: string;
    color?: string;
    hightlighLabel?: boolean;
    size?: number;
    /**
     * Fill painted behind the icon, turning the bare button into a tinted chip.
     *
     * @remarks
     * Unset leaves the button transparent with its `hover:bg-slate-50` cue, which is what
     * every action looked like before this existed. Setting it means the hover cue has to
     * come from somewhere else — an inline fill outranks the hover class.
     */
    bgColor?: string;
    /** Row field that disables the action when its dependent data is non-existent or empty*/
    disabledWhenEmpty?: string;
    /** Tooltip shown on the action while {@link disabledWhenEmpty} disables it */
    disabledTooltip?: string;
}
