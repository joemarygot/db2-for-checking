/** Largest edge (px) of the generated poster — keeps the data URL small enough to hold in state. */
const MAX_THUMBNAIL_EDGE = 480;

/** Give up on a video that never reaches a drawable frame. */
const THUMBNAIL_TIMEOUT_MS = 10000;

/**
 * Grabs a poster frame from a local video file as a JPEG data URL.
 *
 * @remarks
 * `ntv-thumbnail-item` only renders a still preview when `item.thumbnail` points at an
 * image — a video blob URL fed to its `<img>` fails to load and falls back to the grey
 * placeholder. Deferred (not-yet-uploaded) videos have no server-generated thumbnail yet,
 * so the frame is captured client-side off a hidden `<video>` + `<canvas>`.
 *
 * Resolves `null` rather than rejecting when the frame can't be captured (unsupported
 * codec, tainted canvas, timeout) — callers fall back to the placeholder.
 *
 * @param file - The local video file.
 * @param seekTime - Position in seconds to capture; clamped to the video's duration.
 * @returns A promise resolving to the JPEG data URL, or `null` when capture fails.
 *
 * @example
 * const poster = await getVideoThumbnail(file);
 * if (poster) upload.thumbnailUrl = poster;
 */
export async function getVideoThumbnail(file: File, seekTime = 0.5): Promise<string | null> {
    return new Promise((resolve) => {
        const objectUrl = URL.createObjectURL(file);
        const video = document.createElement('video');
        let settled = false;

        const finish = (result: string | null): void => {
            if (settled) return;
            settled = true;
            clearTimeout(timeout);
            URL.revokeObjectURL(objectUrl);
            video.removeAttribute('src');
            resolve(result);
        };

        const timeout = setTimeout(() => finish(null), THUMBNAIL_TIMEOUT_MS);

        video.preload = 'auto';
        video.muted = true;
        video.playsInline = true;

        video.onloadeddata = () => {
            const target = Math.min(seekTime, Math.max(0, (video.duration || 0) - 0.1));
            // Assigning the current time never fires `seeked`, so a clip too short to seek
            // into is captured straight from the frame `loadeddata` already decoded.
            if (Math.abs(target - video.currentTime) < 0.01) {
                finish(drawFrame(video));
                return;
            }
            video.currentTime = target;
        };

        video.onseeked = () => finish(drawFrame(video));
        video.onerror = () => finish(null);

        video.src = objectUrl;
    });
}

/**
 * Draws the video's current frame onto a canvas, scaled to fit {@link MAX_THUMBNAIL_EDGE}.
 *
 * @param video - The video element parked on the frame to capture.
 * @returns The JPEG data URL, or `null` when the frame can't be drawn.
 */
function drawFrame(video: HTMLVideoElement): string | null {
    const width = video.videoWidth;
    const height = video.videoHeight;
    if (!width || !height) return null;

    const scale = Math.min(1, MAX_THUMBNAIL_EDGE / Math.max(width, height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(width * scale);
    canvas.height = Math.round(height * scale);

    const context = canvas.getContext('2d');
    if (!context) return null;

    context.drawImage(video, 0, 0, canvas.width, canvas.height);
    return canvas.toDataURL('image/jpeg', 0.7);
}
