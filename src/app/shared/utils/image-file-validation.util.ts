/** Image formats accepted wherever a still thumbnail is uploaded */
export type SniffedImageFormat = 'png' | 'jpeg' | 'webp' | 'gif' | 'unknown';

/** Why a picked file was rejected, or `null` when it passed */
export type ImageFileRejection = 'too-large' | 'animated' | 'not-an-image' | 'invalid-filename';

/** Outcome of {@link validateStillImageFile} */
export interface StillImageValidation {
    /** Whether the file may be uploaded */
    isValid: boolean;
    /** The format read from the file's own bytes, not its name or reported MIME type */
    format: SniffedImageFormat;
    /** Why the file was rejected, or `null` when it passed */
    rejection: ImageFileRejection | null;
}

/** Largest thumbnail accepted, in bytes */
export const MAX_THUMBNAIL_SIZE_BYTES: number = 10 * 1024 * 1024; // 10 MB

/** Human-readable form of {@link MAX_THUMBNAIL_SIZE_BYTES}, for message copy */
export const MAX_THUMBNAIL_SIZE_LABEL: string = '10MB';

/** Bytes read off the head of a file — enough to cover the longest signature checked below */
const SIGNATURE_BYTES: number = 16;

/**
 * @description Reads a file's leading bytes to identify its real image format.
 *
 * @remarks
 * File names and the browser-reported `type` both come from the client and are trivially wrong —
 * a GIF renamed to `.png` reports `image/png`. Only the magic numbers in the file's own header
 * settle what it actually is.
 *
 * @param file - The picked file.
 * @returns The detected format, or `'unknown'` for anything that isn't a still image this app takes.
 */
export async function sniffImageFormat(file: File): Promise<SniffedImageFormat> {
    const bytes = new Uint8Array(await file.slice(0, SIGNATURE_BYTES).arrayBuffer());
    if (bytes.length < 12) return 'unknown';

    const startsWith = (signature: number[], offset = 0): boolean =>
        signature.every((byte, index) => bytes[offset + index] === byte);

    // GIF87a / GIF89a
    if (startsWith([0x47, 0x49, 0x46, 0x38])) return 'gif';

    // \x89PNG\r\n\x1a\n
    if (startsWith([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a])) return 'png';

    // SOI + APPn marker
    if (startsWith([0xff, 0xd8, 0xff])) return 'jpeg';

    // "RIFF" .... "WEBP"
    if (startsWith([0x52, 0x49, 0x46, 0x46]) && startsWith([0x57, 0x45, 0x42, 0x50], 8)) {
        return 'webp';
    }

    return 'unknown';
}

/** Formats accepted as a thumbnail: PNG and JPG/JPEG only */
const ACCEPTED_THUMBNAIL_FORMATS: ReadonlySet<SniffedImageFormat> = new Set<SniffedImageFormat>([
    'png',
    'jpeg',
]);

/**
 * @description Validates a picked file as a still image small enough to upload as a thumbnail.
 *
 * @remarks
 * Rejects videos, WEBPs, oversized files and GIFs — the format read from the file's bytes rather
 * than its extension or reported MIME type, so a renamed GIF is caught.
 *
 * @param file - The picked file.
 * @param maxBytes - Size ceiling; defaults to {@link MAX_THUMBNAIL_SIZE_BYTES}.
 * @returns The validation result, carrying the detected format and rejection reason.
 */
export async function validateStillImageFile(
    file: File,
    maxBytes: number = MAX_THUMBNAIL_SIZE_BYTES,
): Promise<StillImageValidation> {
    // Checked before reading the file's bytes: a space in the filename trips a bug in the
    // upload API downstream, so this is rejected client-side rather than sent and failing there.
    if (/\s/.test(file.name)) {
        return { isValid: false, format: 'unknown', rejection: 'invalid-filename' };
    }

    const format = await sniffImageFormat(file);

    if (format === 'gif') {
        return { isValid: false, format, rejection: 'animated' };
    }

    if (!ACCEPTED_THUMBNAIL_FORMATS.has(format)) {
        return { isValid: false, format, rejection: 'not-an-image' };
    }

    if (file.size > maxBytes) {
        return { isValid: false, format, rejection: 'too-large' };
    }

    return { isValid: true, format, rejection: null };
}
