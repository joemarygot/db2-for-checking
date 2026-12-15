/** Local Imports */
import { SCREENS_COLUMNS } from './screens-tables.constants';

/** Data columns the ticket names, in display order (checkbox and # come from the table) */
const DATA_FIELDS: string[] = [
    'screenName',
    'dealer',
    'host',
    'type',
    'template',
    'creationDate',
    'createdBy',
];

/** Finds a column by its field */
const column = (field: string) => SCREENS_COLUMNS.find((col) => col.field === field);

describe('SCREENS_COLUMNS', () => {
    it('[NTV-678 AC3] lists the ticket data columns in order, followed by actions', () => {
        const fields = SCREENS_COLUMNS.map((col) => col.field);

        expect(fields.filter((field) => DATA_FIELDS.includes(field))).toEqual(DATA_FIELDS);
        expect(fields.at(-1)).toBe('actions');
        expect(column('actions')?.actions?.map((action) => action.name)).toEqual(['delete']);
    });

    it('[NTV-678 AC3.3b] marks the name columns noCapitalize so the table does not sentence-case them', () => {
        for (const field of ['screenName', 'dealer', 'host', 'type', 'template', 'createdBy']) {
            expect(column(field)?.noCapitalize, field).toBe(true);
        }
    });

    it('[NTV-678 AC4] marks the seven data columns sortable and leaves tags and actions unsorted', () => {
        for (const field of DATA_FIELDS) {
            expect(column(field)?.filter, field).toBe(true);
        }
        expect(column('tags')?.filter).toBeFalsy();
        expect(column('actions')?.filter).toBeFalsy();
    });
});
