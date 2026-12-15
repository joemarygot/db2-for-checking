import { FileTypes } from '@shared/interfaces';

/**
 * File type map used to map file types to their respective categories
 *
 * @remarks
 * Currents supported types images | videos
 *
 * Add your file types here
 */
export const FILETYPE_MAP: Record<FileTypes, string[]> = {
    images: ['image/png', 'image/jpg', 'image/jpeg'],
    videos: ['video/mp4', 'video/webm'],
    feeds: ['feeds'],
};
