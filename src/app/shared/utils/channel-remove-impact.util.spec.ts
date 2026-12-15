import { ApiChannelPlayingWhereDealer } from '@core/services/channels/channel.interfaces';
import {
    buildChannelRemoveMessage,
    ChannelRemoveAffectedBlock,
    collectChannelRemoveBlocks,
} from './channel-remove-impact.util';

const DEALERS: ApiChannelPlayingWhereDealer[] = [
    {
        dealerId: 'd1',
        dealerName: 'Lakeside Dental Group',
        playlists: [
            {
                playlistId: 'p1',
                playlistName: 'Lobby Loop',
                blocks: [
                    {
                        blockId: 'b1',
                        blockName: 'Main Block',
                        hosts: [
                            {
                                hostId: 'h1',
                                hostName: 'Riverside Plaza',
                                licenses: [
                                    { licenseId: 'l1', licenseAlias: 'Screen 1A' },
                                    { licenseId: 'l2', licenseAlias: 'Screen 1B' },
                                ],
                            },
                            {
                                hostId: 'h2',
                                hostName: 'Harbor Point',
                                licenses: [{ licenseId: 'l3', licenseAlias: 'Screen 2A' }],
                            },
                        ],
                    },
                ],
            },
        ],
    },
    {
        dealerId: 'd2',
        dealerName: 'Harbor Coffee Roasters',
        playlists: [
            {
                playlistId: 'p2',
                playlistName: 'Morning Rotation',
                blocks: [{ blockId: 'b2', blockName: 'Opening Block', hosts: [] }],
            },
        ],
    },
];

/**
 * Builds a list of made-up affected blocks.
 *
 * @param count - How many blocks to build.
 * @returns The blocks.
 */
function buildBlocks(count: number): ChannelRemoveAffectedBlock[] {
    return Array.from({ length: count }, (_, index) => ({
        blockId: `b${index}`,
        blockName: `Block ${index + 1}`,
        playlistName: 'Lobby Loop',
        dealerName: 'Lakeside Dental Group',
        screenCount: 1,
    }));
}

describe('collectChannelRemoveBlocks', () => {
    it('keeps only the first dealer branch for Dealer and counts its screens', () => {
        expect(collectChannelRemoveBlocks(DEALERS, false)).toEqual([
            {
                blockId: 'b1',
                blockName: 'Main Block',
                playlistName: 'Lobby Loop',
                dealerName: 'Lakeside Dental Group',
                screenCount: 3,
            },
        ]);
    });

    it('keeps every dealer branch for Dealer Admin', () => {
        expect(collectChannelRemoveBlocks(DEALERS, true).map((block) => block.blockId)).toEqual([
            'b1',
            'b2',
        ]);
    });
});

describe('buildChannelRemoveMessage', () => {
    it('names each affected block with its playlist and screen count', () => {
        const message = buildChannelRemoveMessage(
            'Stadium Sounds',
            { state: 'ready', blocks: collectChannelRemoveBlocks(DEALERS, false) },
            false,
        );
        expect(message).toContain('<strong>Stadium Sounds</strong>');
        expect(message).toContain('It is used in 1 block, which will be affected:');
        expect(message).toContain('<strong>Main Block</strong> (Lobby Loop, 3 screens)');
        expect(message).not.toContain('Lakeside Dental Group');
    });

    it('adds the dealer name for Dealer Admin', () => {
        const message = buildChannelRemoveMessage(
            'Stadium Sounds',
            { state: 'ready', blocks: collectChannelRemoveBlocks(DEALERS, true) },
            true,
        );
        expect(message).toContain('(Lakeside Dental Group · Lobby Loop, 3 screens)');
        expect(message).toContain('(Harbor Coffee Roasters · Morning Rotation, 0 screens)');
    });

    it('lists five blocks and sums up the rest', () => {
        const message = buildChannelRemoveMessage(
            'Stadium Sounds',
            { state: 'ready', blocks: buildBlocks(7) },
            false,
        );
        expect(message).toContain('It is used in 7 blocks');
        expect(message).toContain('Block 5');
        expect(message).not.toContain('Block 6');
        expect(message).toContain('and 2 more');
    });

    it('says so when no block uses the channel', () => {
        expect(
            buildChannelRemoveMessage('Stadium Sounds', { state: 'ready', blocks: [] }, false),
        ).toContain('It is not used in any block.');
    });

    it('shows the loading and error states', () => {
        expect(
            buildChannelRemoveMessage('Stadium Sounds', { state: 'loading', blocks: [] }, false),
        ).toContain('Checking which blocks use it…');
        expect(
            buildChannelRemoveMessage('Stadium Sounds', { state: 'error', blocks: [] }, false),
        ).toContain('Could not check which blocks use it.');
    });

    it('escapes names before they reach the HTML message', () => {
        expect(buildChannelRemoveMessage('<b>x</b>', null, false)).toContain(
            '<strong>&lt;b&gt;x&lt;/b&gt;</strong>',
        );
    });
});
