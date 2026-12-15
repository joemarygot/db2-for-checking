/**
 * Week-over-week count breakdown for a single content-library metric.
 *
 * @remarks
 * Shared by the media library and the channel library — both `/stats` endpoints
 * return the same envelope.
 */
export interface WeekStat {
    overall: number;
    thisWeek: number;
    lastWeek: number;
    twoWeeksAgo: number;
}

/** Header stat counts (Contents / Videos / Images), each with a weekly trend. */
export interface ApiContentsStats {
    totalContents: WeekStat;
    totalVideos: WeekStat;
    totalImages: WeekStat;
}
