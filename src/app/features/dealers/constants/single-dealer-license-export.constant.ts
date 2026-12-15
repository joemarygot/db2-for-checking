/**
 * Maps a Licenses Data table field to the column key `GET /api/dealers/:id/licenses/export` takes.
 *
 * @remarks The endpoint accepts only `rowNumber`, `licenseKey`, `tags`, `hostName`, `alias`,
 * `lastUpdate`, `lastStartup`, `uploadMbps`, `downloadMbps`, `displayStatus`, `macAddress`,
 * `anyDeskId`, `anyDeskPassword`, `screenName`, `installDate` and `installRequestDate`, and answers
 * any other key with an error. So a field missing from this map never reaches the file. The
 * checkbox, Screenshot, Activate, Actions and row number columns are never exported.
 */
export const SINGLE_DEALER_LICENSE_EXPORT_COLUMN_KEYS: Readonly<Record<string, string>> = {
    licenseKey: 'licenseKey',
    tags: 'tags',
    host: 'hostName',
    alias: 'alias',
    lastUpdate: 'lastUpdate',
    lastStartup: 'lastStartup',
    uploadSpeed: 'uploadMbps',
    downloadSpeed: 'downloadMbps',
    displayStatus: 'displayStatus',
    macAddress: 'macAddress',
    anydesk: 'anyDeskId',
    screen: 'screenName',
    installationDate: 'installDate',
    installationRequestDate: 'installRequestDate',
};

/** Start of the export's file name, followed by the date as `MM-DD-YYYY`. */
export const SINGLE_DEALER_LICENSE_EXPORT_FILE_NAME_PREFIX: string = 'Dealer_License_';

/** Extension of the downloaded workbook. */
export const SINGLE_DEALER_LICENSE_EXPORT_FILE_EXTENSION: string = '.xlsx';
