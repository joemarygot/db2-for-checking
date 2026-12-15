/** Core Imports */
import { ApiBlock, ApiBlockContent, ApiPlaylistContent, ApiPlaylistContentEntry } from '@core';

/** Shared Imports */
import { getContentType } from '@shared/utils';

/** Local Imports */
import type {
    UiPlaylistBlockCard,
    UiPlaylistBlockDetails,
    UiPlaylistCard,
    UiPlaylistGridCell,
    UiPlaylistSingleCard,
} from '@features/playlists/interfaces';

/**
 * Whether a playlist content is a Block rather than a single image, video or channel.
 *
 * @param item - The playlist content.
 * @returns `true` when the content points to a Block.
 */
export function isBlockPlaylistContent(item: ApiPlaylistContent): boolean {
    return String(item.contentType).toLowerCase() === 'block';
}

/**
 * Maps one media entry of a playlist content to a single card.
 *
 * @param entry - The media entry (`contents[n]`), or the playlist content itself.
 * @param item - The playlist content owning the entry.
 * @param isBlockEntry - Whether the entry sits inside a Block, whose own duration is not the entry's.
 * @returns The single card.
 */
export function toSinglePlaylistCard(
    entry: ApiPlaylistContentEntry,
    item: ApiPlaylistContent,
    isBlockEntry = false,
): UiPlaylistSingleCard {
    const fileType = entry.fileType ?? entry.fileName ?? item.contentType;
    // A media record reports 0 for a static image, which would hide the length the playlist gives
    // it, so only a positive length takes precedence over the playlist content's own.
    const entryDuration = Number(entry.duration);
    const duration =
        entryDuration > 0 ? entryDuration : isBlockEntry ? 0 : Number(item.duration ?? 0);
    const isChannel = !!(entry.channelId || item.channelId);

    return {
        kind: 'single',
        id: item.playlistContentId,
        contentId: item.contentId || entry.contentId || entry.channelId || item.channelId || '',
        position: 0,
        name: entry.title ?? entry.fileName ?? entry.name ?? entry.channelName ?? 'Untitled',
        type: isChannel ? 'channel' : (getContentType(fileType) as 'image' | 'video'),
        thumbnail: entry.thumbnail ?? entry.thumbnailUrl ?? entry.url ?? '',
        mediaUrl: entry.url ?? '',
        duration: duration > 0 ? duration : null,
        dateAdded: item.createdAt ?? null,
        uploader: entry.createdByName?.trim() ?? '',
        isFullscreen: !!item.isFullscreen,
        schedule: item.schedules?.[0],
        itemDuration: item.duration ?? null,
        fileSize: entry.fileSize ?? null,
    };
}

/**
 * Groups a Block's saved entries' durations by the content or channel they point to, in the
 * Block's own order, so each card can take the next one for its id.
 *
 * @param entries - The Block's saved entries.
 * @returns The positive durations, keyed by content or channel id.
 */
function toSavedDurations(entries: ApiBlockContent[]): Map<string, number[]> {
    const durations = new Map<string, number[]>();

    [...entries]
        .sort((a, b) => a.sequence - b.sequence)
        .forEach((entry) => {
            const id: string | null = entry.channelId || entry.contentId;
            const duration: number = Number(entry.duration);
            if (!id || !(duration > 0)) return;
            durations.set(id, [...(durations.get(id) ?? []), duration]);
        });

    return durations;
}

/**
 * Maps a `block` playlist content to a Block card.
 *
 * @param item - The playlist content pointing to the Block.
 * @param details - The Block and its saved entries, when they could be fetched.
 * @returns The Block card.
 */
export function toBlockPlaylistCard(
    item: ApiPlaylistContent,
    details?: UiPlaylistBlockDetails,
): UiPlaylistBlockCard {
    const contents: ApiPlaylistContentEntry[] = Array.isArray(item.contents) ? item.contents : [];
    const block: ApiBlock | undefined = details?.block ?? undefined;
    const savedDurations = toSavedDurations(details?.entries ?? []);
    const items: UiPlaylistSingleCard[] = contents.map((entry) => {
        const card = toSinglePlaylistCard(entry, item, true);
        const saved = savedDurations.get(entry.channelId || entry.contentId || '')?.shift();
        return saved ? { ...card, duration: saved } : card;
    });
    const itemsDuration = items.reduce((sum, card) => sum + (card.duration ?? 0), 0);
    const metadataName = item.metadata?.['name'];
    const name =
        block?.blockName ||
        (typeof metadataName === 'string' && metadataName ? metadataName : 'Untitled Block');

    return {
        kind: 'block',
        id: item.playlistContentId,
        blockId: item.blockId || undefined,
        position: 0,
        name,
        metadata: block?.metadata ?? null,
        isFullscreen: item.isFullscreen,
        schedule: item.schedules?.[0],
        // The Block's own total sums every active entry; the cards only know the entries that
        // carry a saved duration, so on their own they leave an entry without one out.
        totalDuration: Number(block?.totalDuration) || itemsDuration || Number(item.duration ?? 0),
        totalContent: items.length || block?.totalContent || 0,
        items,
        dateAdded: item.createdAt ?? null,
        uploader: (item.block?.createdByName ?? block?.createdByName)?.trim() ?? '',
    };
}

/**
 * Maps the API's playlist contents to grid cards. A `block` item becomes one Block card carrying
 * its entries in their internal order; any other item yields one card per media entry.
 *
 * @param playlistContents - The `playlistContents` array from the playlist contents endpoint.
 * @param blocks - The Blocks the contents point to, with their saved entries, keyed by `blockId`.
 * @returns The cards in playlist order.
 */
export function mapPlaylistContentsToCards(
    playlistContents: ApiPlaylistContent[],
    blocks: Map<string, UiPlaylistBlockDetails> = new Map(),
): UiPlaylistCard[] {
    return playlistContents.flatMap<UiPlaylistCard>((item) => {
        if (isBlockPlaylistContent(item)) {
            return [toBlockPlaylistCard(item, blocks.get(item.blockId ?? ''))];
        }

        const contents: ApiPlaylistContentEntry[] = Array.isArray(item.contents)
            ? item.contents
            : [];
        const entries = contents.length ? contents : [item];
        return entries.map((entry) => toSinglePlaylistCard(entry, item));
    });
}

/**
 * Cuts a Block into the pieces that sit on one row each. An item is never split: a channel takes
 * two columns, anything else one. When not even the first item fits what is left of the row, the
 * Block starts on the next row instead.
 *
 * @param block - The Block to place.
 * @param columns - Columns of the grid.
 * @param used - Columns already taken in the row the Block starts on.
 * @returns The pieces in order, and how many columns are taken in the row the Block ends on.
 */
export function splitBlockIntoRows(
    block: UiPlaylistBlockCard,
    columns: number,
    used: number,
): { segments: { items: UiPlaylistSingleCard[]; span: number }[]; used: number } {
    const segments: { items: UiPlaylistSingleCard[]; span: number }[] = [];
    const remaining = [...block.items];
    let taken = used;

    if (!remaining.length) {
        return { segments: [{ items: [], span: 1 }], used: (taken + 1) % columns };
    }

    while (remaining.length) {
        const items: UiPlaylistSingleCard[] = [];
        let span = 0;

        while (remaining.length) {
            // A channel that would only fit one column is drawn one column wide (see the Block
            // card's `wideChannels`), as the single playlist page does.
            const free = columns - taken - span;
            const width = remaining[0].type === 'channel' && free !== 1 ? 2 : 1;
            if (width > free) break;

            items.push(remaining.shift() as UiPlaylistSingleCard);
            span += width;
        }

        if (!items.length) {
            taken = 0;
            continue;
        }

        segments.push({ items, span });
        taken = (taken + span) % columns;
    }

    return { segments, used: taken };
}

/**
 * Lays the cards out as the boxes a grid draws, in reading order. A Block that does not fit in
 * what is left of its row is cut at the last item that does, and carries on in the next row.
 *
 * @param cards - The cards to lay out.
 * @param columns - Columns of the grid.
 * @returns The grid cells in order.
 */
export function buildPlaylistGridCells(
    cards: UiPlaylistCard[],
    columns: number,
): UiPlaylistGridCell[] {
    const cells: UiPlaylistGridCell[] = [];
    const seen = new Map<string, number>();
    let used = 0;

    // Cards that share an id (the entries of one playlist item) are told apart by their order.
    const keyOf = (id: string): string => {
        const count = (seen.get(id) ?? 0) + 1;
        seen.set(id, count);
        return count === 1 ? id : `${id}#${count}`;
    };

    cards.forEach((card, index) => {
        const key = keyOf(card.id);

        if (card.kind === 'single') {
            cells.push({ kind: 'single', key, index, card });
            used = (used + 1) % columns;
            return;
        }

        const split = splitBlockIntoRows(card, columns, used);
        const segments = split.segments;
        used = split.used;

        segments.forEach((segment, part) => {
            cells.push({
                kind: 'block',
                key: `${key}-${part}`,
                index,
                card,
                items: segment.items,
                span: segment.span,
                part:
                    segments.length === 1
                        ? 'whole'
                        : part === 0
                          ? 'start'
                          : part === segments.length - 1
                            ? 'end'
                            : 'middle',
            });
        });
    });

    return cells;
}
