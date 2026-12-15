/**
 * An abstract class the defines the functionality we can perform for the territory map
 *
 * @remarks
 * Only for the territory map that uses leaflet, google maps is different one
 */
export abstract class MapControlsBase {
    onView?(): void;
    onZoomIn?(): void;
    onZoomOut?(): void;
    onDraw?(): void;
    onUndo?(): void;
    onRedo?(): void;
    onDelete?(): void;
    showInternalCustomControls?(): void;
}
