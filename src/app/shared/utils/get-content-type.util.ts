/** Common video file extensions used to classify content when the file type
 * carries an extension (e.g. "mp4") rather than a mime type (e.g. "video/mp4"). */
const VIDEO_EXTENSIONS = [
    'mp4',
    'webm',
    'mov',
    'mkv',
    'avi',
    'wmv',
    'flv',
    'm4v',
    'mpeg',
    'mpg',
    '3gp',
    'ogv',
];

/** Get content type based on file type
 * @param content The content item
 * @returns {string} The content type
 */
export function getContentType(fileType: string): string {
    if (!fileType) {
        return 'image';
    }
    const type = fileType.toLowerCase();
    if (type.includes('video') || VIDEO_EXTENSIONS.some((ext) => type.includes(ext))) {
        return 'video';
    } else {
        return 'image';
    }
}
