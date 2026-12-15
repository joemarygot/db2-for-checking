import { TableColumn } from '@shared/interfaces';
import { Advertisers, AdvertisersStatsSummary } from '../interfaces';

/**
 * The columns for the advertisers table.
 */
export const ADVERTISERS_COLUMNS: TableColumn[] = [
    { field: 'name', header: 'Name', width: '250px', hasRedirect: true },
    { field: 'region', header: 'Region', width: '150px' },
    { field: 'state', header: 'State', width: '100px' },
    { field: 'status', header: 'Status', width: '150px' },
    { field: 'dealer', header: 'Dealer', width: '150px' },
    { field: 'dateCreated', header: 'Date Created', width: '200px' },
    {
        field: 'actions',
        header: 'Actions',
        width: '120px',
        type: 'actions',
        actions: [{ icon: 'delete', name: 'delete', color: '#FF0000' }],
    },
];

/**
 * Dummy advertiser data matching the table columns.
 */
export const ADVERTISERS_DATA: Advertisers[] = [
    {
        id: '1',
        name: 'Automation Update admin',
        region: 'SE',
        state: 'FL',
        status: 'Inactive',
        dealer: '099-STME',
        dateCreated: '10/01/24 12:03 AM',
    },
    {
        id: '2',
        name: 'John Doe Advertiser',
        region: 'NE',
        state: 'NY',
        status: 'Active',
        dealer: '123-ABCD',
        dateCreated: '01/15/25 09:30 AM',
    },
    {
        id: '3',
        name: 'Miami Beach Ads',
        region: 'SE',
        state: 'FL',
        status: 'Active',
        dealer: '055-MIAM',
        dateCreated: '02/10/25 02:45 PM',
    },
];

/** Dummy counts for the summary cards. */
export const ADVERTISERS_STATS_SUMMARY: AdvertisersStatsSummary = {
    total: 200,
    active: 100,
    inactive: 100,
    thisWeek: 100,
    lastWeek: 20,
    twoWeeksAgo: 25,
};
