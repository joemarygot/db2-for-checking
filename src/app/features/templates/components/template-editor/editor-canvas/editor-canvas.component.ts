/** Angular Imports */
import {
    afterNextRender,
    Component,
    computed,
    DestroyRef,
    ElementRef,
    inject,
    signal,
    viewChild,
} from '@angular/core';

/** Shared Imports */
import { SVG_ICONS, SVG_SPRITE_PATH } from '@shared/constants';

/** Local Imports */
import {
    ActiveDrag,
    CANVAS_FIT_PADDING,
    CanvasPoint,
    DRAG_THRESHOLD_PX,
    EDITOR_LABELS,
    fitScale,
    FLOATBAR_ACTIONS,
    FLOATBAR_SPACE,
    FloatbarPosition,
    gridSize,
    HANDLE_POSITIONS,
    LabelTone,
    moveZone,
    readableTextColor,
    RESIZE_HANDLES,
    ResizeHandle,
    resizeZone,
    ScreenSize,
    SNAP_THRESHOLD_PX,
    SnapGuide,
    TemplateEditorStateService,
    TemplateZone,
    ZoneAction,
    ZoneActionOption,
} from '..';

@Component({
    selector: 'app-editor-canvas',
    standalone: true,
    imports: [],
    templateUrl: './editor-canvas.component.html',
    styleUrl: './editor-canvas.component.scss',
    host: { '[style.--canvas-ratio]': 'aspectRatio()' },
})
export class EditorCanvasComponent {
    /** Template editor state service. */
    public templateEditorStateService = inject(TemplateEditorStateService);

    /** Tears down the resize observer. */
    private destroyRef = inject(DestroyRef);

    /** Workspace element, measured to fit the canvas. */
    private workspace = viewChild.required<ElementRef<HTMLElement>>('workspace');

    /** Shared SVG icon ids. */
    public icons = SVG_ICONS;

    /** Path to the shared SVG sprite. */
    public spritePath: string = SVG_SPRITE_PATH;

    /** UI copy. */
    public labels = EDITOR_LABELS;

    /** Floating toolbar buttons. */
    public quickActions: ZoneActionOption[] = FLOATBAR_ACTIONS;

    /** Resize handles. */
    public handles: ResizeHandle[] = RESIZE_HANDLES;

    /** Workspace size in px. */
    private workspaceSize = signal<ScreenSize>({ width: 0, height: 0 });

    /** Snap guides while dragging. */
    public guides = signal<SnapGuide[]>([]);

    /** The drag in progress, or null. */
    private drag: ActiveDrag | null = null;

    /** Whether a drag is moving the zone, for the size tip. */
    public dragMode = signal<'move' | 'resize' | null>(null);

    /** Template aspect ratio, sizing the workspace on stacked layouts */
    public aspectRatio = computed<string>(() => {
        const template = this.templateEditorStateService.template();
        return `${template.width} / ${template.height}`;
    });

    /** On-screen px per screen px. */
    public scale = computed<number>(() => {
        const size = this.workspaceSize();
        const template = this.templateEditorStateService.template();
        if (!size.width || !size.height) return 0;
        return fitScale(
            template.width,
            template.height,
            size.width - CANVAS_FIT_PADDING * 2,
            size.height - CANVAS_FIT_PADDING * 2,
            this.templateEditorStateService.zoom(),
        );
    });

    /** Grid step on screen, in px. */
    public gridStep = computed<number>(() => {
        const template = this.templateEditorStateService.template();
        return gridSize(template.width, template.height) * this.scale();
    });

    /** Overlapping pairs as `A & B, C & D` for the warning banner */
    public overlapSummary = computed<string>(() =>
        this.templateEditorStateService
            .zoneOverlaps()
            .map((overlap) => `${overlap.first.name} & ${overlap.second.name}`)
            .join(', '),
    );

    /** Identifies the current set of overlapping pairs, so a dismissal lasts until it changes */
    private overlapKey = computed<string>(() =>
        this.templateEditorStateService
            .zoneOverlaps()
            .map((overlap) => `${overlap.first.id}:${overlap.second.id}`)
            .sort()
            .join('|'),
    );

    /** Overlap set the user dismissed the warning for, or null */
    private dismissedOverlapKey = signal<string | null>(null);

    /** Whether the overlap warning banner shows */
    public showOverlapWarning = computed<boolean>(
        () => !!this.overlapKey() && this.overlapKey() !== this.dismissedOverlapKey(),
    );

    /** Floating toolbar position over the selected zone, or null. */
    public floatbar = computed<FloatbarPosition | null>(() => {
        const zone = this.templateEditorStateService.selectedZone();
        if (!zone || this.dragMode()) return null;
        const scale = this.scale();
        const top = zone.y * scale;
        return { left: (zone.x + zone.width / 2) * scale, top, below: top < FLOATBAR_SPACE };
    });

    constructor() {
        afterNextRender(() => {
            const element = this.workspace().nativeElement;
            const observer = new ResizeObserver(([entry]) =>
                this.workspaceSize.set({
                    width: entry.contentRect.width,
                    height: entry.contentRect.height,
                }),
            );
            observer.observe(element);
            this.destroyRef.onDestroy(() => observer.disconnect());
        });
    }

    /**
     * Label tone for a zone colour.
     *
     * @param zone - The zone.
     * @returns The tone.
     */
    public tone(zone: TemplateZone): LabelTone {
        return readableTextColor(zone.color);
    }

    /**
     * A handle's position on the canvas.
     *
     * @param zone - The selected zone.
     * @param handle - The handle.
     * @returns Left and top in px.
     */
    public handlePosition(zone: TemplateZone, handle: ResizeHandle): CanvasPoint {
        const [fx, fy] = HANDLE_POSITIONS[handle];
        const scale = this.scale();
        return {
            left: (zone.x + zone.width * fx) * scale,
            top: (zone.y + zone.height * fy) * scale,
        };
    }

    /** Hides the overlap warning until the set of overlapping zones changes */
    public dismissOverlapWarning(): void {
        this.dismissedOverlapKey.set(this.overlapKey());
    }

    /**
     * Deselects when empty workspace or canvas is pressed.
     *
     * @param event - The pointer press.
     */
    public onBackgroundPointerDown(event: PointerEvent): void {
        if (event.target === event.currentTarget) this.templateEditorStateService.select(null);
    }

    /**
     * Selects a zone and starts moving it, or resizing it from a handle.
     *
     * @param event - The pointer press.
     * @param zone - The pressed zone.
     * @param handle - The pressed handle, or null for the body.
     */
    public onZonePointerDown(
        event: PointerEvent,
        zone: TemplateZone,
        handle: ResizeHandle | null = null,
    ): void {
        if (event.button !== 0) return;
        event.stopPropagation();
        this.templateEditorStateService.select(zone.id);
        if (zone.isLocked) return;
        event.preventDefault();
        (event.currentTarget as HTMLElement).setPointerCapture(event.pointerId);
        this.drag = {
            mode: handle ?? 'move',
            start: zone,
            pointerX: event.clientX,
            pointerY: event.clientY,
            hasMoved: false,
        };
    }

    /**
     * Moves or resizes the dragged zone with snapping and guides.
     *
     * @param event - The pointer move.
     */
    public onPointerMove(event: PointerEvent): void {
        const drag = this.drag;
        const scale = this.scale();
        if (!drag || !scale) return;
        const screenDx = event.clientX - drag.pointerX;
        const screenDy = event.clientY - drag.pointerY;
        if (!drag.hasMoved) {
            if (Math.abs(screenDx) + Math.abs(screenDy) < DRAG_THRESHOLD_PX) return;
            drag.hasMoved = true;
            this.templateEditorStateService.beginChange();
            this.dragMode.set(drag.mode === 'move' ? 'move' : 'resize');
        }

        const ctx = {
            template: this.templateEditorStateService.template(),
            threshold: SNAP_THRESHOLD_PX / scale,
            snap: this.templateEditorStateService.snapEnabled(),
            grid: this.templateEditorStateService.showGrid(),
        };
        const dx = screenDx / scale;
        const dy = screenDy / scale;
        const result =
            drag.mode === 'move'
                ? moveZone(drag.start, dx, dy, ctx)
                : resizeZone(drag.start, drag.mode, dx, dy, event.shiftKey, ctx);
        this.templateEditorStateService.setZone(result.zone);
        this.guides.set(result.guides);
    }

    /** Ends the drag. */
    public onPointerUp(): void {
        this.drag = null;
        this.dragMode.set(null);
        this.guides.set([]);
    }

    /**
     * Runs a floating toolbar action without starting a drag.
     *
     * @param event - The click.
     * @param action - The action.
     */
    public onQuickAction(event: Event, action: ZoneAction): void {
        event.stopPropagation();
        const id = this.templateEditorStateService.selectedZoneId();
        if (!id) return;
        if (action === 'duplicate') this.templateEditorStateService.duplicate(id);
        else if (action === 'front') this.templateEditorStateService.bringToFront(id);
        else if (action === 'back') this.templateEditorStateService.sendToBack(id);
        else if (action === 'lock') this.templateEditorStateService.toggleLock(id);
        else if (action === 'delete') this.templateEditorStateService.deleteZone(id);
    }
}
