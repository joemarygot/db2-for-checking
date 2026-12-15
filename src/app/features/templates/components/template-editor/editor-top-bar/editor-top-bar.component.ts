/** Angular Imports */
import { Component, computed, inject, output } from '@angular/core';

/** Shared Imports */
import { SVG_ICONS, SVG_SPRITE_PATH } from '@shared/constants';

/** Local Imports */
import {
    aspectLabel,
    EDITOR_LABELS,
    EDITOR_TOOL_GROUPS,
    EditorTool,
    EditorToolAction,
    TemplateEditorStateService,
} from '..';

@Component({
    selector: 'app-editor-top-bar',
    standalone: true,
    imports: [],
    templateUrl: './editor-top-bar.component.html',
    styleUrl: './editor-top-bar.component.scss',
})
export class EditorTopBarComponent {
    /** Template editor state service. */
    public templateEditorStateService = inject(TemplateEditorStateService);

    /** Emits after smart snapping is toggled. */
    public snapToggled = output<void>();

    /** Toggles smart snapping. */
    public onToggleSnap(): void {
        this.templateEditorStateService.toggleSnap();
        this.snapToggled.emit();
    }

    /** Shared SVG icon ids. */
    public icons = SVG_ICONS;

    /** Path to the shared SVG sprite. */
    public spritePath: string = SVG_SPRITE_PATH;

    /** UI copy. */
    public labels = EDITOR_LABELS;

    /** Icon buttons, in separator-divided groups. */
    public toolGroups: EditorTool[][] = EDITOR_TOOL_GROUPS;

    /** Click handler per icon button. */
    private toolActions: Record<EditorToolAction, () => void> = {
        undo: () => this.templateEditorStateService.undo(),
        redo: () => this.templateEditorStateService.redo(),
        zoomOut: () => this.templateEditorStateService.zoomOut(),
        zoomIn: () => this.templateEditorStateService.zoomIn(),
        fit: () => this.templateEditorStateService.setZoom(1),
        grid: () => this.templateEditorStateService.toggleGrid(),
        snap: () => this.onToggleSnap(),
    };

    /** Icon buttons that are disabled. */
    public disabledTools = computed<Partial<Record<EditorToolAction, boolean>>>(() => ({
        undo: !this.templateEditorStateService.canUndo(),
        redo: !this.templateEditorStateService.canRedo(),
    }));

    /** Toggle buttons and whether they are on. */
    public pressedTools = computed<Partial<Record<EditorToolAction, boolean>>>(() => ({
        grid: this.templateEditorStateService.showGrid(),
        snap: this.templateEditorStateService.snapEnabled(),
    }));

    /** Resolution and ratio chip text. */
    public dimensions = computed<string>(() => {
        const { width, height } = this.templateEditorStateService.template();
        return `${width} × ${height} · ${aspectLabel(width, height)}`;
    });

    /** Zoom as a percentage. */
    public zoomPercent = computed<number>(() =>
        Math.round(this.templateEditorStateService.zoom() * 100),
    );

    /**
     * Runs an icon button's action.
     *
     * @param action - The clicked button's action.
     */
    public onTool(action: EditorToolAction): void {
        this.toolActions[action]();
    }
}
