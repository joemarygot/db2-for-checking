/**
 * @description Pure utility functions for the showcase preview feature
 */

/**
 * @description Checks if a file type is a video
 * @param type - The mime type or file type string
 * @returns boolean
 */
export function isVideoType(type: string): boolean {
    return (type || '').toLowerCase().includes('video');
}
