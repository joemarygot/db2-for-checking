/**
 * What a backend export endpoint takes beside its own list query: the columns to write and,
 * optionally, the file name.
 */
export interface ExportParams {
    /** Comma-separated visible column keys in display order, e.g. `alias,businessName` */
    columns: string;
    /** Name for the download and worksheet; the API falls back to its own default when omitted */
    fileName?: string;
}
