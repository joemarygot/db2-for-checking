/** Third Party Imports */
import { exhaustMap, first, map, Observable, take, timer } from 'rxjs';

/** Shared Imports */
import {
    POSTER_POLL_INTERVAL_MS,
    POSTER_POLL_MAX_ATTEMPTS,
} from '@shared/constants/filestack.constants';

/**
 * Poster URL of a video: same S3 key with a `.jpg` extension.
 *
 * @param videoUrl - The video URL.
 * @returns The poster URL.
 */
export function deriveVideoThumbnailUrl(videoUrl: string): string {
    return videoUrl.split('?')[0].replace(/\.[^/.]+$/, '.jpg');
}

/**
 * Checks off-screen whether an image URL loads.
 *
 * @param url - The image URL.
 * @returns Emits true when it loads, false otherwise.
 */
export function checkImageLoads(url: string): Observable<boolean> {
    return new Observable<boolean>((subscriber) => {
        const image = new Image();
        const settle = (isLoaded: boolean): void => {
            subscriber.next(isLoaded);
            subscriber.complete();
        };
        image.onload = () => settle(true);
        image.onerror = () => settle(false);
        image.src = url;

        return () => {
            image.onload = null;
            image.onerror = null;
        };
    });
}

/**
 * Polls an image URL (cache-busted) until it loads or attempts run out.
 *
 * @param url - The image URL.
 * @param intervalMs - Delay between checks.
 * @param maxAttempts - Checks before giving up.
 * @returns Emits once: true when loaded, false when it never did.
 */
export function waitUntilImageExists(
    url: string,
    intervalMs: number,
    maxAttempts: number,
): Observable<boolean> {
    const separator = url.includes('?') ? '&' : '?';

    return timer(0, intervalMs).pipe(
        take(maxAttempts),
        exhaustMap(() => checkImageLoads(`${url}${separator}t=${Date.now()}`)),
        first(Boolean, false),
    );
}

/**
 * Waits until a video's poster exists, then emits a fresh URL to show. Emits anyway after the
 * last attempt, so a tile is never stuck.
 *
 * @param videoUrl - The video URL (a poster URL works too).
 * @returns Emits the cache-busted poster URL once.
 */
export function waitForVideoPosterToBeReady(videoUrl: string): Observable<string> {
    const posterUrl = deriveVideoThumbnailUrl(videoUrl);

    return waitUntilImageExists(posterUrl, POSTER_POLL_INTERVAL_MS, POSTER_POLL_MAX_ATTEMPTS).pipe(
        map(() => `${posterUrl}?t=${Date.now()}`),
    );
}
