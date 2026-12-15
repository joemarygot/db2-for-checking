/** A column of the exported sheet. */
export interface LicenseExportColumn {
    /** Table field the column reads from. */
    field: string;
    /** Header text written in the sheet's first row. */
    header: string;
}

/** One exported license, keyed by column field with every value already in its displayed form. */
export type LicenseExportRow = Record<string, string>;

/** What the workbook writer needs to produce the licenses sheet. */
export interface LicenseExport {
    /** Columns in the order the table shows them. */
    columns: LicenseExportColumn[];
    /** One row per exported license. */
    rows: LicenseExportRow[];
}
