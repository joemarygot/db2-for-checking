/**
 * Viewport coordinates the Tags overflow card is pinned to.
 *
 * @remarks The card is `position: fixed`, so it carries one vertical edge and never both:
 * `top` when it hangs below its trigger, `bottom` when there is no room there and it flips above.
 */
export interface LicenseTagsPopoverAnchor {
    left: number;
    top: number | null;
    bottom: number | null;
    placement: 'top' | 'bottom';
}
