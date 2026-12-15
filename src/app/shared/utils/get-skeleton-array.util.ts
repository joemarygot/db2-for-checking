/**
 * Builds a fixed-length array for `@for` skeleton-loop rendering.
 *
 * @param count - Number of skeleton placeholders to render.
 * @returns An array of `count` indices, e.g. `[0, 1, 2]`.
 */
export function getSkeletonArray(count: number): number[] {
    return Array.from({ length: count }, (_, index) => index);
}
