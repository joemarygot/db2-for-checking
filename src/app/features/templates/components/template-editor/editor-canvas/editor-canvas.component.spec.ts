import { provideZonelessChangeDetection } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';

import { TemplateEditorStateService } from '..';
import { EditorCanvasComponent } from './editor-canvas.component';

describe('EditorCanvasComponent', () => {
    let fixture: ComponentFixture<EditorCanvasComponent>;
    let cmp: EditorCanvasComponent;
    let state: TemplateEditorStateService;

    /** Ids of the template's zones, back to front. */
    const zoneIds = (): string[] => state.template().zones.map((zone) => zone.id);

    beforeEach(async () => {
        await TestBed.configureTestingModule({
            imports: [EditorCanvasComponent],
            providers: [provideZonelessChangeDetection(), TemplateEditorStateService],
        }).compileComponents();

        fixture = TestBed.createComponent(EditorCanvasComponent);
        cmp = fixture.componentInstance;
        state = TestBed.inject(TemplateEditorStateService);
        state.addZone();
        state.addZone();
        state.select(null);
        fixture.detectChanges();
        await fixture.whenStable();
    });

    it('[E10] does nothing on a quick action when no zone is selected', () => {
        const before = state.template();
        const event = new MouseEvent('click');
        const stop = vi.spyOn(event, 'stopPropagation');

        cmp.onQuickAction(event, 'delete');

        expect(stop).toHaveBeenCalled();
        expect(state.template()).toBe(before);
        expect(state.canUndo()).toBe(true);
        expect(state.template().zones.length).toBe(2);
    });

    it('[E11] applies duplicate, front, lock and delete to the selected zone', () => {
        const [back, front] = zoneIds();
        state.select(back);

        cmp.onQuickAction(new MouseEvent('click'), 'front');
        expect(zoneIds()).toEqual([front, back]);

        cmp.onQuickAction(new MouseEvent('click'), 'lock');
        expect(state.template().zones.find((zone) => zone.id === back)?.isLocked).toBe(true);

        state.select(front);
        cmp.onQuickAction(new MouseEvent('click'), 'duplicate');
        expect(state.template().zones.length).toBe(3);

        const copy = state.selectedZoneId();
        cmp.onQuickAction(new MouseEvent('click'), 'delete');
        expect(zoneIds()).not.toContain(copy);
        expect(state.template().zones.length).toBe(2);
    });

    it('[E13] keeps a selected back zone behind the zones in front of it', async () => {
        const [back] = zoneIds();
        const el: HTMLElement = fixture.nativeElement;
        el.style.display = 'block';
        el.style.width = '960px';
        el.style.height = '540px';
        await new Promise((resolve) => setTimeout(resolve, 50));
        state.select(back);
        fixture.detectChanges();
        await fixture.whenStable();
        const zones = el.querySelectorAll<HTMLElement>('[data-testid="editor-canvas-zone"]');

        expect(zones.length).toBe(2);
        expect(getComputedStyle(zones[0]).zIndex).toBe('auto');
        expect(el.querySelector('[data-testid="editor-canvas-frame"]')).not.toBeNull();
    });

    it('[E17] sends the selected zone to the back, but never behind the background zone', () => {
        const [back, front] = zoneIds();
        state.select(front);

        cmp.onQuickAction(new MouseEvent('click'), 'back');
        expect(zoneIds()).toEqual([front, back]);

        state.setBackgroundZone(true);
        const background = state.backgroundZone()!.id;
        state.select(back);
        cmp.onQuickAction(new MouseEvent('click'), 'back');
        expect(zoneIds()).toEqual([background, back, front]);

        state.select(background);
        cmp.onQuickAction(new MouseEvent('click'), 'back');
        expect(zoneIds()).toEqual([background, back, front]);
    });

    describe('overlap warning', () => {
        /** The warning banner, or null */
        const banner = (): HTMLElement | null =>
            fixture.nativeElement.querySelector('[data-testid="editor-canvas-overlap-warning"]');

        it('[E14] warns and names the zones when two zones overlap', () => {
            const [first, second] = state.template().zones;

            expect(state.zoneOverlaps().length).toBe(1);
            expect(banner()?.textContent).toContain(`${first.name} & ${second.name}`);
        });

        it('[E15] hides the warning once dismissed, until a new overlap appears', () => {
            (
                fixture.nativeElement.querySelector(
                    '[data-testid="editor-canvas-overlap-dismiss"]',
                ) as HTMLButtonElement
            ).click();
            fixture.detectChanges();
            expect(banner()).toBeNull();

            state.addZone();
            fixture.detectChanges();
            expect(banner()).not.toBeNull();
        });

        it('[E16] shows no warning when zones only overlap the background zone', () => {
            const [first, second] = state.template().zones;
            state.updateZone(first.id, { x: 0, y: 0, width: 400, height: 400 });
            state.updateZone(second.id, { x: 600, y: 0, width: 400, height: 400 });
            state.setBackgroundZone(true);
            fixture.detectChanges();

            expect(state.zoneOverlaps()).toEqual([]);
            expect(banner()).toBeNull();
        });
    });

    it('[E18] derives aspectRatio from the template width and height', () => {
        state.resizeScreen(1920, 1080);
        expect(cmp.aspectRatio()).toBe('1920 / 1080');

        state.resizeScreen(1080, 1920);
        expect(cmp.aspectRatio()).toBe('1080 / 1920');
    });

    it('[E12] hides the floatbar without a selection and puts it below a zone at the top', () => {
        expect(cmp.floatbar()).toBeNull();

        const [id] = zoneIds();
        state.select(id);
        state.updateZone(id, { y: 0 });

        expect(cmp.floatbar()?.below).toBe(true);

        cmp.dragMode.set('move');
        expect(cmp.floatbar()).toBeNull();
    });
});
