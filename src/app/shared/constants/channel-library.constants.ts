/**
 * Channel Library Constants
 * Centralized constants for the channel library feature
 */

/**
 * Supported image file types
 * Used for filtering and categorizing image content
 */
export const IMAGE_FILE_TYPES = ['image/png', 'image/jpeg', 'image/jpg'] as const;

/**
 * Supported video file types
 * Used for filtering and categorizing video content
 */
export const VIDEO_FILE_TYPES = ['video/mp4', 'video/webm'] as const;

/**
 * Type definitions for file types
 */
export type ImageFileType = (typeof IMAGE_FILE_TYPES)[number];
export type VideoFileType = (typeof VIDEO_FILE_TYPES)[number];

/**
 * Number of items to fetch per API call (pagination)
 */
export const ITEMS_PER_PAGE = 63;

/**
 * Default thumbnail gallery configuration values
 */
export const DEFAULT_THUMBNAIL_CONFIG = {
    size: 'sm' as const,
    clickable: true,
    showLabels: true,
    showMetadata: true,
    showFileSize: false,
    showModified: false,
    disableRightClick: true,
    layout: 'grid' as const,
    columns: 9,
    variant: 'default' as const,
    hoverEffects: true,
    videoPreload: 'metadata' as const, // Changed from 'auto' to 'metadata' for better performance
    videoPreloadAmount: 3, // Reduced from 7 to 3 seconds for faster initial load
    videoAutoplayOnHover: true, // Enable video autoplay on hover
    videoMuted: true, // Mute videos by default
    videoLoop: true, // Loop videos
};

/**
 * Default gallery columns count
 */
export const DEFAULT_GALLERY_COLUMNS = 9;

/**
 * Maximum limit for checking existing titles in upload modal
 */
export const MAX_TITLES_CHECK_LIMIT = 999;
