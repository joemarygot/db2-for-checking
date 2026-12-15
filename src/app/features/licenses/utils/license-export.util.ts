/** Local Imports */
import { TableColumn } from '@shared/interfaces';
import { formatDateDisplay } from '@shared/utils';
import {
    LICENSE_EXPORT_EMPTY_CELL,
    LICENSE_EXPORT_EMPTY_CELL_BY_FIELD,
    LICENSE_EXPORT_EXCLUDED_FIELDS,
    LICENSE_EXPORT_EXCLUDED_TYPES,
} from '../constants';
import { LicenseExport, LicenseExportColumn, UILicense } from '../interfaces';

/** Picks the table's visible data columns for the export, in table order.
 *
 * @param tableColumns - Columns the table currently shows, in render order.
 * @returns The columns to export, without the screenshot, actions and support columns.
 */
export function resolveLicenseExportColumns(
    tableColumns: readonly TableColumn[],
): LicenseExportColumn[] {
    return tableColumns
        .filter(
            (column) =>
                !LICENSE_EXPORT_EXCLUDED_FIELDS.includes(column.field) &&
                !LICENSE_EXPORT_EXCLUDED_TYPES.includes(column.type ?? ''),
        )
        .map((column) => ({ field: column.field, header: column.header }));
}

/** Writes one cell the way the licenses table shows it.
 *
 * @param row - The license the cell belongs to.
 * @param field - The table field the cell reads from.
 * @returns The cell text, with the table's own placeholder when the value is empty.
 */
export function formatLicenseExportValue(row: UILicense, field: string): string {
    const emptyCell = LICENSE_EXPORT_EMPTY_CELL_BY_FIELD[field] ?? LICENSE_EXPORT_EMPTY_CELL;

    if (field === 'tags') {
        const labels = (row.tags ?? []).map((tag) => tag.label).filter((label) => label !== '');
        return labels.length ? labels.join(', ') : emptyCell;
    }

    if (field === 'anydesk') {
        const entries = (row.anydesk ?? []).map(
            (entry) => `${entry.label}: ${entry.value ?? LICENSE_EXPORT_EMPTY_CELL}`,
        );
        return entries.length ? entries.join(', ') : emptyCell;
    }

    const value = row[field as keyof UILicense];
    if (value === null || value === undefined || value === '') return emptyCell;
    if (value instanceof Date) return formatDateDisplay(value);
    return String(value);
}

/** Decides what an Export click writes: the ticked licenses, else every loaded one.
 *
 * @param selectedRows - Licenses currently ticked in the table.
 * @param loadedRows - Every license the table has loaded so far, across the pages shown.
 * @param tableColumns - Columns the table currently shows, in render order.
 * @returns The sheet to write, or null when there is no column or no license to write.
 */
export function prepareLicenseExport(
    selectedRows: readonly UILicense[],
    loadedRows: readonly UILicense[],
    tableColumns: readonly TableColumn[],
): LicenseExport | null {
    const licenseExport = buildLicenseExport(
        selectedRows.length > 0 ? selectedRows : loadedRows,
        tableColumns,
    );

    return licenseExport.columns.length > 0 && licenseExport.rows.length > 0 ? licenseExport : null;
}

/** Builds the sheet for the licenses: visible columns in table order, values as displayed.
 *
 * @param rows - The licenses to export.
 * @param tableColumns - Columns the table currently shows, in render order.
 * @returns The columns and one row per license, keyed by column field.
 */
export function buildLicenseExport(
    rows: readonly UILicense[],
    tableColumns: readonly TableColumn[],
): LicenseExport {
    const columns = resolveLicenseExportColumns(tableColumns);

    return {
        columns,
        rows: rows.map((row) =>
            Object.fromEntries(
                columns.map(({ field }) => [field, formatLicenseExportValue(row, field)]),
            ),
        ),
    };
}
