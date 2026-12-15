/** Core Imports */
import { ApiChannelPlayingWhereDealer } from '@core/services/channels/channel.interfaces';

/** One block that plays the channel a dealer is about to remove. */
export interface ChannelRemoveAffectedBlock {
    /** Block id. */
    blockId: string;
    /** Block name. */
    blockName: string;
    /** Name of the playlist the block sits in. */
    playlistName: string;
    /** Name of the dealer that owns the playlist. */
    dealerName: string;
    /** Number of screens (licenses) that play the block. */
    screenCount: number;
}

/** Loading state of the affected-blocks lookup behind the Remove Channel confirmation. */
export type ChannelRemoveImpactState = 'loading' | 'ready' | 'error';

/** Affected blocks and their lookup state for the Remove Channel confirmation. */
export interface ChannelRemoveImpact {
    /** Whether the lookup is running, finished or failed. */
    state: ChannelRemoveImpactState;
    /** Blocks that play the channel; empty until the lookup finishes. */
    blocks: ChannelRemoveAffectedBlock[];
}

/** Most blocks listed by name before the rest are summed up as "and N more". */
export const CHANNEL_REMOVE_MAX_LISTED_BLOCKS = 5;

/**
 * Flattens a Playing Where reply into the blocks that play the channel.
 *
 * @param dealers - The Playing Where reply for the channel.
 * @param allDealers - True to keep every dealer branch (Dealer Admin); false keeps only the first (Dealer).
 * @returns The affected blocks in reply order.
 */
export function collectChannelRemoveBlocks(
    dealers: ApiChannelPlayingWhereDealer[],
    allDealers: boolean,
): ChannelRemoveAffectedBlock[] {
    const branches = allDealers ? dealers : dealers.slice(0, 1);

    return branches.flatMap((dealer) =>
        dealer.playlists.flatMap((playlist) =>
            playlist.blocks.map((block) => ({
                blockId: block.blockId,
                blockName: block.blockName,
                playlistName: playlist.playlistName,
                dealerName: dealer.dealerName,
                screenCount: block.hosts.reduce((sum, host) => sum + host.licenses.length, 0),
            })),
        ),
    );
}

/**
 * Builds the Remove Channel confirmation message, naming the blocks that use the channel.
 *
 * @param channelName - Name of the channel being removed.
 * @param impact - The affected-blocks lookup, or null when it was not run.
 * @param showDealer - True to name each block's dealer (Dealer Admin).
 * @returns The message as HTML for the confirmation modal.
 */
export function buildChannelRemoveMessage(
    channelName: string,
    impact: ChannelRemoveImpact | null,
    showDealer: boolean,
): string {
    const intro = `This removes <strong>${escapeHtml(channelName || 'this channel')}</strong> from your Channel page.`;
    const outro = 'You can add it again from the Showcase.';

    if (!impact) return `${intro} ${outro}`;
    if (impact.state === 'loading') return `${intro}<br><br>Checking which blocks use it…`;
    if (impact.state === 'error') {
        return `${intro}<br><br>Could not check which blocks use it. ${outro}`;
    }
    if (!impact.blocks.length) return `${intro} It is not used in any block. ${outro}`;

    const listed = impact.blocks.slice(0, CHANNEL_REMOVE_MAX_LISTED_BLOCKS).map((block) => {
        const where = [showDealer ? block.dealerName : '', block.playlistName]
            .filter(Boolean)
            .map(escapeHtml)
            .join(' · ');
        const screens = `${block.screenCount} ${block.screenCount === 1 ? 'screen' : 'screens'}`;
        return `• <strong>${escapeHtml(block.blockName)}</strong> (${where}, ${screens})`;
    });
    const hidden = impact.blocks.length - listed.length;
    if (hidden > 0) listed.push(`and ${hidden} more`);

    const count = impact.blocks.length;
    const heading = `It is used in ${count} ${count === 1 ? 'block' : 'blocks'}, which will be affected:`;

    return `${intro}<br><br>${heading}<br>${listed.join('<br>')}<br><br>${outro}`;
}

/**
 * Escapes text for use inside the confirmation's HTML message.
 *
 * @param value - Raw text.
 * @returns The text with HTML special characters escaped.
 */
function escapeHtml(value: string): string {
    return value
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;');
}
