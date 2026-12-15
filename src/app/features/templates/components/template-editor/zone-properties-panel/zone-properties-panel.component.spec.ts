import { provideZonelessChangeDetection } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';

import { TemplateEditorStateService } from '..';
import { ZonePropertiesPanelComponent } from './zone-properties-panel.component';

describe('ZonePropertiesPanelComponent', () => {
    let fixture: ComponentFixture<ZonePropertiesPanelComponent>;
    let cmp: ZonePropertiesPanelComponent;
    let state: TemplateEditorStateService;

    beforeEach(async () => {
        await TestBed.configureTestingModule({
            imports: [ZonePropertiesPanelComponent],
            providers: [provideZonelessChangeDetection(), TemplateEditorStateService],
        }).compileComponents();

        fixture = TestBed.createComponent(ZonePropertiesPanelComponent);
        cmp = fixture.componentInstance;
        state = TestBed.inject(TemplateEditorStateService);
        state.addZone();
        fixture.detectChanges();
    });

    it('[E13] locks, duplicates and deletes the given zone', () => {
        const id = state.template().zones[0].id;

        cmp.onZoneAction(id, 'lock');
        expect(state.template().zones[0].isLocked).toBe(true);

        cmp.onZoneAction(id, 'duplicate');
        expect(state.template().zones.length).toBe(2);

        cmp.onZoneAction(id, 'delete');
        expect(state.template().zones.map((zone) => zone.id)).not.toContain(id);
        expect(state.template().zones.length).toBe(1);
    });

    describe('aspect presets', () => {
        beforeEach(() => {
            state.select(null);
            fixture.detectChanges();
        });

        /** Preset button by its test id */
        const button = (testId: string): HTMLButtonElement =>
            fixture.nativeElement.querySelector(`[data-testid="${testId}"]`);

        it('[E14] marks 16:9 as active for the default 1920 × 1080 screen', () => {
            expect(cmp.activeAspect()).toBe('16:9');
            expect(button('props-aspect-16-9').classList).toContain('props__btn--on');
            expect(button('props-aspect-9-16').classList).not.toContain('props__btn--on');
        });

        it('[E15] switches to 9:16 and scales the zones to the portrait screen', () => {
            const [before] = state.template().zones;

            button('props-aspect-9-16').click();
            fixture.detectChanges();

            const [after] = state.template().zones;
            expect(state.template()).toMatchObject({ width: 1080, height: 1920 });
            expect(after.width).toBe(Math.round((before.width * 1080) / 1920));
            expect(cmp.activeAspect()).toBe('9:16');
            expect(button('props-aspect-9-16').classList).toContain('props__btn--on');
        });

        it('[E16] can undo a preset switch', () => {
            cmp.onAspectPreset(cmp.aspectPresets[1]);

            state.undo();

            expect(state.template()).toMatchObject({ width: 1920, height: 1080 });
        });

        it('[E17] shows no preset as active for a custom ratio', () => {
            state.resizeScreen(1000, 1000);

            expect(cmp.activeAspect()).toBeNull();
        });
    });

    describe('background zone toggle', () => {
        beforeEach(() => {
            state.select(null);
            fixture.detectChanges();
        });

        it('[E18] adds one full-screen background zone at the back', () => {
            cmp.onBackgroundZone(true);
            cmp.onBackgroundZone(true);

            const zones = state.template().zones;
            expect(zones.filter((zone) => zone.isBackground).length).toBe(1);
            expect(zones[0]).toMatchObject({ x: 0, y: 0, width: 1920, height: 1080 });
            expect(state.backgroundZone()?.id).toBe(zones[0].id);
        });

        it('[E19] removes the background zone when toggled off, and undo brings it back', () => {
            cmp.onBackgroundZone(true);
            cmp.onBackgroundZone(false);
            expect(state.backgroundZone()).toBeNull();

            state.undo();
            expect(state.backgroundZone()).not.toBeNull();
        });

        it('[E20] keeps the background zone at the back when other zones are reordered', () => {
            cmp.onBackgroundZone(true);
            const content = state.template().zones[1];

            state.reorder(content.id, -1);
            state.moveToLayer(content.id, 0);
            state.bringToFront(state.backgroundZone()!.id);

            expect(state.template().zones[0].isBackground).toBe(true);
        });

        it('[E22] shows the toggle on for an existing zone named "Background"', () => {
            const [zone] = state.template().zones;
            state.updateZone(zone.id, { name: 'Background' });

            expect(state.backgroundZone()?.id).toBe(zone.id);

            cmp.onBackgroundZone(true);
            expect(state.template().zones.length).toBe(1);
        });

        it('[E21] never reports the background zone as overlapping', () => {
            cmp.onBackgroundZone(true);

            expect(state.zoneOverlaps()).toEqual([]);
        });
    });
});
