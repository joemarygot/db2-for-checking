/** Core Imports */
import { ApiAdvertiserContent } from '@core/services/advertisers/advertisers.interface';

/** Fields of an uploaded file the advertiser's content list needs. */
export interface MockAdvertiserUpload {
    /** Id of the content record. */
    contentId: string;
    /** File name. */
    fileName: string;
    /** MIME type. */
    fileType: string;
    /** Preview image address. */
    thumbnail?: string;
    /** Length in seconds for videos. */
    duration?: number | null;
    /** Size in bytes. */
    fileSize: number;
}

/** Ads uploaded for an advertiser this session, newest first, by advertiser id. */
const uploads: Map<string, ApiAdvertiserContent[]> = new Map();

/**
 * Keeps an uploaded file so the advertiser's Content tab lists it.
 *
 * @param advertiserId - Advertiser the file was assigned to.
 * @param upload - The uploaded file.
 */
export function recordAdvertiserUpload(advertiserId: string, upload: MockAdvertiserUpload): void {
    const isVideo = upload.fileType.startsWith('video');
    const row: ApiAdvertiserContent = {
        contentId: upload.contentId,
        title: upload.fileName,
        kind: isVideo ? 'video' : 'image',
        thumbnailUrl: upload.thumbnail ?? `https://picsum.photos/seed/${upload.contentId}/640/360`,
        durationSeconds: isVideo ? (upload.duration ?? 15) : null,
        sizeBytes: upload.fileSize,
        uploadedAt: new Date().toISOString(),
        isScheduled: false,
        downLocationCount: 0,
        weeklyPlays: 0,
        playlists: [],
        blocks: [],
        plays: 0,
        scheduled: 0,
    };
    uploads.set(advertiserId, [row, ...(uploads.get(advertiserId) ?? [])]);
}

/**
 * Lists the files uploaded for an advertiser this session.
 *
 * @param advertiserId - Advertiser id.
 * @returns The uploaded content rows, newest first.
 */
export function advertiserUploads(advertiserId: string): ApiAdvertiserContent[] {
    return uploads.get(advertiserId) ?? [];
}
