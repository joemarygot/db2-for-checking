/** Angular Imports */
import { DestroyRef, inject, Injectable, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';

/** Third Party Imports */
import { PlaylistContent } from '@ntv360/component-pantry';
import { catchError, map, of } from 'rxjs';

/** Core Imports */
import { ApiPlaylistContent, PlaylistsService } from '@core';

/** Shared Imports */
import { BlockCardItem } from '@shared/components';
import { getContentType, getThumbnailToShow, withLoading } from '@shared/utils';

/** Local Imports */
import { CREATE_SCREEN_PLAYLIST_CONTENT_LIMIT } from '@features/screens/constants/create-screen.constants';
import { CreateScreenPreviewContent } from '@features/screens/interfaces';

/** Seconds a non-video item with no duration plays in the template preview. */
const PREVIEW_DEFAULT_DURATION_SECONDS: number = 20;

/**
 * Turns one playlist item into what the template preview plays. A Block becomes one item per
 * entry; a channel entry shows its thumbnail, since it has no media file of its own.
 *
 * @param content - The playlist item.
 * @returns The item itself, or one item per Block entry.
 */
export function toTemplatePreviewContents(content: CreateScreenPreviewContent): PlaylistContent[] {
    if (!content.isBlock) return [content];

    return (content.blockItems ?? []).map((item, index) => {
        const isVideo = item.type === 'video';
        return {
            id: `${content.id}-${index}`,
            title: item.name,
            type: isVideo ? 'VIDEO' : 'IMAGE',
            src: isVideo
                ? (item.mediaUrl ?? '')
                : item.type === 'channel'
                  ? item.thumbnail || item.mediaUrl || ''
                  : item.mediaUrl || item.thumbnail,
            thumbnail: item.thumbnail,
            duration: isVideo
                ? (item.duration ?? undefined)
                : item.duration || PREVIEW_DEFAULT_DURATION_SECONDS,
        };
    });
}

/**
 * Playlist content of the Create Screen flow, loaded once and shared by the Assign Playlist and
 * Publish steps, so the second step doesn't fetch what the first already has.
 *
 * @remarks
 * Provided by the Create Screen page, so it lives and dies with the flow.
 */
@Injectable()
export class CreateScreenContentsStore {
    /** Playlists API, the source of playlist content. */
    private playlistsService = inject(PlaylistsService);

    /** Destroy ref for subscription teardown. */
    private destroyRef = inject(DestroyRef);

    /** Playlist content already loaded, keyed by playlist id. */
    public contents = signal<Record<string, CreateScreenPreviewContent[]>>({});

    /** Whether a reload is fetching. */
    public isReloading = signal<boolean>(false);

    /** Playlists whose content was already requested, so a playlist is fetched once. */
    private requested: Set<string> = new Set<string>();

    /**
     * Loads a playlist's content, unless it is loaded or on its way.
     *
     * @param playlistId - Playlist to load.
     * @param tracked - Whether to show the reload spinner while it loads, and fetch again.
     */
    public load(playlistId: string, tracked: boolean = false): void {
        if (!tracked && (this.contents()[playlistId] || this.requested.has(playlistId))) return;
        this.requested.add(playlistId);

        const request = this.playlistsService
            .getPlaylistContents(playlistId, {
                page: 1,
                limit: CREATE_SCREEN_PLAYLIST_CONTENT_LIMIT,
            })
            .pipe(
                map((res) =>
                    (res.data?.playlistContents ?? [])
                        .slice(0, CREATE_SCREEN_PLAYLIST_CONTENT_LIMIT)
                        .map((c) => this.mapContent(c)),
                ),
                catchError(() => of([] as CreateScreenPreviewContent[])),
                takeUntilDestroyed(this.destroyRef),
            );

        (tracked ? request.pipe(withLoading(this.isReloading)) : request).subscribe((contents) =>
            this.contents.update((current) => ({ ...current, [playlistId]: contents })),
        );
    }

    /**
     * Forgets everything loaded and fetches the given playlists again.
     *
     * @param playlistIds - Playlists to reload.
     */
    public reload(playlistIds: string[]): void {
        this.contents.set({});
        this.requested.clear();
        new Set(playlistIds).forEach((id) => this.load(id, true));
    }

    /**
     * A playlist's content as the template preview plays it: each Block is split into its own
     * entries, since the Block row itself has no picture or video of its own.
     *
     * @param playlistId - Playlist to read.
     * @returns The loaded content, Blocks expanded; empty until the playlist has loaded.
     */
    public templateContents(playlistId: string): PlaylistContent[] {
        return (this.contents()[playlistId] ?? []).flatMap((content) =>
            toTemplatePreviewContents(content),
        );
    }

    /**
     * Maps an API playlist item to the pantry's playlist content shape. A Block row stays one
     * item, named after the Block and thumbnailed by its first entry.
     *
     * @param content - The playlist item.
     * @returns The item as the editor and the preview draw it.
     */
    private mapContent(content: ApiPlaylistContent): CreateScreenPreviewContent {
        const entries = content.contents ?? [];
        const media = entries[0];
        const isVideo = getContentType(media?.fileType ?? media?.fileName ?? '') === 'video';
        const isBlock = String(content.contentType).toLowerCase() === 'block';
        const metadataName = content.metadata?.['name'];
        const blockName =
            content.block?.blockName ||
            (typeof metadataName === 'string' && metadataName ? metadataName : 'Untitled Block');
        return {
            id: content.playlistContentId,
            title: isBlock ? blockName : (media?.title ?? ''),
            type: content.channelId ? 'FEED' : isVideo ? 'VIDEO' : 'IMAGE',
            src: media?.url ?? '',
            thumbnail: media ? getThumbnailToShow(media) : '',
            duration: content.duration ?? media?.duration,
            ...(isBlock
                ? {
                      isBlock,
                      blockItemCount: entries.length,
                      blockItems: entries.map((entry) => this.toBlockCardItem(entry)),
                  }
                : {}),
        };
    }

    /**
     * Maps one of a Block's own entries — image, video or channel — to the `app-block-card` item.
     *
     * @param entry - The media or channel entry (`content.contents[n]`).
     * @returns The entry as a {@link BlockCardItem}.
     */
    private toBlockCardItem(entry: ApiPlaylistContent['contents'][number]): BlockCardItem {
        const channel = entry as {
            channelId?: string;
            name?: string;
            channelName?: string;
            thumbnailUrl?: string;
        };
        const isChannel = !!channel.channelId;
        return {
            id: entry.contentId || channel.channelId || '',
            name:
                entry.title ||
                entry.fileName ||
                channel.name ||
                channel.channelName ||
                (isChannel ? 'Untitled' : ''),
            type: isChannel
                ? 'channel'
                : getContentType(entry.fileType ?? entry.fileName) === 'video'
                  ? 'video'
                  : 'image',
            thumbnail: isChannel
                ? (entry.thumbnail ?? channel.thumbnailUrl ?? '')
                : getThumbnailToShow(entry),
            mediaUrl: entry.url,
            duration: entry.duration,
        };
    }
}
