/** Heat level of a day on the calendar of the report. */
export type ProofReportHeat = 'low' | 'mid' | 'high';

/** One figure of the colored band of a report page. */
export interface ProofReportStat {
    /** Number as shown, such as `23,611`. */
    value: string;
    /** Small suffix after the number, such as ` hrs` or `%`. */
    unit: string;
    /** What the number counts. */
    label: string;
}

/** One bar of the three-month comparison. */
export interface ProofReportMonthBar {
    /** Short month name. */
    label: string;
    /** Plays as shown. */
    value: string;
    /** Bar height as a percent of the chart. */
    height: number;
    /** Whether this is the month of the report. */
    isCurrent: boolean;
}

/** Goal ring of the report. */
export interface ProofReportGoalView {
    /** Percent of the goal reached, as shown. */
    percent: string;
    /** Caption under the percent, such as `GOAL MET`. */
    caption: string;
    /** Length of the colored arc of the ring. */
    arc: number;
    /** Plays as shown. */
    plays: string;
    /** Goal as shown. */
    target: string;
    /** Campaign dates. */
    campaign: string;
    /** Renewal date and time left. */
    renews: string;
    /** Renewal date. */
    renewalDate: string;
}

/** One bar of the top locations chart. */
export interface ProofReportTopLocation {
    /** Host name. */
    name: string;
    /** City. */
    city: string;
    /** Plays as shown. */
    plays: string;
    /** Bar width as a percent of the best location. */
    width: number;
}

/** One day of the calendar of the report. */
export interface ProofReportDay {
    /** Day of the month. */
    day: number;
    /** Plays as shown. */
    plays: string;
    /** How busy the day was. */
    heat: ProofReportHeat;
}

/** One row of the locations table. */
export interface ProofReportLocationRow {
    /** Host name. */
    name: string;
    /** City and state. */
    place: string;
    /** Screens. */
    screens: number;
    /** Plays as shown. */
    plays: string;
    /** Share of all plays as shown. */
    share: string;
    /** Bar width as a percent of the best location. */
    width: number;
    /** Time on screen as shown. */
    hours: string;
}

/** One card of the plays per ad row. */
export interface ProofReportAdCard {
    /** File title. */
    title: string;
    /** Thumbnail address. */
    thumbnailUrl: string;
    /** Kind and length, such as `IMAGE · 15s`. */
    kindLabel: string;
    /** Whether the ad is a video. */
    isVideo: boolean;
    /** Plays as shown. */
    plays: string;
    /** Share of all plays, in percent. */
    share: number;
    /** Line under the bar. */
    detail: string;
}

/** One block of the time on screen bar. */
export interface ProofReportTimeBlock {
    /** Text inside the block. */
    label: string;
    /** Block width as a percent of the bar. */
    width: number;
    /** Position of the block, for its color. */
    order: number;
}

/** Everything the report pages show, already formatted. */
export interface ProofReportView {
    /** Report number. */
    reportNumber: string;
    /** Issue date as shown. */
    issuedOn: string;
    /** Date and time the data is current to, as shown. */
    dataAsOf: string;
    /** Advertiser the report is for. */
    advertiserName: string;
    /** Dealer that prepared the report. */
    preparedBy: string;
    /** Period as shown, such as `Nov 1 – Nov 30, 2026`. */
    period: string;
    /** Month and year of the period, such as `November 2026`; the dates when it spans months. */
    monthYear: string;
    /** Title of the comparison chart, `Plays by month` or `Plays by period`. */
    chartTitle: string;
    /** Headline of the cover. */
    headline: string;
    /** Stat band of the cover. */
    coverStats: ProofReportStat[];
    /** Line about how the plays were counted. */
    countedFrom: string;
    /** Change against the month before, as shown; empty when there is no month before. */
    changeValue: string;
    /** What the change compares. */
    changeNote: string;
    /** Whether the plays went up. */
    isUp: boolean;
    /** Bars of the three-month comparison. */
    monthBars: ProofReportMonthBar[];
    /** Goal ring; null when there is no goal. */
    goal: ProofReportGoalView | null;
    /** Best locations. */
    topLocations: ProofReportTopLocation[];
    /** Stat band of the second page. */
    glanceStats: ProofReportStat[];
    /** Sentence about the busiest location. */
    busiest: string;
    /** Average plays per day, as shown. */
    averagePerDay: string;
    /** Empty cells before the first day, so the days line up with the weekdays. */
    leadingBlanks: number[];
    /** Days of the calendar. */
    days: ProofReportDay[];
    /** Rows of the locations table. */
    locationRows: ProofReportLocationRow[];
    /** Total row of the locations table. */
    locationTotal: { label: string; screens: number; plays: string; hours: string };
    /** Cards of the best ads. */
    adCards: ProofReportAdCard[];
    /** Blocks of the time on screen bar. */
    timeBlocks: ProofReportTimeBlock[];
    /** Total time on screen as shown. */
    totalHours: string;
    /** Sentence about the ad with the most screen time. */
    timeNote: string;
    /** Renewal date as shown; empty when there is no goal. */
    renewalDate: string;
}
