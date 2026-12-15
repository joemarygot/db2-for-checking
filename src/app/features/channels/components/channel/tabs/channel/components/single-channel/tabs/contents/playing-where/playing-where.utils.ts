/** Core Imports */
import { ApiChannelPlayingWhereDealer } from '@core/services/channels/channel.interfaces';

/** Local Imports */
import { PLAYING_WHERE_COLUMNS } from './playing-where.constants';
import {
    PlayingWhereColumn,
    PlayingWhereColumnKey,
    PlayingWhereOption,
} from './playing-where.interfaces';

/**
 * Flattens the Playing Where tree into the five drill-down columns, keyed by path ids.
 *
 * @param dealers - The dealer roots returned by the API.
 * @returns The columns, each holding every row of its level.
 */
export function toPlayingWhereColumns(
    dealers: ApiChannelPlayingWhereDealer[],
): PlayingWhereColumn[] {
    const options: Record<PlayingWhereColumnKey, PlayingWhereOption[]> = {
        dealers: [],
        playlists: [],
        blocks: [],
        hosts: [],
        licenses: [],
    };

    for (const dealer of dealers) {
        const dealerPath = dealer.dealerId;
        options.dealers.push({
            id: dealerPath,
            entityId: dealer.dealerId,
            label: dealer.dealerName || '—',
        });

        for (const playlist of dealer.playlists ?? []) {
            const playlistPath = `${dealerPath}/${playlist.playlistId}`;
            options.playlists.push({
                id: playlistPath,
                entityId: playlist.playlistId,
                label: playlist.playlistName || '—',
                parentId: dealerPath,
            });

            for (const block of playlist.blocks ?? []) {
                const blockPath = `${playlistPath}/${block.blockId}`;
                options.blocks.push({
                    id: blockPath,
                    entityId: block.blockId,
                    label: block.blockName || '—',
                    parentId: playlistPath,
                });

                for (const host of block.hosts ?? []) {
                    const hostPath = `${blockPath}/${host.hostId}`;
                    options.hosts.push({
                        id: hostPath,
                        entityId: host.hostId,
                        label: host.hostName || '—',
                        parentId: blockPath,
                    });

                    for (const license of host.licenses ?? []) {
                        options.licenses.push({
                            id: `${hostPath}/${license.licenseId}`,
                            entityId: license.licenseId,
                            label: license.licenseAlias || '—',
                            parentId: hostPath,
                        });
                    }
                }
            }
        }
    }

    return PLAYING_WHERE_COLUMNS.map((column) => ({ ...column, options: options[column.key] }));
}
