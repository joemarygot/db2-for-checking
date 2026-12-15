import { provideZonelessChangeDetection } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { of } from 'rxjs';

import { TemplatesService } from '@core';
import { SubNavbarService } from '@layouts/main-layout';

import { blankTemplate, ScreenTemplate, TemplateEditorStateService, TemplateZone } from '.';
import { TemplateEditorComponent } from './template-editor.component';

describe('TemplateEditorComponent', () => {
    let fixture: ComponentFixture<TemplateEditorComponent>;
    let cmp: TemplateEditorComponent;
    let state: TemplateEditorStateService;
    let create: ReturnType<typeof vi.fn>;

    /** The single full-screen zone of the layout to switch to. */
    const mainZone: TemplateZone = {
        id: 'z1',
        name: 'Main',
        x: 0,
        y: 0,
        width: 1920,
        height: 1080,
        color: '#AACC33',
        isLocked: false,
        isMainZone: true,
    };

    /** A one-zone layout to switch to. */
    const layout: ScreenTemplate = {
        ...blankTemplate(),
        id: 'layout-1',
        name: 'Fullscreen',
        zones: [mainZone],
    };

    beforeEach(async () => {
        create = vi.fn().mockReturnValue(of({}));
        await TestBed.configureTestingModule({
            imports: [TemplateEditorComponent],
            providers: [
                provideZonelessChangeDetection(),
                provideRouter([]),
                {
                    provide: TemplatesService,
                    useValue: {
                        getAll: vi.fn().mockReturnValue(of([])),
                        getById: vi.fn(),
                        create,
                    },
                },
                {
                    provide: SubNavbarService,
                    useValue: {
                        setHideDate: vi.fn(),
                        setContent: vi.fn(),
                        clearContent: vi.fn(),
                    },
                },
            ],
        })
            .overrideComponent(TemplateEditorComponent, { set: { imports: [], template: '' } })
            .compileComponents();

        fixture = TestBed.createComponent(TemplateEditorComponent);
        cmp = fixture.componentInstance;
        state = fixture.debugElement.injector.get(TemplateEditorStateService);
    });

    it('[E1] applies a layout straight away when there are no unsaved changes', () => {
        expect(state.isDirty()).toBe(false);

        cmp.onLayoutSelected(layout);

        expect(cmp.pendingLayout()).toBeNull();
        expect(state.template().zones.length).toBe(1);
    });

    it('[E2] asks before switching layout when there are unsaved changes', () => {
        state.addZone();
        state.addZone();
        const before = state.template().zones.map((zone) => zone.id);

        cmp.onLayoutSelected(layout);

        expect(cmp.pendingLayout()).toBe(layout);
        expect(state.template().zones.map((zone) => zone.id)).toEqual(before);
    });

    it('[E3] switches layout once the user confirms', () => {
        state.addZone();
        state.addZone();
        cmp.onLayoutSelected(layout);

        cmp.onSwitchLayoutAnswer(true);

        expect(cmp.pendingLayout()).toBeNull();
        expect(state.template().zones.map((zone) => zone.name)).toEqual(['Main']);
    });

    it('[E4] keeps the current zones when the user cancels', () => {
        state.addZone();
        state.addZone();
        const before = state.template().zones.map((zone) => zone.id);
        cmp.onLayoutSelected(layout);

        cmp.onSwitchLayoutAnswer(false);

        expect(cmp.pendingLayout()).toBeNull();
        expect(state.template().zones.map((zone) => zone.id)).toEqual(before);
    });

    it('[E5] ignores shortcuts while the switch-layout modal is pending', () => {
        state.addZone();
        state.addZone();
        cmp.onLayoutSelected(layout);
        const undoSpy = vi.spyOn(state, 'undo');

        cmp.onKeydown({
            key: 'z',
            ctrlKey: true,
            metaKey: false,
            shiftKey: false,
            preventDefault: vi.fn(),
        } as unknown as KeyboardEvent);

        expect(undoSpy).not.toHaveBeenCalled();
    });

    describe('saving with overlapping zones', () => {
        it('[E6] saves straight away when no zones overlap', () => {
            state.addZone();

            cmp.onSave();

            expect(cmp.showSaveOverlapModal()).toBe(false);
            expect(create).toHaveBeenCalledTimes(1);
        });

        it('[E7] asks before saving when zones overlap', () => {
            state.addZone();
            state.addZone();

            cmp.onSave();

            expect(cmp.showSaveOverlapModal()).toBe(true);
            expect(create).not.toHaveBeenCalled();
        });

        it('[E8] saves anyway once the user confirms', () => {
            state.addZone();
            state.addZone();
            cmp.onSave();

            cmp.onSaveOverlapAnswer(true);

            expect(cmp.showSaveOverlapModal()).toBe(false);
            expect(create).toHaveBeenCalledTimes(1);
        });

        it('[E9] keeps editing without saving when the user cancels', () => {
            state.addZone();
            state.addZone();
            cmp.onSave();

            cmp.onSaveOverlapAnswer(false);

            expect(cmp.showSaveOverlapModal()).toBe(false);
            expect(create).not.toHaveBeenCalled();
        });

        it('[E10] saves straight away when zones only overlap the background zone', () => {
            state.addZone();
            state.setBackgroundZone(true);

            cmp.onSave();

            expect(create).toHaveBeenCalledTimes(1);
        });

        it('[E11] ignores shortcuts while the save-overlap modal is pending', () => {
            state.addZone();
            state.addZone();
            cmp.onSave();
            const undoSpy = vi.spyOn(state, 'undo');

            cmp.onKeydown({
                key: 'z',
                ctrlKey: true,
                metaKey: false,
                shiftKey: false,
                preventDefault: vi.fn(),
            } as unknown as KeyboardEvent);

            expect(undoSpy).not.toHaveBeenCalled();
        });
    });

    describe('copy and paste', () => {
        /** Fires a keydown on the component as if Ctrl were held. */
        const ctrlKeydown = (key: string): void =>
            cmp.onKeydown({
                key,
                ctrlKey: true,
                metaKey: false,
                shiftKey: false,
                preventDefault: vi.fn(),
            } as unknown as KeyboardEvent);

        it('[E2] does nothing to copy or paste without a selection or clipboard', () => {
            state.addZone();
            state.select(null);
            const before = state.template().zones.map((zone) => zone.id);

            ctrlKeydown('c');
            ctrlKeydown('v');

            expect(state.template().zones.map((zone) => zone.id)).toEqual(before);
        });

        it('[E3] copies and pastes the selected zone, cascading on repeated pastes', () => {
            state.addZone();
            const [id] = state.template().zones.map((zone) => zone.id);
            state.select(id);

            ctrlKeydown('c');
            ctrlKeydown('v');
            const [, pasted1] = state.template().zones;
            expect(state.selectedZoneId()).toBe(pasted1.id);

            ctrlKeydown('v');
            const [, , pasted2] = state.template().zones;
            expect(pasted2.x).not.toBe(pasted1.x);
            expect(state.selectedZoneId()).toBe(pasted2.id);
        });
    });
});
