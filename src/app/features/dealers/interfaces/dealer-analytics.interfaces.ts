/** How a Dealers analytics card draws its series. */
export type DealerAnalyticsChartType = 'line' | 'bar';

/** One series plotted by a Dealers analytics card, in legend order. */
export interface DealerAnalyticsSeries {
    /** Key the series' values are stored under. */
    key: string;

    /** Name shown in the legend and the tooltip. */
    label: string;

    /** Colour of the line, bar and legend dot. */
    color: string;
}

/** Values of one series for one year. */
export interface DealerAnalyticsSeriesValues {
    /** Twelve monthly values, January first. */
    monthly: number[];

    /** Four weekly values per month, January first. */
    weekly: number[][];
}

/** Every series' values for one year. */
export interface DealerAnalyticsYear {
    /** Calendar year the values belong to. */
    year: number;

    /** Values keyed by {@link DealerAnalyticsSeries.key}. */
    values: Record<string, DealerAnalyticsSeriesValues>;
}
