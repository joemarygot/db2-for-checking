import { provideZonelessChangeDetection } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';

import { TemplateEditorStateService } from '..';
import { EditorTopBarComponent } from './editor-top-bar.component';

describe('EditorTopBarComponent', () => {
    let fixture: ComponentFixture<EditorTopBarComponent>;
    let cmp: EditorTopBarComponent;
    let state: TemplateEditorStateService;

    beforeEach(async () => {
        await TestBed.configureTestingModule({
            imports: [EditorTopBarComponent],
            providers: [provideZonelessChangeDetection(), TemplateEditorStateService],
        }).compileComponents();

        fixture = TestBed.createComponent(EditorTopBarComponent);
        cmp = fixture.componentInstance;
        state = TestBed.inject(TemplateEditorStateService);
        fixture.detectChanges();
    });

    it('[E1] zooms in, out and back to fit through the tool actions', () => {
        cmp.onTool('zoomIn');
        expect(state.zoom()).toBeGreaterThan(1);

        cmp.onTool('zoomOut');
        expect(state.zoom()).toBeCloseTo(1);

        cmp.onTool('zoomOut');
        expect(state.zoom()).toBeLessThan(1);

        cmp.onTool('fit');
        expect(state.zoom()).toBe(1);
    });

    it('[E2] toggles the grid and snapping and emits snapToggled', () => {
        const snapToggled = vi.fn();
        cmp.snapToggled.subscribe(snapToggled);
        const grid = state.showGrid();
        const snap = state.snapEnabled();

        cmp.onTool('grid');
        cmp.onTool('snap');

        expect(state.showGrid()).toBe(!grid);
        expect(state.snapEnabled()).toBe(!snap);
        expect(snapToggled).toHaveBeenCalledTimes(1);
    });

    it('[E3] undoes an added zone and redoes it', () => {
        state.addZone();
        expect(state.template().zones.length).toBe(1);

        cmp.onTool('undo');
        expect(state.template().zones.length).toBe(0);

        cmp.onTool('redo');
        expect(state.template().zones.length).toBe(1);
    });

    it('[E4] disables undo and redo with no history and enables them after changes', () => {
        expect(cmp.disabledTools()).toEqual({ undo: true, redo: true });

        state.addZone();
        expect(cmp.disabledTools()).toEqual({ undo: false, redo: true });

        state.undo();
        expect(cmp.disabledTools()).toEqual({ undo: true, redo: false });
    });

    it('[E5] marks grid and snap as pressed from the editor state', () => {
        expect(cmp.pressedTools()).toEqual({
            grid: state.showGrid(),
            snap: state.snapEnabled(),
        });

        state.toggleGrid();
        state.toggleSnap();

        expect(cmp.pressedTools()).toEqual({
            grid: state.showGrid(),
            snap: state.snapEnabled(),
        });
    });

    it('[E6] shows the zoom as a rounded percentage', () => {
        state.setZoom(1.234);

        expect(cmp.zoomPercent()).toBe(123);
    });
});
