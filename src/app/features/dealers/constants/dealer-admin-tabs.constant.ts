/** Shared Imports */
import { TableColumn } from '@shared';

/** Columns of the Impersonate Log table. */
export const IMPERSONATE_LOG_COLUMNS: TableColumn[] = [
    { field: 'impersonator', header: 'Impersonator', width: '180px', noCapitalize: true },
    { field: 'note', header: 'Note Description', width: '380px', noCapitalize: true },
    { field: 'activity', header: 'Activity', width: '100px' },
    { field: 'startSession', header: 'Start Session', width: '150px', noCapitalize: true },
    { field: 'endSession', header: 'End Session', width: '150px', noCapitalize: true },
    { field: 'duration', header: 'Duration', width: '110px', noCapitalize: true },
    { field: 'actions', header: 'Actions', width: '80px' },
];

/** Columns written to the Impersonate Log export. */
export const IMPERSONATE_LOG_EXPORT_COLUMNS: TableColumn[] = IMPERSONATE_LOG_COLUMNS.filter(
    (column) => column.field !== 'actions',
);

/** Days the Impersonate Log covers until another range is picked, today included. */
export const IMPERSONATE_LOG_DEFAULT_DAYS = 11;

/** Rows per Impersonate Log page. */
export const IMPERSONATE_LOG_PAGE_SIZE = 15;

/** How often, in milliseconds, the session replay moves its progress bar. */
export const IMPERSONATION_REPLAY_TICK_MS = 250;
