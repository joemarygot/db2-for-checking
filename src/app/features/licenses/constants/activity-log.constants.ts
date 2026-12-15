import { TableColumn } from '@shared';

/**
 * Interface are temporarily defined here since they are currently
 * used in only two places.
 */
export interface ActivityLog {
    dateCreated: string;
    activity: string;
}

export const ACTIVITY_LOG_COLUMNS: TableColumn[] = [
    { field: 'dateCreated', header: 'Date Created', width: '240px' },
    { field: 'activity', header: 'Activity', width: '480px' },
];

export const ACTIVITY_LOG_DATA: ActivityLog[] = [
    {
        dateCreated: '2026-02-16T11:25:48+08:00',
        activity: 'Player connected',
    },
    {
        dateCreated: '2026-02-16T11:25:48+08:00',
        activity: 'Player connected',
    },
    {
        dateCreated: '2026-02-16T11:25:48+08:00',
        activity: 'Player connected',
    },
    {
        dateCreated: '2026-02-16T11:25:48+08:00',
        activity: 'Player connected',
    },
    {
        dateCreated: '2026-02-16T11:25:48+08:00',
        activity: 'Player connected',
    },
    {
        dateCreated: '2026-02-16T11:25:48+08:00',
        activity: 'Player connected',
    },
    {
        dateCreated: '2026-02-16T11:25:48+08:00',
        activity: 'Player connected',
    },
    {
        dateCreated: '2026-02-16T11:25:48+08:00',
        activity: 'Player connected',
    },
    {
        dateCreated: '2026-02-16T11:25:48+08:00',
        activity: 'Player connected',
    },
];
