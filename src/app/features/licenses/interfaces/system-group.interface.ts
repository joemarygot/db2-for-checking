/** One System Info column and the rows it holds. */
export interface SystemGroup {
    /** Heading shown above the column. */
    title: string;
    /** Labels of the data rows the column holds, in display order. */
    labels: readonly string[];
}
