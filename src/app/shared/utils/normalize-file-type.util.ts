/**
 * Normalizes a browser MIME type to what the content API accepts.
 *
 * @remarks
 * Browsers report `.jpg` files as the standard `image/jpeg`, but backend validation
 * expects the MIME type to track the extension — `image/jpg` for `.jpg`. Every path that
 * registers a content row (media-library upload, deferred create-host upload) must send
 * the normalized value or the request is rejected.
 *
 * @param mimeType - The browser-reported MIME type.
 * @param extension - The file's extension, without the leading dot.
 * @returns The MIME type to send to the API.
 *
 * @example
 * normalizeFileType('image/jpeg', 'jpg'); // 'image/jpg'
 * normalizeFileType('image/jpeg', 'jpeg'); // 'image/jpeg'
 */
export function normalizeFileType(mimeType: string, extension?: string): string {
    return mimeType === 'image/jpeg' && extension?.toLowerCase() === 'jpg' ? 'image/jpg' : mimeType;
}
