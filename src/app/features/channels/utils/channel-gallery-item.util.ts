/** Local Imports */
import {
    GenreItem,
    GenreObject,
} from '@features/channels/components/channel/channels-list/channels-list.interfaces';

/**
 * Maps raw channel rows to the tiles `app-channel-gallery` renders.
 *
 * @remarks
 * Shared by the Channel tab and the Collections tab so both draw the same channel card. Rows
 * are typed loosely because the gallery and detail endpoints disagree on field names
 * (`duration` vs `channelDuration`, `genreId` vs `genreIds`, `thumbnail` vs `thumbnailUrl`).
 *
 * @param rawChannels - Channel rows straight from the API.
 * @param genres - Every known genre, used to resolve genre ids to names and colours.
 * @returns The mapped gallery items.
 */
export function mapChannelsToGalleryItems(
    rawChannels: unknown[],
    genres: GenreObject[],
): GenreItem[] {
    const genreIdLookupMap = new Map<string, GenreObject>();
    genres.forEach((g) => {
        const id = String(g.genreId || '');
        if (id) genreIdLookupMap.set(id, g);
    });

    return rawChannels.map((c) => {
        const channel = c as {
            id?: string;
            channelId?: string;
            name?: string;
            channelName?: string;
            thumbnailUrl?: string;
            thumbnail?: string;
            genreName?: string;
            genreNames?: string[];
            genreIds?: string | string[];
            genreId?: string;
            genre?: { genreId?: string };
            duration?: number | string;
            channelDuration?: number | string;
            description?: string;
            createdAt?: string;
            createdBy?: unknown;
            createdByName?: string;
            totalContents?: number;
            totalContent?: number;
            total_contents?: number;
            contents?: unknown[];
            metadata?: { genre?: string; duration?: number | string };
        };

        const appliedGenreIdsList =
            channel.genreIds ??
            channel.genreId ??
            channel.genre?.genreId ??
            channel.metadata?.genre ??
            '';
        const firstGenreId =
            typeof appliedGenreIdsList === 'string' && appliedGenreIdsList.includes(',')
                ? appliedGenreIdsList.split(',')[0].trim()
                : appliedGenreIdsList;

        const idCollection: string[] = Array.isArray(appliedGenreIdsList)
            ? appliedGenreIdsList
            : typeof appliedGenreIdsList === 'string' && appliedGenreIdsList
              ? appliedGenreIdsList
                    .split(',')
                    .map((s: string) => s.trim())
                    .filter(Boolean)
              : [];

        const resolvedGenreObjects = idCollection
            .map((id: string) => genreIdLookupMap.get(id))
            .filter((g): g is GenreObject => !!g);

        const genreNameLabel =
            channel.genreName ||
            (Array.isArray(channel.genreNames) ? channel.genreNames.join(', ') : '') ||
            resolvedGenreObjects.map((g) => g.genreName).join(', ');

        const resolvedDuration =
            channel.duration ?? channel.channelDuration ?? channel.metadata?.duration ?? 0;
        const resolvedTotalContents =
            channel.totalContents ??
            channel.totalContent ??
            channel.total_contents ??
            (Array.isArray(channel.contents) ? channel.contents.length : 0);

        return {
            // Prefer the stable channel UUID for routing; fall back to numeric id only if needed.
            id: channel.channelId || channel.id || '',
            name: channel.channelName || channel.name || '',
            type: 'image' as const,
            src: channel.thumbnailUrl || channel.thumbnail || '',
            genreName: genreNameLabel || '—',
            genreObjects: resolvedGenreObjects,
            duration: String(resolvedDuration || 0),
            showThumbnailInfoTag: !!genreNameLabel && genreNameLabel !== '—',
            infoTagText: genreNameLabel || '',
            /**
             * Real per-channel genre names, not the single comma-joined `infoTagText`
             * above — renders as separate chips, collapsing extras behind "+N" past
             * `infoTagMaxVisible`, per `ThumbnailItem.infoTagTexts`'s own doc ("wins over
             * infoTagText" when set).
             */
            infoTagTexts: resolvedGenreObjects.map((g) => g.genreName),
            infoTagMaxVisible: 1,
            infoTagVariant:
                resolvedGenreObjects.length > 0 ? ('custom' as unknown as string) : undefined,
            infoTagTextColor: resolvedGenreObjects[0]?.textColor || '#FFFFFF',
            infoTagBackgroundColor: resolvedGenreObjects[0]?.bgColor || '',
            infoTagStyles: resolvedGenreObjects.map((genre) => ({
                text: genre.textColor,
                bg: genre.bgColor,
            })),
            /**
             * The design's cap. Left unset, pantry derives it from `--thumbnail-size`,
             * which its own `max-width: 768px` query drops to 120px — a 60px chip that
             * clipped every multi-syllable genre to five characters on phones and
             * tablets ("Docum...", "Entertai...").
             */
            infoTagMaxWidth: '120px',
            createdBy: channel.createdBy,
            createdByName: channel.createdByName,
            totalContents: Number(resolvedTotalContents || 0),
            metadata: {
                genre: String(firstGenreId || '—'),
                description: channel.description || '',
                createdAt: channel.createdAt || '',
                duration: String(resolvedDuration || 0),
            },
        } as GenreItem;
    });
}
