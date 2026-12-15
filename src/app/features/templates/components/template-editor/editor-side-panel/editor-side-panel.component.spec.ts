import { provideZonelessChangeDetection } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';

import { CdkDragDrop } from '@angular/cdk/drag-drop';

import { TemplateEditorStateService, TemplateZone } from '..';
import { EditorSidePanelComponent } from './editor-side-panel.component';

describe('EditorSidePanelComponent', () => {
    let fixture: ComponentFixture<EditorSidePanelComponent>;
    let cmp: EditorSidePanelComponent;
    let state: TemplateEditorStateService;

    /** Ids of the template's zones, back to front. */
    const zoneIds = (): string[] => state.template().zones.map((zone) => zone.id);

    beforeEach(async () => {
        await TestBed.configureTestingModule({
            imports: [EditorSidePanelComponent],
            providers: [provideZonelessChangeDetection(), TemplateEditorStateService],
        }).compileComponents();

        fixture = TestBed.createComponent(EditorSidePanelComponent);
        cmp = fixture.componentInstance;
        state = TestBed.inject(TemplateEditorStateService);
        state.addZone();
        state.addZone();
        fixture.detectChanges();
    });

    it('[E7] lists the topmost zone first', () => {
        const [back, front] = zoneIds();

        expect(cmp.layers().map((zone) => zone.id)).toEqual([front, back]);
    });

    it('[E8] moves a layer up and down and stops the click from bubbling', () => {
        const [back, front] = state.template().zones;
        const event = new MouseEvent('click');
        const stop = vi.spyOn(event, 'stopPropagation');

        cmp.onLayerAction(event, back, 'up');
        expect(zoneIds()).toEqual([front.id, back.id]);
        expect(stop).toHaveBeenCalled();

        cmp.onLayerAction(new MouseEvent('click'), back, 'down');
        expect(zoneIds()).toEqual([back.id, front.id]);
    });

    it('[E9] locks, duplicates and deletes a layer', () => {
        const [zone] = state.template().zones;

        cmp.onLayerAction(new MouseEvent('click'), zone, 'lock');
        expect(state.template().zones.find((item) => item.id === zone.id)?.isLocked).toBe(true);

        cmp.onLayerAction(new MouseEvent('click'), zone, 'duplicate');
        expect(state.template().zones.length).toBe(3);

        cmp.onLayerAction(new MouseEvent('click'), zone, 'delete');
        expect(zoneIds()).not.toContain(zone.id);
        expect(state.template().zones.length).toBe(2);
    });

    it('[E10] shows zones, layers and layouts on one panel with no tab rail', () => {
        const el: HTMLElement = fixture.nativeElement;

        expect(el.querySelector('[data-testid="editor-rail"]')).toBeNull();
        expect(el.querySelector('[data-testid="editor-add-zone"]')).not.toBeNull();
        expect(el.querySelector('[data-testid="editor-layers"]')).not.toBeNull();
        expect(el.querySelector('[data-testid="editor-layouts"]')).not.toBeNull();
    });

    it('[E11] renders each layer name apart from its action buttons', () => {
        const rows = fixture.nativeElement.querySelectorAll('[data-testid="editor-layer"]');
        const [front] = cmp.layers();

        expect(rows.length).toBe(2);
        expect(
            rows[0].querySelector('[data-testid="editor-layer-name"]').textContent.trim(),
        ).toContain(front.name);
        expect(rows[0].querySelectorAll('[data-testid="editor-layer-actions"] button').length).toBe(
            cmp.layerActions.length,
        );
    });

    it('[E14] keeps the Layers accordion closed by default and toggles it', () => {
        const el: HTMLElement = fixture.nativeElement;
        const collapse = (): Element | null =>
            el.querySelector('[data-testid="editor-layers-collapse"]');

        expect(cmp.isLayersOpen()).toBe(false);
        expect(collapse()?.classList).not.toContain('side-panel__collapse--open');

        (el.querySelector('[data-testid="editor-layers-toggle"]') as HTMLButtonElement).click();
        fixture.detectChanges();

        expect(cmp.isLayersOpen()).toBe(true);
        expect(collapse()?.classList).toContain('side-panel__collapse--open');
    });

    it('[E15] moves a dragged layer to its drop position', () => {
        state.addZone();
        const [front, middle, back] = cmp.layers().map((zone) => zone.id);

        cmp.onLayerDrop({ previousIndex: 0, currentIndex: 2 } as CdkDragDrop<TemplateZone[]>);
        expect(cmp.layers().map((zone) => zone.id)).toEqual([middle, back, front]);

        cmp.onLayerDrop({ previousIndex: 1, currentIndex: 0 } as CdkDragDrop<TemplateZone[]>);
        expect(cmp.layers().map((zone) => zone.id)).toEqual([back, middle, front]);

        state.undo();
        expect(cmp.layers().map((zone) => zone.id)).toEqual([middle, back, front]);
    });

    it('[E16] ignores a drop at the same position', () => {
        const before = state.template();

        cmp.onLayerDrop({ previousIndex: 1, currentIndex: 1 } as CdkDragDrop<TemplateZone[]>);

        expect(state.template()).toBe(before);
    });

    it('[E17] shows the closed padlock on a locked layer', () => {
        const [front] = cmp.layers();
        state.toggleLock(front.id);
        fixture.detectChanges();
        const href = (row: number): string | null =>
            fixture.nativeElement
                .querySelectorAll('[data-testid="editor-layer"]')
                [row].querySelector('[data-testid="editor-layer-lock"] use')
                .getAttribute('href');

        expect(href(0)).toContain('#lock-closed');
        expect(href(1)).toContain('#lock-open');
    });

    it('[E18] emits a picked layout without applying it', () => {
        const before = state.template();
        const emitted: unknown[] = [];
        cmp.layoutSelected.subscribe((layout) => emitted.push(layout));
        const layout = { ...before, id: 'layout-1', zones: [] };

        cmp.onSelectLayout(layout);

        expect(emitted).toEqual([layout]);
        expect(state.template()).toBe(before);
    });

    it('[E19] keeps the background layer at the bottom: no moving it or anything below it', () => {
        state.setBackgroundZone(true);
        fixture.detectChanges();
        const [up, down] = cmp.layerActions;
        const last = cmp.layers().length - 1;

        expect(cmp.layers()[last].isBackground).toBe(true);
        expect(cmp.isLayerActionDisabled(up, last)).toBe(true);
        expect(cmp.isLayerActionDisabled(down, last)).toBe(true);
        expect(cmp.isLayerActionDisabled(down, last - 1)).toBe(true);
        expect(cmp.isLayerActionDisabled(up, last - 1)).toBe(false);
        expect(
            fixture.nativeElement.querySelector('[data-testid="editor-layer-background-badge"]'),
        ).not.toBeNull();
    });

    it('[E20] renames the template', () => {
        cmp.onName('New name');

        expect(state.template().name).toBe('New name');
    });

    it('[E12] selects a zone when its layer row is clicked', () => {
        const [, back] = cmp.layers();
        const rows = fixture.nativeElement.querySelectorAll('[data-testid="editor-layer"]');

        rows[1].click();

        expect(state.selectedZoneId()).toBe(back.id);
    });

    it('[E13] runs a layer action without changing the selection', () => {
        const [front, back] = cmp.layers();
        state.select(front.id);
        fixture.detectChanges();
        const rows = fixture.nativeElement.querySelectorAll('[data-testid="editor-layer"]');

        rows[1].querySelector('[data-testid="editor-layer-lock"]').click();

        expect(state.selectedZoneId()).toBe(front.id);
        expect(state.template().zones.find((zone) => zone.id === back.id)?.isLocked).toBe(true);
    });
});
