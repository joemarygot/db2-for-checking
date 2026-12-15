/** Path to the default channel thumbnail, served from the app's `public/` folder. */
export const DEFAULT_CHANNEL_THUMBNAIL_PATH: string = '/ntv-default-thumbnail.png';

/**
 * Resolves the URL used for channels that have no thumbnail of their own.
 *
 * @returns An absolute URL when a browser origin is available; otherwise the bare
 * public path, which is also the SSR-safe fallback.
 */
export function resolveChannelDefaultThumbnailUrl(): string {
    if (typeof globalThis === 'object' && 'location' in globalThis) {
        const loc = (globalThis as { location?: { origin?: string } }).location;
        if (loc?.origin) return new URL(DEFAULT_CHANNEL_THUMBNAIL_PATH, loc.origin).href;
    }

    return DEFAULT_CHANNEL_THUMBNAIL_PATH;
}
