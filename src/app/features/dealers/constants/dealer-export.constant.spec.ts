import { TableColumn } from '@shared';
import { toExportColumns } from '@shared/utils';

import { DEALER_EXPORT_COLUMN_KEYS } from './dealer-export.constant';
import { DEALERS_TABLE_COLUMNS } from './table.constant';

/** Every column the table shows, group sub-columns in place of their group. */
const leafFields = (columns: TableColumn[]): string[] =>
    columns.flatMap((column) => (column.children ? leafFields(column.children) : [column.field]));

/** The columns the backend documents for `GET /api/dealers/export`, in display order. */
const BACKEND_COLUMNS =
    'alias,businessName,contactPerson,age,licensesTotal,licensesUnassigned,licensesOnline,licensesOffline,hostsScheduled,hostsTotal,hostsActive,advertisersTotal,advertisersActive,status';

describe('DEALER_EXPORT_COLUMN_KEYS', () => {
    it('maps the Dealer Data table columns to the backend keys, in display order', () => {
        expect(toExportColumns(leafFields(DEALERS_TABLE_COLUMNS), DEALER_EXPORT_COLUMN_KEYS)).toBe(
            BACKEND_COLUMNS,
        );
    });

    it('covers every table column except Actions', () => {
        const exportable = leafFields(DEALERS_TABLE_COLUMNS).filter((field) => field !== 'actions');

        expect(exportable.every((field) => field in DEALER_EXPORT_COLUMN_KEYS)).toBe(true);
    });

    it('exports each group sub-column as its own column', () => {
        const columns = toExportColumns(
            leafFields(DEALERS_TABLE_COLUMNS),
            DEALER_EXPORT_COLUMN_KEYS,
        ).split(',');

        expect(columns).toEqual(
            expect.arrayContaining(['licensesOffline', 'hostsScheduled', 'advertisersActive']),
        );
    });

    it('falls back to every export column when nothing is visible', () => {
        expect(toExportColumns([], DEALER_EXPORT_COLUMN_KEYS)).toBe(BACKEND_COLUMNS);
    });
});
