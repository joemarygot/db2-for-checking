import { toExportColumns } from './export-columns.util';

const COLUMN_KEYS: Record<string, string> = {
    name: 'fullName',
    'stats.total': 'statsTotal',
    status: 'status',
};

describe('toExportColumns', () => {
    it('maps the visible fields to their backend keys, in display order', () => {
        expect(toExportColumns(['status', 'name', 'stats.total'], COLUMN_KEYS)).toBe(
            'status,fullName,statsTotal',
        );
    });

    it('drops fields with no backend key', () => {
        expect(toExportColumns(['rowNumber', 'name', 'actions'], COLUMN_KEYS)).toBe('fullName');
    });

    it('leaves out a hidden field', () => {
        expect(toExportColumns(['name', 'status'], COLUMN_KEYS)).toBe('fullName,status');
    });

    it('falls back to every key when none of the fields map', () => {
        expect(toExportColumns([], COLUMN_KEYS)).toBe('fullName,statsTotal,status');
        expect(toExportColumns(['actions'], COLUMN_KEYS)).toBe('fullName,statsTotal,status');
    });
});
