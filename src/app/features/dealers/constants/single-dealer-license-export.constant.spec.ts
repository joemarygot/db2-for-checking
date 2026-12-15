import { toExportColumns } from '@shared/utils';

import { SINGLE_LICENSE_TABLE_COLUMNS } from './dummyData.constants';
import { SINGLE_DEALER_LICENSE_EXPORT_COLUMN_KEYS } from './single-dealer-license-export.constant';

/** Every field the Licenses Data table shows, in display order. */
const TABLE_FIELDS: string[] = SINGLE_LICENSE_TABLE_COLUMNS.map((column) => column.field);

/** The columns the backend documents for the export, in the table's display order. */
const BACKEND_COLUMNS =
    'licenseKey,tags,hostName,alias,lastUpdate,lastStartup,uploadMbps,downloadMbps,displayStatus,macAddress,anyDeskId,screenName,installDate,installRequestDate';

describe('SINGLE_DEALER_LICENSE_EXPORT_COLUMN_KEYS', () => {
    it('maps the Licenses Data table columns to the backend keys, in display order', () => {
        expect(toExportColumns(TABLE_FIELDS, SINGLE_DEALER_LICENSE_EXPORT_COLUMN_KEYS)).toBe(
            BACKEND_COLUMNS,
        );
    });

    it('never exports the Screenshot, Activate, Actions, checkbox or row number columns', () => {
        const never = ['screenshot', 'activate', 'actions', 'checkbox', 'index'];

        expect(never.some((field) => field in SINGLE_DEALER_LICENSE_EXPORT_COLUMN_KEYS)).toBe(
            false,
        );
    });

    it('leaves a hidden column out of the keys', () => {
        const visible = TABLE_FIELDS.filter((field) => field !== 'alias');

        expect(
            toExportColumns(visible, SINGLE_DEALER_LICENSE_EXPORT_COLUMN_KEYS).split(','),
        ).not.toContain('alias');
    });

    it('keeps the table order, not the order of the map', () => {
        const reordered = ['screen', 'alias', 'tags'];

        expect(toExportColumns(reordered, SINGLE_DEALER_LICENSE_EXPORT_COLUMN_KEYS)).toBe(
            'screenName,alias,tags',
        );
    });

    it('gives every exported column its own key', () => {
        const keys = Object.values(SINGLE_DEALER_LICENSE_EXPORT_COLUMN_KEYS);

        expect(new Set(keys).size).toBe(keys.length);
    });
});
