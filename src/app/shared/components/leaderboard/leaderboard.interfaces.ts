/** One ranked row of a leaderboard. */
export interface LeaderboardItem {
    /** Stable id, emitted when the row is clicked. */
    id: string | number;
    /** Name shown on the left. */
    name: string;
    /** Main figure shown on the right, in bold. */
    value: string | number;
    /** Unit shown after the figure, such as "License(s)". */
    label?: string;
    /** Secondary figure shown before the main one, such as a share. */
    badge?: string;
    /** Share of the whole, 0 to 100; when set, the row shows a bar and this percentage. */
    percent?: number;
}
