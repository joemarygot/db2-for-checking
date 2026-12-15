/** Angular Imports */
import { CdkDrag, CdkDragDrop, CdkDropList } from '@angular/cdk/drag-drop';
import { Component, computed, inject, input, output, signal } from '@angular/core';

/** Shared Imports */
import { SVG_ICONS, SVG_SPRITE_PATH } from '@shared/constants';

/** Local Imports */
import {
    EDITOR_LABELS,
    LAYER_ACTIONS,
    ScreenTemplate,
    TemplateEditorStateService,
    TemplateZone,
    ZoneAction,
    ZoneActionOption,
} from '..';
import { TemplateScreenComponent } from '../template-screen/template-screen.component';

@Component({
    selector: 'app-editor-side-panel',
    standalone: true,
    imports: [CdkDrag, CdkDropList, TemplateScreenComponent],
    templateUrl: './editor-side-panel.component.html',
    styleUrl: './editor-side-panel.component.scss',
})
export class EditorSidePanelComponent {
    /** Template editor state service. */
    public templateEditorStateService = inject(TemplateEditorStateService);

    /** Existing templates offered as layouts. */
    public layouts = input<ScreenTemplate[]>([]);

    /** Emits the layout the user picked; the editor confirms and applies it */
    public layoutSelected = output<ScreenTemplate>();

    /** Shared SVG icon ids. */
    public icons = SVG_ICONS;

    /** Path to the shared SVG sprite. */
    public spritePath: string = SVG_SPRITE_PATH;

    /** UI copy. */
    public labels = EDITOR_LABELS;

    /** Layer row buttons. */
    public layerActions: ZoneActionOption[] = LAYER_ACTIONS;

    /** Whether the Layers accordion is expanded */
    public isLayersOpen = signal<boolean>(false);

    /** Zones front-most first. */
    public layers = computed<TemplateZone[]>(() =>
        [...this.templateEditorStateService.template().zones].reverse(),
    );

    /** Expands or collapses the Layers accordion */
    public toggleLayers(): void {
        this.isLayersOpen.update((isOpen) => !isOpen);
    }

    /**
     * Renames the template.
     *
     * @param value - The new name.
     */
    public onName(value: string): void {
        this.templateEditorStateService.updateTemplate({ name: value });
    }

    /**
     * Passes the picked layout up so the editor can confirm before replacing the zones.
     *
     * @param layout - The template to copy from.
     */
    public onSelectLayout(layout: ScreenTemplate): void {
        this.layoutSelected.emit(layout);
    }

    /**
     * Moves the dropped layer to its new position; the list is front-most first, zones back to front.
     *
     * @param event - The CDK drop event.
     */
    public onLayerDrop(event: CdkDragDrop<TemplateZone[]>): void {
        if (event.previousIndex === event.currentIndex) return;
        const layers = this.layers();
        const zone = layers[event.previousIndex];
        if (!zone) return;
        this.templateEditorStateService.moveToLayer(
            zone.id,
            layers.length - 1 - event.currentIndex,
        );
    }

    /**
     * Whether a layer row button can't be used: up at the top, down at the bottom, and no
     * reordering past the background zone, which always stays at the back.
     *
     * @param option - The row button.
     * @param index - The row's position, front-most first.
     * @returns True when the button is disabled.
     */
    public isLayerActionDisabled(option: ZoneActionOption, index: number): boolean {
        const layers = this.layers();
        const zone = layers[index];
        const backgroundId = this.templateEditorStateService.backgroundZone()?.id;
        const lastMovable = backgroundId ? layers.length - 2 : layers.length - 1;
        if (option.disableAt === 'first') return index === 0 || zone?.id === backgroundId;
        if (option.disableAt === 'last') return index >= lastMovable;
        return false;
    }

    /**
     * Runs a layer row action without selecting the row.
     *
     * @param event - The click.
     * @param zone - The row's zone.
     * @param action - The action.
     */
    public onLayerAction(event: Event, zone: TemplateZone, action: ZoneAction): void {
        event.stopPropagation();
        if (action === 'up') this.templateEditorStateService.reorder(zone.id, 1);
        else if (action === 'down') this.templateEditorStateService.reorder(zone.id, -1);
        else if (action === 'lock') this.templateEditorStateService.toggleLock(zone.id);
        else if (action === 'duplicate') this.templateEditorStateService.duplicate(zone.id);
        else this.templateEditorStateService.deleteZone(zone.id);
    }
}
