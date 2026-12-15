/**
 * @description True when create-channel steps should use stacked (portrait / vertical) layout.
 * @returns Whether the viewport matches the stacked breakpoint
 */
export function isCreateChannelStepStacked(): boolean {
    if (typeof window === 'undefined') return true;
    return window.matchMedia(
        '(orientation: portrait), (max-aspect-ratio: 1/1), (max-width: 1023px)',
    ).matches;
}

/**
 * @description Carousel thumbnail column count for channel preview.
 * @param width - Viewport width in pixels
 * @param stacked - Whether stacked layout is active
 * @returns Number of thumbnail columns
 */
export function computePreviewThumbnailColumns(width: number, stacked: boolean): number {
    if (stacked) {
        if (width < 480) return 2;
        if (width < 640) return 3;
        if (width < 1024) return 4;
        return 5;
    }
    // The page is capped at 1280px, so the library card stops growing there and, sharing the
    // row with the overview panel, fits one column fewer than the full width would suggest.
    if (width < 1280) return 4;
    return 5;
}

/**
 * @description Height of the carousel thumbnail strip for channel preview.
 * @param width - Viewport width in pixels
 * @param stacked - Whether stacked layout is active
 * @returns CSS length for thumbnail surface height
 */
export function computePreviewThumbnailSurfaceHeight(width: number, stacked: boolean): string {
    if (!stacked) return '37rem';
    if (width < 640) return 'min(36dvh, 16rem)';
    return 'min(42dvh, 22rem)';
}
