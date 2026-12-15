/** Angular Imports */
import { computed, Injectable, Signal, signal } from '@angular/core';

/** Local Imports */
import {
    HISTORY_LIMIT,
    RESOLUTION_LIMITS,
    ZOOM_MAX,
    ZOOM_MIN,
    ZOOM_STEP,
} from './template-editor.constants';
import {
    EditorSnapshot,
    ScreenTemplate,
    TemplateZone,
    ZoneAlignment,
    ZoneOverlap,
} from './template-editor.interfaces';
import {
    alignZone,
    blankTemplate,
    bringToFront,
    clamp,
    clampZone,
    createBackgroundZone,
    createZone,
    duplicateZone,
    findZoneOverlaps,
    isBackgroundZone,
    moveZoneToLayer,
    nudgeZone,
    reorderZone,
    scaleZonesToScreen,
    withBackgroundFirst,
} from './template-editor.utils';

/** Signal store for one template editor: template, selection, undo/redo history and zoom. */
@Injectable()
export class TemplateEditorStateService {
    /** The template being edited. */
    private readonly _template = signal<ScreenTemplate>(blankTemplate());

    /** Selected zone id. */
    private readonly _selectedZoneId = signal<string | null>(null);

    /** Snapshots to step back to, oldest first. */
    private readonly _undoStack = signal<EditorSnapshot[]>([]);

    /** Snapshots to step forward to, latest undone last. */
    private readonly _redoStack = signal<EditorSnapshot[]>([]);

    /** Zoom factor on top of fit. */
    private readonly _zoom = signal<number>(1);

    /** Whether the grid shows and zones snap to it. */
    private readonly _showGrid = signal<boolean>(true);

    /** Whether smart snapping is on. */
    private readonly _snapEnabled = signal<boolean>(true);

    /** Whether there are unsaved changes. */
    private readonly _isDirty = signal<boolean>(false);

    /** Whether the template has never been saved. */
    private readonly _isNew = signal<boolean>(true);

    /** Zone copied with Ctrl+C, moved to each pasted copy so pastes cascade. */
    private _clipboard: TemplateZone | null = null;

    /** The template being edited. */
    public readonly template: Signal<ScreenTemplate> = this._template.asReadonly();

    /** Selected zone id. */
    public readonly selectedZoneId: Signal<string | null> = this._selectedZoneId.asReadonly();

    /** The selected zone, or null. */
    public readonly selectedZone = computed<TemplateZone | null>(
        () => this._template().zones.find((zone) => zone.id === this._selectedZoneId()) ?? null,
    );

    /** The full-screen background zone, or null when the template has none */
    public readonly backgroundZone = computed<TemplateZone | null>(
        () => this._template().zones.find((zone) => isBackgroundZone(zone)) ?? null,
    );

    /** Pairs of non-background zones that overlap */
    public readonly zoneOverlaps = computed<ZoneOverlap[]>(() =>
        findZoneOverlaps(this._template().zones),
    );

    /** Ids of every zone in an overlapping pair */
    public readonly overlappingZoneIds = computed<Set<string>>(
        () =>
            new Set(
                this.zoneOverlaps().flatMap((overlap) => [overlap.first.id, overlap.second.id]),
            ),
    );

    /** Whether there is a change to undo. */
    public readonly canUndo = computed<boolean>(() => this._undoStack().length > 0);

    /** Whether there is a change to redo. */
    public readonly canRedo = computed<boolean>(() => this._redoStack().length > 0);

    /** Zoom factor. */
    public readonly zoom: Signal<number> = this._zoom.asReadonly();

    /** Whether the grid is on. */
    public readonly showGrid: Signal<boolean> = this._showGrid.asReadonly();

    /** Whether smart snapping is on. */
    public readonly snapEnabled: Signal<boolean> = this._snapEnabled.asReadonly();

    /** Whether there are unsaved changes. */
    public readonly isDirty: Signal<boolean> = this._isDirty.asReadonly();

    /** Whether the template has never been saved. */
    public readonly isNew: Signal<boolean> = this._isNew.asReadonly();

    /**
     * Starts editing a template, clearing selection and history.
     *
     * @param template - The template.
     * @param isNew - Whether it has never been saved.
     */
    public load(template: ScreenTemplate, isNew: boolean): void {
        this._template.set(template);
        this._selectedZoneId.set(null);
        this._undoStack.set([]);
        this._redoStack.set([]);
        this._isNew.set(isNew);
        this._isDirty.set(false);
    }

    /**
     * Selects a zone, or clears the selection.
     *
     * @param id - Zone id, or null.
     */
    public select(id: string | null): void {
        this._selectedZoneId.set(id);
    }

    /** Saves the current state to the undo history; call once at the start of each gesture. */
    public beginChange(): void {
        this._undoStack.update((stack) => [...stack, this._snapshot()].slice(-HISTORY_LIMIT));
        this._redoStack.set([]);
    }

    /** Steps back one change. */
    public undo(): void {
        const stack = this._undoStack();
        if (!stack.length) return;
        this._redoStack.update((redo) => [...redo, this._snapshot()]);
        this._undoStack.set(stack.slice(0, -1));
        this._restore(stack[stack.length - 1]);
    }

    /** Re-applies the last undone change. */
    public redo(): void {
        const stack = this._redoStack();
        if (!stack.length) return;
        this._undoStack.update((undo) => [...undo, this._snapshot()]);
        this._redoStack.set(stack.slice(0, -1));
        this._restore(stack[stack.length - 1]);
    }

    /** Adds a zone and selects it. */
    public addZone(): void {
        this.beginChange();
        const zone = createZone(this._template());
        this._setZones([...this._template().zones, zone]);
        this._selectedZoneId.set(zone.id);
    }

    /**
     * Adds or removes the full-screen background zone; only one is ever kept.
     *
     * @param enabled - Whether the template should have a background zone.
     */
    public setBackgroundZone(enabled: boolean): void {
        const existing = this.backgroundZone();
        if (enabled === !!existing) return;
        this.beginChange();
        if (existing) {
            this._setZones(this._template().zones.filter((zone) => zone.id !== existing.id));
            if (this._selectedZoneId() === existing.id) this._selectedZoneId.set(null);
            return;
        }
        this._setZones([createBackgroundZone(this._template()), ...this._template().zones]);
    }

    /**
     * Changes a zone and keeps it on screen without recording history; call `beginChange` first.
     *
     * @param id - Zone id.
     * @param patch - Fields to change.
     */
    public updateZone(id: string, patch: Partial<TemplateZone>): void {
        const template = this._template();
        this._setZones(
            template.zones.map((zone) =>
                zone.id === id ? clampZone({ ...zone, ...patch }, template) : zone,
            ),
        );
    }

    /**
     * Replaces a zone as computed by a drag, without clamping or history.
     *
     * @param zone - The zone.
     */
    public setZone(zone: TemplateZone): void {
        this._setZones(this._template().zones.map((item) => (item.id === zone.id ? zone : item)));
    }

    /** Deletes the selected zone. */
    public deleteSelected(): void {
        const id = this._selectedZoneId();
        if (!id) return;
        this.deleteZone(id);
    }

    /**
     * Deletes a zone.
     *
     * @param id - Zone id.
     */
    public deleteZone(id: string): void {
        this.beginChange();
        this._setZones(this._template().zones.filter((zone) => zone.id !== id));
        if (this._selectedZoneId() === id) this._selectedZoneId.set(null);
    }

    /** Copies the selected zone to the editor clipboard. */
    public copySelected(): void {
        const selected = this._template().zones.find((zone) => zone.id === this._selectedZoneId());
        if (selected) this._clipboard = { ...selected };
    }

    /** Pastes the copied zone offset from the last paste and selects it. */
    public paste(): void {
        if (!this._clipboard) return;
        const template = this._template();
        this.beginChange();
        const copy = duplicateZone(this._clipboard, template);
        this._setZones([...template.zones, copy]);
        this._selectedZoneId.set(copy.id);
        this._clipboard = { ...copy };
    }

    /** Duplicates the selected zone. */
    public duplicateSelected(): void {
        const id = this._selectedZoneId();
        if (id) this.duplicate(id);
    }

    /**
     * Duplicates a zone on top and selects the copy.
     *
     * @param id - Zone id.
     */
    public duplicate(id: string): void {
        const template = this._template();
        const source = template.zones.find((zone) => zone.id === id);
        if (!source) return;
        this.beginChange();
        const copy = duplicateZone(source, template);
        this._setZones([...template.zones, copy]);
        this._selectedZoneId.set(copy.id);
    }

    /**
     * Locks or unlocks a zone's size and position.
     *
     * @param id - Zone id.
     */
    public toggleLock(id: string): void {
        this.beginChange();
        this._setZones(
            this._template().zones.map((zone) =>
                zone.id === id ? { ...zone, isLocked: !zone.isLocked } : zone,
            ),
        );
    }

    /**
     * Sets or clears the main zone; only one zone is main at a time.
     *
     * @param id - Zone id.
     * @param isMain - Whether it becomes the main zone.
     */
    public setMainZone(id: string, isMain: boolean): void {
        this.beginChange();
        this._setZones(
            this._template().zones.map((zone) => ({
                ...zone,
                isMainZone: isMain && zone.id === id,
            })),
        );
    }

    /**
     * Moves a zone one layer forward or backward.
     *
     * @param id - Zone id.
     * @param direction - 1 forward, -1 backward.
     */
    public reorder(id: string, direction: 1 | -1): void {
        const zones = this._template().zones;
        const next = reorderZone(zones, id, direction);
        if (next === zones) return;
        this.beginChange();
        this._setZones(next);
    }

    /**
     * Moves a zone to a layer position, e.g. after a drag in the layer list.
     *
     * @param id - Zone id.
     * @param toIndex - Target index in the back-to-front zone order.
     */
    public moveToLayer(id: string, toIndex: number): void {
        const zones = this._template().zones;
        const next = moveZoneToLayer(zones, id, toIndex);
        if (next === zones) return;
        this.beginChange();
        this._setZones(next);
    }

    /**
     * Moves a zone behind all others, but never behind the background zone.
     *
     * @param id - Zone id.
     */
    public sendToBack(id: string): void {
        const background = this.backgroundZone();
        if (background?.id === id) return;
        this.moveToLayer(id, background ? 1 : 0);
    }

    /**
     * Moves a zone in front of all others.
     *
     * @param id - Zone id.
     */
    public bringToFront(id: string): void {
        this.beginChange();
        this._setZones(bringToFront(this._template().zones, id));
    }

    /**
     * Aligns or stretches the selected zone.
     *
     * @param alignment - Where to put it.
     */
    public alignSelected(alignment: ZoneAlignment): void {
        const zone = this.selectedZone();
        if (!zone || zone.isLocked) return;
        this.beginChange();
        this.setZone(clampZone(alignZone(zone, this._template(), alignment), this._template()));
    }

    /**
     * Nudges the selected zone; records history only when asked (once per key hold).
     *
     * @param dx - Horizontal step.
     * @param dy - Vertical step.
     * @param record - Whether to record a history step.
     */
    public nudgeSelected(dx: number, dy: number, record: boolean): void {
        const zone = this.selectedZone();
        if (!zone || zone.isLocked) return;
        if (record) this.beginChange();
        this.setZone(nudgeZone(zone, dx, dy, this._template()));
    }

    /**
     * Replaces the zones with another template's, scaled to this screen, and copies its background.
     *
     * @param source - The template to copy from.
     */
    public applyLayout(source: ScreenTemplate): void {
        const template = this._template();
        this.beginChange();
        this._template.set({
            ...template,
            backgroundColor: source.backgroundColor,
            zones: scaleZonesToScreen(
                withBackgroundFirst(
                    source.zones.map((zone) => ({
                        ...zone,
                        id: crypto.randomUUID(),
                        isLocked: isBackgroundZone(zone),
                    })),
                ),
                source.width,
                source.height,
                template.width,
                template.height,
            ),
        });
        this._selectedZoneId.set(null);
        this._isDirty.set(true);
    }

    /**
     * Changes the screen resolution, scaling the zones to match.
     *
     * @param width - New width in px.
     * @param height - New height in px.
     */
    public resizeScreen(width: number, height: number): void {
        const template = this._template();
        const w = clamp(Math.round(width), RESOLUTION_LIMITS.min, RESOLUTION_LIMITS.max);
        const h = clamp(Math.round(height), RESOLUTION_LIMITS.min, RESOLUTION_LIMITS.max);
        if (w === template.width && h === template.height) return;
        this.beginChange();
        this._template.set({
            ...template,
            width: w,
            height: h,
            zones: scaleZonesToScreen(template.zones, template.width, template.height, w, h),
        });
        this._isDirty.set(true);
    }

    /**
     * Changes template-level fields without recording history; call `beginChange` first.
     *
     * @param patch - Fields to change.
     */
    public updateTemplate(
        patch: Partial<Pick<ScreenTemplate, 'name' | 'description' | 'backgroundColor'>>,
    ): void {
        this._template.update((template) => ({ ...template, ...patch }));
        this._isDirty.set(true);
    }

    /**
     * Sets the zoom, kept in range.
     *
     * @param zoom - Zoom factor.
     */
    public setZoom(zoom: number): void {
        this._zoom.set(clamp(zoom, ZOOM_MIN, ZOOM_MAX));
    }

    /** Zooms in one step. */
    public zoomIn(): void {
        this.setZoom(this._zoom() * ZOOM_STEP);
    }

    /** Zooms out one step. */
    public zoomOut(): void {
        this.setZoom(this._zoom() / ZOOM_STEP);
    }

    /** Toggles the grid. */
    public toggleGrid(): void {
        this._showGrid.update((value) => !value);
    }

    /** Toggles smart snapping. */
    public toggleSnap(): void {
        this._snapEnabled.update((value) => !value);
    }

    /** Clears the unsaved flag after a save. */
    public markSaved(): void {
        this._isDirty.set(false);
        this._isNew.set(false);
    }

    /**
     * Replaces the zones and marks the template dirty.
     *
     * @param zones - The zones.
     */
    private _setZones(zones: TemplateZone[]): void {
        this._template.update((template) => ({ ...template, zones: withBackgroundFirst(zones) }));
        this._isDirty.set(true);
    }

    /**
     * Current template and selection.
     *
     * @returns The snapshot.
     */
    private _snapshot(): EditorSnapshot {
        return { template: this._template(), selectedZoneId: this._selectedZoneId() };
    }

    /**
     * Shows a snapshot from the history.
     *
     * @param snapshot - The snapshot.
     */
    private _restore(snapshot: EditorSnapshot): void {
        this._template.set(snapshot.template);
        this._selectedZoneId.set(snapshot.selectedZoneId);
        this._isDirty.set(true);
    }
}
