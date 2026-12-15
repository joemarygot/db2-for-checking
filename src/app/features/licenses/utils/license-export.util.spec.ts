/** Local Imports */
import { TableColumn } from '@shared/interfaces';
import { formatDateDisplay } from '@shared/utils';
import { LICENSE_COLUMNS, LICENSE_EXPORT_EMPTY_CELL } from '../constants';
import { UILicense } from '../interfaces';
import {
    buildLicenseExport,
    formatLicenseExportValue,
    prepareLicenseExport,
    resolveLicenseExportColumns,
} from './license-export.util';

/**
 * Builds a license row with sensible defaults.
 *
 * @param overrides - Fields to replace on the default row.
 * @returns A complete license row.
 */
function buildLicense(overrides: Partial<UILicense> = {}): UILicense {
    return {
        id: 'lic-1',
        screenshot: 'https://cdn.test/shot.jpg',
        displayStatus: 'ON',
        licenseKey: 'ABCD-1234',
        dealer: 'Acme Dealer',
        host: 'Main Street Store',
        anydesk: [
            { label: 'ID', value: '123' },
            { label: 'PW', value: 'secret' },
        ],
        tags: [{ label: 'philips', color: '#000000', background: 'rgba(0, 0, 0, 0.12)' }],
        alias: 'Lobby',
        installationDate: '11/10/26',
        macAddress: 'B8:27:EB:1A:2C:3D',
        ...overrides,
    };
}

/**
 * Builds a table column definition.
 *
 * @param field - The row field the column reads from.
 * @param header - The column header text.
 * @param type - The column's cell type, if any.
 * @returns The column definition.
 */
function buildColumn(field: string, header: string, type?: string): TableColumn {
    return { field, header, type };
}

describe('license-export.util', () => {
    describe('resolveLicenseExportColumns', () => {
        it('keeps the columns in the order the table shows them', () => {
            const columns = resolveLicenseExportColumns([
                buildColumn('host', 'Host'),
                buildColumn('licenseKey', 'License Key'),
                buildColumn('alias', 'Alias'),
            ]);

            expect(columns).toEqual([
                { field: 'host', header: 'Host' },
                { field: 'licenseKey', header: 'License Key' },
                { field: 'alias', header: 'Alias' },
            ]);
        });

        it('only carries the field and header of each column', () => {
            const [column] = resolveLicenseExportColumns([
                { field: 'alias', header: 'Alias', width: '180px', noCapitalize: true },
            ]);

            expect(Object.keys(column)).toEqual(['field', 'header']);
        });

        ['screenshot', 'actions', 'checkbox', 'index', 'rowNumber'].forEach((field) => {
            it(`never includes the ${field} column`, () => {
                const columns = resolveLicenseExportColumns([
                    buildColumn(field, 'Excluded'),
                    buildColumn('alias', 'Alias'),
                ]);

                expect(columns.map((column) => column.field)).toEqual(['alias']);
            });
        });

        ['image', 'actions'].forEach((type) => {
            it(`never includes a column of the ${type} type`, () => {
                const columns = resolveLicenseExportColumns([
                    buildColumn('preview', 'Preview', type),
                    buildColumn('alias', 'Alias'),
                ]);

                expect(columns.map((column) => column.field)).toEqual(['alias']);
            });
        });

        describe('with a data column hidden on top of the columns that are never exported', () => {
            const neverExported: TableColumn[] = [
                buildColumn('checkbox', 'Checkbox'),
                buildColumn('index', '#'),
                buildColumn('screenshot', 'Screenshot', 'image'),
                buildColumn('actions', 'Actions', 'actions'),
            ];

            it('exports the remaining data columns when one is hidden', () => {
                const columns = resolveLicenseExportColumns([
                    ...neverExported,
                    buildColumn('licenseKey', 'License Key'),
                    buildColumn('alias', 'Alias'),
                    buildColumn('host', 'Host'),
                ]);

                expect(columns.map((column) => column.field)).toEqual([
                    'licenseKey',
                    'alias',
                    'host',
                ]);
            });

            it('exports a single data column when every other one is hidden', () => {
                const columns = resolveLicenseExportColumns([
                    ...neverExported,
                    buildColumn('alias', 'Alias'),
                ]);

                expect(columns).toEqual([{ field: 'alias', header: 'Alias' }]);
            });

            it('exports nothing when every data column is hidden', () => {
                expect(resolveLicenseExportColumns(neverExported)).toEqual([]);
            });

            it('keeps the never-exported columns out wherever they sit among the data columns', () => {
                const columns = resolveLicenseExportColumns([
                    buildColumn('checkbox', 'Checkbox'),
                    buildColumn('index', '#'),
                    buildColumn('licenseKey', 'License Key'),
                    buildColumn('screenshot', 'Screenshot', 'image'),
                    buildColumn('alias', 'Alias'),
                    buildColumn('actions', 'Actions', 'actions'),
                ]);

                expect(columns.map((column) => column.field)).toEqual(['licenseKey', 'alias']);
            });
        });

        it('does not change the columns it is given', () => {
            const tableColumns = [
                buildColumn('screenshot', 'Screenshot'),
                buildColumn('alias', 'Alias'),
            ];

            resolveLicenseExportColumns(tableColumns);

            expect(tableColumns.map((column) => column.field)).toEqual(['screenshot', 'alias']);
        });

        it('returns nothing when no column is visible', () => {
            expect(resolveLicenseExportColumns([])).toEqual([]);
        });

        it('leaves only the data columns of the real licenses table, in its order', () => {
            const fields = resolveLicenseExportColumns(LICENSE_COLUMNS).map(
                (column) => column.field,
            );

            expect(fields).toEqual(
                LICENSE_COLUMNS.map((column) => column.field).filter(
                    (field) => field !== 'screenshot' && field !== 'actions',
                ),
            );
            expect(fields).not.toContain('screenshot');
            expect(fields).not.toContain('actions');
        });
    });

    describe('formatLicenseExportValue', () => {
        it('writes a plain value as the table shows it', () => {
            expect(formatLicenseExportValue(buildLicense(), 'licenseKey')).toBe('ABCD-1234');
            expect(formatLicenseExportValue(buildLicense(), 'macAddress')).toBe(
                'B8:27:EB:1A:2C:3D',
            );
            expect(formatLicenseExportValue(buildLicense(), 'installationDate')).toBe('11/10/26');
        });

        it('keeps a long host name whole, as the cell does', () => {
            const host =
                'A Very Long Host Location Name That The Cell Would Cut Off With An Ellipsis';

            expect(formatLicenseExportValue(buildLicense({ host }), 'host')).toBe(host);
        });

        ['licenseKey', 'alias', 'dealer', 'macAddress', 'installationDate'].forEach((field) => {
            it(`writes the table's placeholder for an empty ${field}`, () => {
                const row = buildLicense({
                    licenseKey: '',
                    alias: undefined,
                    dealer: undefined,
                    macAddress: undefined,
                    installationDate: undefined,
                });

                expect(formatLicenseExportValue(row, field)).toBe(LICENSE_EXPORT_EMPTY_CELL);
            });
        });

        it('writes the em dash the host and tags cells show when they are empty', () => {
            const row = buildLicense({ host: undefined, tags: [] });

            expect(formatLicenseExportValue(row, 'host')).toBe('—');
            expect(formatLicenseExportValue(row, 'tags')).toBe('—');
        });

        it('treats missing tags like empty ones', () => {
            expect(formatLicenseExportValue(buildLicense({ tags: undefined }), 'tags')).toBe('—');
        });

        it('lists every tag label, not the tag objects', () => {
            const tags = ['a', 'b', 'c'].map((label) => ({
                label,
                color: '#111111',
                background: 'rgba(17, 17, 17, 0.12)',
            }));

            expect(formatLicenseExportValue(buildLicense({ tags }), 'tags')).toBe('a, b, c');
        });

        it('writes each Anydesk entry as the cell does', () => {
            expect(formatLicenseExportValue(buildLicense(), 'anydesk')).toBe('ID: 123, PW: secret');
        });

        it('writes the placeholder for an Anydesk entry without a value', () => {
            const row = buildLicense({
                anydesk: [
                    { label: 'ID', value: '123' },
                    { label: 'PW', value: null },
                ],
            });

            expect(formatLicenseExportValue(row, 'anydesk')).toBe('ID: 123, PW: --');
        });

        it('writes the placeholder when there is no Anydesk entry', () => {
            expect(formatLicenseExportValue(buildLicense({ anydesk: [] }), 'anydesk')).toBe('--');
        });

        it('writes the placeholder for a field the license does not have', () => {
            expect(formatLicenseExportValue(buildLicense(), 'notAField')).toBe(
                LICENSE_EXPORT_EMPTY_CELL,
            );
        });

        it('writes a number as text', () => {
            const row = buildLicense({ internetSpeed: 42 as unknown as string });

            expect(formatLicenseExportValue(row, 'internetSpeed')).toBe('42');
        });

        ['=SUM(A1:A9)', '+1-555-0100', '@handle', 'He said "hi", then left'].forEach((value) => {
            it(`passes ${value} through untouched, leaving formula safety to the workbook writer`, () => {
                expect(formatLicenseExportValue(buildLicense({ alias: value }), 'alias')).toBe(
                    value,
                );
            });
        });

        it('formats a Date the way the license mapper does', () => {
            const date = new Date(2026, 10, 10);

            expect(
                formatLicenseExportValue(
                    buildLicense({ installationDate: date }),
                    'installationDate',
                ),
            ).toBe(formatDateDisplay(date));
        });
    });

    describe('buildLicenseExport', () => {
        const visibleColumns: TableColumn[] = [
            buildColumn('licenseKey', 'License Key', 'status-copy'),
            buildColumn('alias', 'Alias'),
            buildColumn('host', 'Host'),
        ];

        it('exports only the visible columns', () => {
            const { columns, rows } = buildLicenseExport([buildLicense()], visibleColumns);

            expect(columns.map((column) => column.field)).toEqual(['licenseKey', 'alias', 'host']);
            expect(Object.keys(rows[0])).toEqual(['licenseKey', 'alias', 'host']);
        });

        it('leaves out the data of columns that are hidden or never exported', () => {
            const { rows } = buildLicenseExport(
                [buildLicense()],
                [
                    buildColumn('screenshot', 'Screenshot', 'image'),
                    buildColumn('alias', 'Alias'),
                    buildColumn('actions', 'Actions', 'actions'),
                ],
            );

            expect(rows[0]).toEqual({ alias: 'Lobby' });
        });

        it('follows the order of the table columns for every row', () => {
            const reordered = [visibleColumns[2], visibleColumns[0], visibleColumns[1]];

            const { rows } = buildLicenseExport(
                [buildLicense(), buildLicense({ licenseKey: 'WXYZ-9999' })],
                reordered,
            );

            rows.forEach((row) =>
                expect(Object.keys(row)).toEqual(['host', 'licenseKey', 'alias']),
            );
        });

        it('writes the values the table shows, row for row', () => {
            const { rows } = buildLicenseExport(
                [
                    buildLicense(),
                    buildLicense({ licenseKey: 'WXYZ-9999', alias: undefined, host: undefined }),
                ],
                visibleColumns,
            );

            expect(rows).toEqual([
                { licenseKey: 'ABCD-1234', alias: 'Lobby', host: 'Main Street Store' },
                { licenseKey: 'WXYZ-9999', alias: '--', host: '—' },
            ]);
        });

        it('keeps the header text of each column', () => {
            const { columns } = buildLicenseExport([buildLicense()], visibleColumns);

            expect(columns.map((column) => column.header)).toEqual([
                'License Key',
                'Alias',
                'Host',
            ]);
        });

        it('gives no rows, but still the columns, when there are no licenses', () => {
            const { columns, rows } = buildLicenseExport([], visibleColumns);

            expect(rows).toEqual([]);
            expect(columns.length).toBe(3);
        });

        it('gives no columns when none are visible', () => {
            const { columns, rows } = buildLicenseExport([buildLicense()], []);

            expect(columns).toEqual([]);
            expect(rows).toEqual([{}]);
        });

        const hiddenColumnCases: readonly (readonly string[])[] = [
            ['dealer'],
            ['dealer', 'host'],
            ['tags', 'anydesk', 'macAddress'],
        ];

        hiddenColumnCases.forEach((hiddenFields) => {
            it(`drops ${hiddenFields.join(', ')} once hidden in the column visibility panel`, () => {
                const shownColumns = LICENSE_COLUMNS.filter(
                    (column) => !hiddenFields.includes(column.field),
                );

                const { columns, rows } = buildLicenseExport([buildLicense()], shownColumns);

                const exportedFields = columns.map((column) => column.field);
                hiddenFields.forEach((field) => {
                    expect(exportedFields).not.toContain(field);
                    expect(Object.keys(rows[0])).not.toContain(field);
                });
                expect(exportedFields).toEqual(
                    LICENSE_COLUMNS.map((column) => column.field).filter(
                        (field) => !['screenshot', 'actions', ...hiddenFields].includes(field),
                    ),
                );
            });
        });

        it('leaves a hidden dealer out of every cell, not just out of the headers', () => {
            const shownColumns = LICENSE_COLUMNS.filter((column) => column.field !== 'dealer');

            const { rows } = buildLicenseExport(
                [buildLicense({ dealer: 'Acme Dealer' })],
                shownColumns,
            );

            expect(Object.values(rows[0])).not.toContain('Acme Dealer');
        });

        it('brings a column back once it is shown again', () => {
            const hidden = buildLicenseExport(
                [buildLicense()],
                LICENSE_COLUMNS.filter((column) => column.field !== 'dealer'),
            );
            const shown = buildLicenseExport([buildLicense()], LICENSE_COLUMNS);

            expect(hidden.rows[0]['dealer']).toBeUndefined();
            expect(shown.rows[0]['dealer']).toBe('Acme Dealer');
        });

        it('does not change the licenses it is given', () => {
            const license = buildLicense();
            const before = JSON.stringify(license);

            buildLicenseExport([license], LICENSE_COLUMNS);

            expect(JSON.stringify(license)).toBe(before);
        });

        it('exports a full license row from the real table columns without object leftovers', () => {
            const { rows } = buildLicenseExport([buildLicense()], LICENSE_COLUMNS);

            Object.values(rows[0]).forEach((value) => {
                expect(typeof value).toBe('string');
                expect(value).not.toContain('[object Object]');
            });
        });
    });

    describe('prepareLicenseExport', () => {
        const pageSize = 15;
        const totalOnServer = 1000;

        /**
         * Builds the licenses a table holds once it has loaded the given number of pages.
         *
         * @param pages - How many pages of 15 the table has loaded.
         * @returns The loaded licenses, in the order the table shows them.
         */
        function loadPages(pages: number): UILicense[] {
            return Array.from({ length: pages * pageSize }, (_, index) =>
                buildLicense({ id: `lic-${index + 1}`, licenseKey: `KEY-${index + 1}` }),
            );
        }

        const dataColumns: TableColumn[] = [
            buildColumn('licenseKey', 'License Key'),
            buildColumn('alias', 'Alias'),
        ];

        [
            [1, 15],
            [2, 30],
            [3, 45],
        ].forEach(([pages, expectedRows]) => {
            it(`exports ${expectedRows} licenses once ${pages} page(s) are loaded, not all ${totalOnServer}`, () => {
                const licenseExport = prepareLicenseExport([], loadPages(pages), dataColumns);

                expect(licenseExport?.rows.length).toBe(expectedRows);
            });
        });

        it('exports a last page that is not full as it stands', () => {
            const loaded = loadPages(3).slice(0, 37);

            expect(prepareLicenseExport([], loaded, dataColumns)?.rows.length).toBe(37);
        });

        it('writes the licenses of page 2 after those of page 1, in table order', () => {
            const licenseExport = prepareLicenseExport([], loadPages(2), dataColumns);

            const keys = licenseExport?.rows.map((row) => row['licenseKey']);
            expect(keys?.[0]).toBe('KEY-1');
            expect(keys?.[14]).toBe('KEY-15');
            expect(keys?.[15]).toBe('KEY-16');
            expect(keys?.[29]).toBe('KEY-30');
        });

        it('keeps every row to its own license, with no values leaking between rows', () => {
            const loaded = loadPages(2).map((license, index) =>
                buildLicense({
                    id: license.id,
                    licenseKey: license.licenseKey,
                    alias: index % 2 === 0 ? undefined : `Alias ${index}`,
                }),
            );

            const licenseExport = prepareLicenseExport([], loaded, dataColumns);

            licenseExport?.rows.forEach((row, index) => {
                expect(row['licenseKey']).toBe(`KEY-${index + 1}`);
                expect(row['alias']).toBe(index % 2 === 0 ? '--' : `Alias ${index}`);
            });
        });

        it('exports only the ticked licenses when some are ticked, even with 30 loaded', () => {
            const loaded = loadPages(2);
            const ticked = [loaded[2], loaded[17], loaded[29]];

            const licenseExport = prepareLicenseExport(ticked, loaded, dataColumns);

            expect(licenseExport?.rows.map((row) => row['licenseKey'])).toEqual([
                'KEY-3',
                'KEY-18',
                'KEY-30',
            ]);
        });

        it('exports a single ticked license', () => {
            const loaded = loadPages(2);

            const licenseExport = prepareLicenseExport([loaded[5]], loaded, dataColumns);

            expect(licenseExport?.rows).toEqual([{ licenseKey: 'KEY-6', alias: 'Lobby' }]);
        });

        it('exports the loaded licenses again once the ticks are cleared', () => {
            const loaded = loadPages(2);

            expect(prepareLicenseExport([loaded[0]], loaded, dataColumns)?.rows.length).toBe(1);
            expect(prepareLicenseExport([], loaded, dataColumns)?.rows.length).toBe(30);
        });

        it('exports nothing when no license is loaded and none is ticked', () => {
            expect(prepareLicenseExport([], [], dataColumns)).toBeNull();
        });

        it('exports nothing when no column is visible', () => {
            expect(prepareLicenseExport([], loadPages(2), [])).toBeNull();
        });

        it('exports nothing when only the never-exported columns remain', () => {
            const onlyExcluded = [
                buildColumn('checkbox', 'Checkbox'),
                buildColumn('index', '#'),
                buildColumn('screenshot', 'Screenshot', 'image'),
                buildColumn('actions', 'Actions', 'actions'),
            ];

            expect(prepareLicenseExport([], loadPages(2), onlyExcluded)).toBeNull();
        });

        it('writes the same visible columns on every row of a page', () => {
            const licenseExport = prepareLicenseExport([], loadPages(2), LICENSE_COLUMNS);

            const expectedFields = licenseExport?.columns.map((column) => column.field);
            licenseExport?.rows.forEach((row) =>
                expect(Object.keys(row)).toEqual(expectedFields as string[]),
            );
        });

        it('leaves out a hidden column on every row of the page', () => {
            const shown = LICENSE_COLUMNS.filter((column) => column.field !== 'dealer');

            const licenseExport = prepareLicenseExport([], loadPages(2), shown);

            expect(licenseExport?.rows.length).toBe(30);
            licenseExport?.rows.forEach((row) => expect(Object.keys(row)).not.toContain('dealer'));
        });

        it('does not change the licenses or the ticks it is given', () => {
            const loaded = loadPages(2);
            const ticked = [loaded[0], loaded[1]];

            prepareLicenseExport(ticked, loaded, LICENSE_COLUMNS);

            expect(loaded.length).toBe(30);
            expect(ticked.length).toBe(2);
            expect(loaded[0].licenseKey).toBe('KEY-1');
        });
    });
});
