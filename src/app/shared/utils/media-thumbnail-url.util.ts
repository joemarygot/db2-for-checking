/** Shared Imports */
import { MEDIA_THUMBNAIL_ROUTE } from '@shared/interfaces/global.enum';

/** Width, in pixels, a grid tile requests — about twice the tile for sharp HiDPI */
const MEDIA_THUMBNAIL_WIDTH: number = 400;

/** Matches an object URL on an S3 bucket host */
const S3_OBJECT_URL_PATTERN: RegExp =
    /^https:\/\/[^/]+\.s3(?:\.[a-z0-9-]+)?\.amazonaws\.com\/[^?#]+$/i;

/** Extensions served as-is: resizing would drop animation or vector detail */
const PASSTHROUGH_EXTENSION_PATTERN: RegExp = /\.(?:gif|svg)$/i;

/**
 * Points a media bucket image at the BFF thumbnail route, so a grid tile downloads a small
 * WebP instead of the full-size original.
 *
 * @remarks
 * The route redirects to the original whenever it cannot resize, so the returned URL always
 * shows the image. URLs off the media bucket, GIFs and SVGs are returned unchanged.
 *
 * @param url - The image URL a tile would otherwise load.
 * @param width - Width to resize to, in pixels: 200, 400 or 800.
 * @returns The thumbnail route URL, or the input unchanged.
 */
export function toMediaThumbnailUrl(url: string, width: number = MEDIA_THUMBNAIL_WIDTH): string {
    if (!url || !S3_OBJECT_URL_PATTERN.test(url) || PASSTHROUGH_EXTENSION_PATTERN.test(url)) {
        return url;
    }

    return `${MEDIA_THUMBNAIL_ROUTE}?src=${encodeURIComponent(url)}&w=${width}`;
}
