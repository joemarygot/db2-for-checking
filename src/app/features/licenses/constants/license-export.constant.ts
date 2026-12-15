/** Local Imports */
import { TableToolbarButton } from '@shared/interfaces';

/** Fields that never reach the export. These are hardcoded fields because they are expected to really not be included */
export const LICENSE_EXPORT_EXCLUDED_FIELDS: readonly string[] = [
    'checkbox',
    'index',
    'rowNumber',
    'screenshot',
    'actions',
];

/** Column types that carry no text to export. */
export const LICENSE_EXPORT_EXCLUDED_TYPES: readonly string[] = ['image', 'actions'];

/** File name of the downloaded workbook, without its extension. */
export const LICENSE_EXPORT_FILE_NAME: string = 'Licenses';

/** What the table shows for an empty cell, and so what the export writes in its place. */
export const LICENSE_EXPORT_EMPTY_CELL: string = '--';

/** Columns whose cell template shows an em dash instead of {@link LICENSE_EXPORT_EMPTY_CELL}. */
export const LICENSE_EXPORT_EMPTY_CELL_BY_FIELD: Readonly<Record<string, string>> = {
    host: '—',
    tags: '—',
};

/** Tooltip on the Export button while there is no license to export. */
export const LICENSE_EXPORT_EMPTY_TOOLTIP: string = 'No license to export';

/** Export button in the table toolbar, drawn in the accent (orange brand) colour. */
export const LICENSE_EXPORT_BUTTON: TableToolbarButton = {
    buttonName: 'Export',
    icon: 'export',
    variant: 'accent',
};
