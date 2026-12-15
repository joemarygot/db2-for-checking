import { SVG_ICONS } from '@shared/constants';

/** A selectable row inside a Playing Where column */
export interface PlayingWhereOption {
    /** Path id (`dealer/playlist/…`), unique even when a host sits under several blocks */
    id: string;
    /** Raw entity id, used for detail-page links */
    entityId: string;
    label: string;
    /** Path id of the parent row one column to the left; absent on the first column */
    parentId?: string;
}

/** A column paired with the rows and selection the current drill-down resolves it to */
export interface PlayingWhereResolvedColumn {
    column: PlayingWhereColumn;
    options: PlayingWhereOption[];
    selectedId: string | null;
}

/** Identifies a column in the Playing Where drill-down */
export type PlayingWhereColumnKey = 'dealers' | 'playlists' | 'blocks' | 'hosts' | 'licenses';

/**
 * One column of the Playing Where drill-down — dealer → playlist → block → host → license.
 *
 * @remarks `accentColor` and `tintColor` come from the design's per-column icon chip; they are
 * bound as inline styles because each column carries its own hue, and there is no token ramp for
 * "12% of an arbitrary accent".
 */
export interface PlayingWhereColumn {
    key: PlayingWhereColumnKey;
    title: string;
    /** `SVG_ICONS` key for the header chip glyph */
    iconKey: keyof typeof SVG_ICONS;
    /** Glyph color */
    accentColor: string;
    /** Chip background — the glyph color at 12% */
    tintColor: string;
    /** Builds the row's detail-page route; absent when the column has no detail page */
    detailRoute?: (entityId: string) => string;
    options: PlayingWhereOption[];
}

/** A column's static presentation, before the API rows are attached */
export type PlayingWhereColumnConfig = Omit<PlayingWhereColumn, 'options'>;
