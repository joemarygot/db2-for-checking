/** Extensions each supported MIME type is allowed to carry */
export const MIME_TYPE_EXTENSIONS: Record<string, string[]> = {
    'image/png': ['png'],
    'image/jpeg': ['jpg', 'jpeg'],
    'image/jpg': ['jpg', 'jpeg'],
    'video/mp4': ['mp4'],
    'video/webm': ['webm'],
};

/**
 * Fixed output height (px) of the Filestack video transcode preset below. Exported so callers
 * can label converted video metadata with the matching resolution (`"480p"`).
 */
export const CONVERTED_VIDEO_HEIGHT = 480;
