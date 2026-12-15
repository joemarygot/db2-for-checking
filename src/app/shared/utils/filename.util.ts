/** Regular expression to validate filenames (allowing letters, numbers, dots, dashes, and underscores) */
const FILENAME_REGEXP = /[^a-zA-Z0-9._-]/;

/** Error message for invalid filenames */
const INVALID_FILENAME_ERROR =
    'File names cannot contain special characters including spaces and parenthesis';

/** Longest filename stem accepted before an upload is rejected. */
const MAX_FILENAME_LENGTH = 240;

/**
 * Splits the stem off a filename.
 *
 * @param filename - Full filename, with or without an extension.
 */
export function getBaseFilename(filename: string): string {
    const lastDotIndex = filename.lastIndexOf('.');
    return lastDotIndex === -1 ? filename.trim() : filename.substring(0, lastDotIndex).trim();
}

/**
 * Splits the extension off a filename, without its leading dot.
 *
 * @param filename - Full filename, with or without an extension.
 */
export function getFileExtension(filename: string): string {
    const lastDotIndex = filename.lastIndexOf('.');
    return lastDotIndex === -1 ? '' : filename.substring(lastDotIndex + 1);
}

/**
 * Rejects filename stems that are empty, over-long, or carry characters the upload
 * pipeline cannot round-trip through an S3 key.
 *
 * @param filename - Filename to validate, without its extension.
 */
export function validateFilename(filename: string): { valid: boolean; error?: string } {
    if (!filename || filename.trim().length === 0) {
        return { valid: false, error: 'Filename cannot be empty.' };
    }

    if (filename.length > MAX_FILENAME_LENGTH) {
        return { valid: false, error: 'Filename exceeds the maximum length.' };
    }

    if (FILENAME_REGEXP.test(filename)) {
        return { valid: false, error: INVALID_FILENAME_ERROR };
    }

    return { valid: true };
}
