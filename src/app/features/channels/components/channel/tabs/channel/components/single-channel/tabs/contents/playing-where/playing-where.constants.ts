import { PlayingWhereColumnConfig } from './playing-where.interfaces';

/** Columns of the Playing Where drill-down, in the design's order; rows come from the API */
export const PLAYING_WHERE_COLUMNS: PlayingWhereColumnConfig[] = [
    {
        key: 'dealers',
        title: 'Dealers',
        iconKey: 'briefcase',
        accentColor: '#3ADB30',
        tintColor: 'rgba(58, 219, 48, 0.12)',
    },
    {
        key: 'playlists',
        title: 'Playlists',
        iconKey: 'play',
        accentColor: '#095AF3',
        tintColor: 'rgba(9, 90, 243, 0.12)',
        detailRoute: (playlistId: string): string => `/playlists/${playlistId}`,
    },
    {
        key: 'blocks',
        title: 'Blocks',
        iconKey: 'block',
        accentColor: '#FFA500',
        tintColor: 'rgba(255, 165, 0, 0.12)',
    },
    {
        key: 'hosts',
        title: 'Hosts',
        iconKey: 'mapFolded',
        accentColor: '#26A69A',
        tintColor: 'rgba(38, 166, 154, 0.12)',
    },
    {
        key: 'licenses',
        title: 'Licenses',
        iconKey: 'barcode',
        accentColor: '#3926A6',
        tintColor: 'rgba(57, 38, 166, 0.12)',
        detailRoute: (licenseId: string): string => `/licenses/${licenseId}`,
    },
];

/** Skeleton rows shown per column while the tree loads */
export const PLAYING_WHERE_SKELETON_ROWS: readonly number[] = [1, 2, 3];
