/** Core Imports */
import { ApiChannel } from '@core';

/** How long a still is held on screen when the channel gives it no duration */
export const DEFAULT_IMAGE_HOLD_MS = 5000;

/** File extensions treated as video when the API returns no MIME type */
const VIDEO_EXTENSIONS = ['.mp4', '.webm', '.ogg', '.mov', '.m4v'];

/** One playable step of a channel's rotation. */
export interface PreviewContent {
    /** Whether the step plays as video or is held as a still. */
    kind: 'video' | 'image';
    /** Source URL for the media element. */
    url: string;
    /** How long a still is held, in milliseconds. Ignored for video. */
    holdMs: number;
}

/**
 * Maps a channel's contents into the ordered steps of its rotation.
 *
 * @remarks Contents are sorted by their placement in the channel rather than payload order, and
 * anything without a URL is dropped. A content counts as video by MIME type, falling back to the
 * file name and then the URL, because the API does not always return `fileType`.
 * @param channel - Channel detail carrying its contents.
 * @returns The rotation, in play order; empty when the channel has nothing playable.
 */
export function toPreviewContents(channel: ApiChannel | undefined): PreviewContent[] {
    const contents = channel?.contents ?? [];

    return contents
        .slice()
        .sort((a, b) => (a.channelMeta?.sequenceOrder ?? 0) - (b.channelMeta?.sequenceOrder ?? 0))
        .map((item) => {
            const url = item.content?.url ?? '';
            if (!url) return null;

            const fileType = item.content?.fileType ?? '';
            const fileName = item.content?.fileName ?? '';
            const isVideo =
                fileType.startsWith('video') ||
                VIDEO_EXTENSIONS.some((ext) => fileName.toLowerCase().endsWith(ext)) ||
                VIDEO_EXTENSIONS.some((ext) => url.toLowerCase().includes(ext));

            const seconds = Number(item.channelMeta?.duration ?? item.content?.duration ?? 0);
            const holdMs = seconds > 0 ? seconds * 1000 : DEFAULT_IMAGE_HOLD_MS;

            return { kind: isVideo ? 'video' : 'image', url, holdMs } as PreviewContent;
        })
        .filter((step): step is PreviewContent => step !== null);
}
