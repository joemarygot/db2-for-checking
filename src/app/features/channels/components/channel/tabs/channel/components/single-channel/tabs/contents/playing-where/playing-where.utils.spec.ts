/** Core Imports */
import { ApiChannelPlayingWhereDealer } from '@core/services/channels/channel.interfaces';

/** Local Imports */
import { PLAYING_WHERE_COLUMNS } from './playing-where.constants';
import { toPlayingWhereColumns } from './playing-where.utils';

describe('toPlayingWhereColumns', () => {
    /** The options of one column, by its key. */
    const optionsOf = (dealers: unknown[], key: string): unknown[] =>
        toPlayingWhereColumns(dealers as ApiChannelPlayingWhereDealer[]).find(
            (column) => column.key === key,
        )!.options;

    it('[E13] returns every column, each with no options, when there are no dealers', () => {
        const columns = toPlayingWhereColumns([]);

        expect(columns.map((column) => column.key)).toEqual(
            PLAYING_WHERE_COLUMNS.map((column) => column.key),
        );
        columns.forEach((column) => expect(column.options).toEqual([]));
    });

    it('[E14] flattens the tree into path ids chained by parentId, "—" for blank names, and tolerates missing children', () => {
        const dealers = [
            {
                dealerId: 'd1',
                dealerName: '',
                playlists: [
                    {
                        playlistId: 'p1',
                        playlistName: 'Morning',
                        blocks: [
                            {
                                blockId: 'b1',
                                blockName: 'Promo',
                                hosts: [
                                    {
                                        hostId: 'h1',
                                        hostName: 'Cafe',
                                        licenses: [{ licenseId: 'l1', licenseAlias: '' }],
                                    },
                                ],
                            },
                        ],
                    },
                ],
            },
            { dealerId: 'd2', dealerName: 'Second' },
        ];

        expect(optionsOf(dealers, 'dealers')).toEqual([
            { id: 'd1', entityId: 'd1', label: '—' },
            { id: 'd2', entityId: 'd2', label: 'Second' },
        ]);
        expect(optionsOf(dealers, 'playlists')).toEqual([
            { id: 'd1/p1', entityId: 'p1', label: 'Morning', parentId: 'd1' },
        ]);
        expect(optionsOf(dealers, 'blocks')).toEqual([
            { id: 'd1/p1/b1', entityId: 'b1', label: 'Promo', parentId: 'd1/p1' },
        ]);
        expect(optionsOf(dealers, 'hosts')).toEqual([
            { id: 'd1/p1/b1/h1', entityId: 'h1', label: 'Cafe', parentId: 'd1/p1/b1' },
        ]);
        expect(optionsOf(dealers, 'licenses')).toEqual([
            { id: 'd1/p1/b1/h1/l1', entityId: 'l1', label: '—', parentId: 'd1/p1/b1/h1' },
        ]);
    });
});
