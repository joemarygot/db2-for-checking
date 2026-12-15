import { TableColumn } from '@shared';
import { COLORS } from '@shared/constants';

/**
 * Columns for the Blocks tab table.
 *
 * [Temporary]: `actions` only carries Delete for now — extend it once the Blocks API supports
 * more row actions, mirroring how `TECH_MAGIC_PLAYLIST_COLUMNS` lists the Playlists table's.
 */
export const BLOCK_TABLE_COLUMNS: TableColumn[] = [
    {
        field: 'blockName',
        header: 'Block Name',
        width: '180px',
        hasRedirect: true,
    },
    {
        field: 'playlistName',
        header: 'Playlist',
        width: '150px',
        hasRedirect: true,
    },
    {
        field: 'assignedTo',
        header: 'Assigned To',
        width: '150px',
        hasRedirect: true,
        noCapitalize: true,
    },
    {
        field: 'totalContent',
        header: 'Total Content',
        width: '150px',
    },
    {
        field: 'totalDuration',
        header: 'Total Duration',
        width: '150px',
    },
    {
        field: 'actions',
        header: 'Actions',
        width: '100px',
        type: 'actions',
        actions: [
            {
                icon: 'outline-trash',
                name: 'Delete',
                size: 14,
                color: COLORS.danger,
            },
        ],
    },
];

/** Fields the Blocks tab search box matches against (`searchFields` on `GET /api/blocks`) */
export const BLOCK_SEARCH_FIELDS: string[] = [
    'blockName',
    'playlists.playlistName',
    'dealer.firstName',
    'dealer.lastName',
];

/**
 * Table column → API sort field, for the columns `GET /api/blocks` can sort on. Columns missing
 * here (`playlistName`, `totalContent`, `totalDuration` are derived per block) fall back to
 * `createdAt`.
 */
export const BLOCK_SORT_FIELDS: Record<string, string> = {
    blockName: 'blockName',
    createdAt: 'createdAt',
};
