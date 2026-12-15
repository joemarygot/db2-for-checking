/**
 * One label/value pair rendered inside the Screen Info card.
 */
export interface UIScreenInfoItem {
    /** Field name, or the zone name for a playlist entry. */
    label: string;
    /** Display text, falling back to the empty-cell placeholder. */
    value: string;
    /** In-app route the value points to, or `undefined` when the value is not linkable. */
    url?: string;
    /** Id of the record the value names — the playlist id for a playlist entry. */
    id?: string;
}

/**
 * Screen Info card model, mapped from the license's screens endpoint.
 */
export interface UIScreenInfo {
    /** The screen the license plays on. */
    screenName: UIScreenInfoItem;
    /** The template the screen is laid out with. */
    screenTemplate: UIScreenInfoItem;
    /** One entry per zone, each naming the playlist assigned to it. */
    screenPlaylists: UIScreenInfoItem[];
}

export interface StatusItem {
    label: string;
    value: string | number;
    /**
     * Character cap the value is clipped at. Set only on values that actually overrun it, so
     * the field doubles as the "this value is clipped" flag the template keys the copy icon off.
     */
    truncate?: number;
}
