import { ComponentFixture, TestBed } from '@angular/core/testing';

import { ChannelGalleryComponent } from './channel-gallery.component';
import {
    HOVER_PREVIEW_DELAY_MS,
    TILE_SLIDE_MS,
    TILE_WRAP_OFFSET_PX,
} from './channel-gallery.utils';

describe('ChannelGalleryComponent', () => {
    let component: ChannelGalleryComponent;
    let fixture: ComponentFixture<ChannelGalleryComponent>;

    /** The component's private methods, so the DOM passes below can be spied on. */
    const internals = (): Record<string, (...args: unknown[]) => unknown> =>
        component as unknown as Record<string, (...args: unknown[]) => unknown>;

    beforeEach(async () => {
        await TestBed.configureTestingModule({
            imports: [ChannelGalleryComponent],
        }).compileComponents();

        fixture = TestBed.createComponent(ChannelGalleryComponent);
        component = fixture.componentInstance;
        fixture.detectChanges();
    });

    it('should create', () => {
        expect(component).toBeTruthy();
    });

    describe('reorder lock', () => {
        const host = (): HTMLElement => fixture.nativeElement as HTMLElement;

        /** Adds a stand-in for one of pantry's drag wrappers and reports whether a press on it reaches its parent. */
        const pressReachesParent = (type: 'mousedown' | 'touchstart'): boolean => {
            const parent = document.createElement('div');
            const tile = document.createElement('div');
            tile.className = 'thumbnail-gallery__grid-item';
            parent.appendChild(tile);
            host().appendChild(parent);

            let reached = false;
            parent.addEventListener(type, () => (reached = true));
            tile.dispatchEvent(new Event(type, { bubbles: true }));
            parent.remove();

            return reached;
        };

        it('is only reordering when draggable and not locked', () => {
            expect(component.isReordering()).toBe(false);

            fixture.componentRef.setInput('draggable', true);
            expect(component.isReordering()).toBe(true);

            fixture.componentRef.setInput('dragLocked', true);
            expect(component.isReordering()).toBe(false);
        });

        it('marks the section while reordering so the grab cursor and drop indicator apply', () => {
            const section = host().querySelector('section')!;
            expect(section.classList).not.toContain('channel-gallery--reordering');

            fixture.componentRef.setInput('draggable', true);
            fixture.detectChanges();
            expect(section.classList).toContain('channel-gallery--reordering');

            fixture.componentRef.setInput('dragLocked', true);
            fixture.detectChanges();
            expect(section.classList).not.toContain('channel-gallery--reordering');
        });

        it('stops a press on a tile from starting a drag while locked', () => {
            fixture.componentRef.setInput('draggable', true);
            fixture.componentRef.setInput('dragLocked', true);

            expect(pressReachesParent('mousedown')).toBe(false);
            expect(pressReachesParent('touchstart')).toBe(false);
        });

        it('lets the press through once unlocked', () => {
            fixture.componentRef.setInput('draggable', true);
            fixture.componentRef.setInput('dragLocked', false);

            expect(pressReachesParent('mousedown')).toBe(true);
            expect(pressReachesParent('touchstart')).toBe(true);
        });

        it('never blocks presses outside a tile, even while locked', () => {
            fixture.componentRef.setInput('dragLocked', true);

            const parent = document.createElement('div');
            const other = document.createElement('div');
            parent.appendChild(other);
            host().appendChild(parent);
            let reached = false;
            parent.addEventListener('mousedown', () => (reached = true));
            other.dispatchEvent(new Event('mousedown', { bubbles: true }));
            parent.remove();

            expect(reached).toBe(true);
        });

        it('[NTV-407 E1] keeps the hover rotation working while the gallery is draggable but locked', async () => {
            fixture.componentRef.setInput('previewMode', 'channel-rotation');
            fixture.componentRef.setInput('items', [{ id: 'a', name: 'A', type: 'image' }]);
            fixture.componentRef.setInput('draggable', true);
            fixture.componentRef.setInput('dragLocked', true);
            fixture.detectChanges();

            // The hover handlers are attached on a 100ms timeout, then a frame later.
            await new Promise((resolve) => setTimeout(resolve, 300));
            const tile = host().querySelector<HTMLElement>('.thumbnail-item');
            expect(tile, 'a tile must render for the hover handler to exist').not.toBeNull();

            const startPreview = vi
                .spyOn(internals(), 'startPreview')
                .mockImplementation(() => undefined);

            vi.useFakeTimers();
            try {
                tile!.dispatchEvent(new Event('mouseenter'));
                vi.advanceTimersByTime(HOVER_PREVIEW_DELAY_MS);
                expect(
                    startPreview,
                    'locked is not reordering, so the preview still runs',
                ).toHaveBeenCalled();

                startPreview.mockClear();
                fixture.componentRef.setInput('dragLocked', false);

                tile!.dispatchEvent(new Event('mouseenter'));
                vi.advanceTimersByTime(HOVER_PREVIEW_DELAY_MS);
                expect(startPreview, 'reordering owns the pointer').not.toHaveBeenCalled();
            } finally {
                vi.useRealTimers();
            }
        });

        it('[NTV-407 E2] records every tile offset when an unlocked press starts a drag', () => {
            fixture.componentRef.setInput('draggable', true);
            fixture.componentRef.setInput('dragLocked', false);

            const grid = document.createElement('div');
            grid.className = 'thumbnail-gallery__grid';
            for (let i = 0; i < 3; i++) {
                const tile = document.createElement('div');
                tile.className = 'thumbnail-gallery__grid-item';
                grid.appendChild(tile);
            }
            host().appendChild(grid);

            expect(component['tileOffsets'].size).toBe(0);

            grid.firstElementChild!.dispatchEvent(new Event('mousedown', { bubbles: true }));

            expect(component['tileOffsets'].size).toBe(3);
            grid.remove();
        });

        it('[NTV-407 E11] stops blocking presses and watching the grid once destroyed', () => {
            fixture.componentRef.setInput('draggable', true);
            fixture.componentRef.setInput('dragLocked', true);
            expect(pressReachesParent('mousedown')).toBe(false);

            const disconnect = vi.spyOn(component['tileShiftObserver']!, 'disconnect');

            fixture.destroy();

            expect(disconnect).toHaveBeenCalled();
            expect(pressReachesParent('mousedown'), 'the capture listener is gone').toBe(true);
            expect(pressReachesParent('touchstart')).toBe(true);
        });
    });

    describe('tile shift animation', () => {
        const host = (): HTMLElement => fixture.nativeElement as HTMLElement;
        let grid: HTMLElement;

        /**
         * Adds a stand-in for one of pantry's grid tiles at a known position, so `offsetLeft`
         * and `offsetTop` are predictable and the FLIP maths can be checked exactly.
         */
        const addTile = (
            left: number,
            top: number,
            options: { placeholder?: boolean; preview?: boolean; hidden?: boolean } = {},
        ): HTMLElement => {
            const tile = document.createElement('div');
            tile.className = 'thumbnail-gallery__grid-item';
            if (options.placeholder) tile.classList.add('cdk-drag-placeholder');
            if (options.preview) tile.classList.add('cdk-drag-preview');
            if (options.hidden) tile.style.display = 'none';
            tile.style.position = 'absolute';
            tile.style.left = `${left}px`;
            tile.style.top = `${top}px`;
            tile.style.width = '20px';
            tile.style.height = '20px';
            tile.appendChild(document.createElement('ntv-thumbnail-item'));
            grid.appendChild(tile);
            return tile;
        };

        /** Moves a tile to a new cell, the way a CDK sort does. */
        const moveTile = (tile: HTMLElement, left: number, top: number): void => {
            tile.style.left = `${left}px`;
            tile.style.top = `${top}px`;
        };

        /** The element the animation actually drives for a tile. */
        const moverOf = (tile: HTMLElement): HTMLElement =>
            tile.querySelector<HTMLElement>('ntv-thumbnail-item')!;

        /**
         * Runs the shift and returns every value the mover's `style` attribute held during it,
         * so the intermediate offset the FLIP starts from can be asserted.
         */
        const styleTrail = (mover: HTMLElement, run: () => void): string[] => {
            const observer = new MutationObserver(() => undefined);
            observer.observe(mover, {
                attributes: true,
                attributeFilter: ['style'],
                attributeOldValue: true,
            });

            run();

            const trail = observer.takeRecords().map((record) => record.oldValue ?? '');
            observer.disconnect();

            return [...trail, mover.getAttribute('style') ?? ''];
        };

        beforeEach(() => {
            fixture.componentRef.setInput('draggable', true);
            fixture.detectChanges();

            grid = document.createElement('div');
            grid.className = 'thumbnail-gallery__grid';
            grid.style.position = 'relative';
            host().appendChild(grid);
        });

        afterEach(() => {
            component['cancelTileSlides']();
            grid.remove();
        });

        it('[NTV-407 E3] leaves the drag preview and hidden tiles out of the reorderable set', () => {
            const laidOut = addTile(0, 0);
            addTile(40, 0, { preview: true });
            addTile(80, 0, { hidden: true });

            expect(component['reorderableTiles']()).toEqual([laidOut]);
        });

        it('[NTV-407 E4] skips a tile that has not moved and one it never snapshotted', () => {
            const settled = addTile(0, 0);
            component['snapshotTileOffsets']();

            const unseen = addTile(40, 0);
            component['animateTileShift']();

            expect(moverOf(settled).getAttribute('style')).toBeNull();
            expect(moverOf(unseen).getAttribute('style')).toBeNull();
        });

        it('[NTV-407 E5] slides a tile back from its old cell when it stayed on the same row', () => {
            const tile = addTile(0, 0);
            component['snapshotTileOffsets']();
            moveTile(tile, 50, 0);

            const mover = moverOf(tile);
            const trail = styleTrail(mover, () => component['animateTileShift']());

            expect(
                trail.some((style) => style.includes('translate(-50px, 0px)')),
                'the content starts back at the old cell',
            ).toBe(true);
            expect(
                trail.some((style) => style.includes('opacity: 0')),
                'a same-row tile slides, it does not fade',
            ).toBe(false);

            expect(mover.style.transition).toContain(`transform ${TILE_SLIDE_MS}ms`);
            expect(mover.style.transform).toBe('');
            expect(mover.style.pointerEvents).toBe('none');
            expect(component['tileSlideTimers'].has(mover)).toBe(true);
        });

        it('[NTV-407 E6] slides a tile in beside its new cell, without fading, when it wrapped to another row', () => {
            const tile = addTile(20, 0);
            component['snapshotTileOffsets']();
            moveTile(tile, 0, 100);

            const mover = moverOf(tile);
            const trail = styleTrail(mover, () => component['animateTileShift']());

            expect(
                trail.some((style) => style.includes(`translate(${TILE_WRAP_OFFSET_PX}px, 0px)`)),
                'it eases in from beside its cell, not across the grid',
            ).toBe(true);
            expect(
                trail.some((style) => style.includes('opacity')),
                'a wrapped tile stays fully opaque, so it never blinks',
            ).toBe(false);
            expect(trail.some((style) => style.includes('100px'))).toBe(false);
        });

        it('[NTV-407 E7] animates the placeholder itself and a normal tile by its content', () => {
            const placeholder = addTile(0, 0, { placeholder: true });
            const normal = addTile(40, 0);
            component['snapshotTileOffsets']();
            moveTile(placeholder, 50, 0);
            moveTile(normal, 90, 0);

            component['animateTileShift']();

            expect(placeholder.style.transition).toContain('transform');
            expect(moverOf(placeholder).getAttribute('style')).toBeNull();

            expect(moverOf(normal).style.transition).toContain('transform');
            expect(normal.style.transition).toBe('');
        });

        it('[NTV-407 E8] drops every running slide and the styles it left behind', () => {
            const tile = addTile(0, 0);
            component['snapshotTileOffsets']();
            moveTile(tile, 50, 0);
            component['animateTileShift']();

            const mover = moverOf(tile);
            expect(component['tileSlideTimers'].size).toBe(1);

            component['cancelTileSlides']();

            expect(component['tileSlideTimers'].size).toBe(0);
            expect(mover.style.transition).toBe('');
            expect(mover.style.transform).toBe('');
            expect(mover.style.opacity).toBe('');
            expect(mover.style.pointerEvents).toBe('');
        });

        it('[NTV-407 E9] ignores grid changes outside reorder mode, and changes outside the grid', async () => {
            const animate = vi.spyOn(internals(), 'animateTileShift');
            const stray = document.createElement('div');
            host().appendChild(stray);

            fixture.componentRef.setInput('dragLocked', true);
            grid.classList.add('cdk-drop-list-dragging');
            addTile(0, 0, { placeholder: true });
            await new Promise((resolve) => setTimeout(resolve, 0));
            expect(animate, 'not reordering').not.toHaveBeenCalled();

            fixture.componentRef.setInput('dragLocked', false);
            stray.appendChild(document.createElement('span'));
            await new Promise((resolve) => setTimeout(resolve, 0));
            expect(animate, 'the change was not in pantry grid').not.toHaveBeenCalled();

            stray.remove();
        });

        it('[NTV-407 E10] animates only while a tile is actually being carried', async () => {
            const animate = vi.spyOn(internals(), 'animateTileShift');
            const cancel = vi.spyOn(internals(), 'cancelTileSlides');

            // A grid change with no placeholder: the drag is over, so the slides are dropped.
            addTile(0, 0);
            await new Promise((resolve) => setTimeout(resolve, 0));
            expect(animate).not.toHaveBeenCalled();
            expect(cancel).toHaveBeenCalled();

            // Mid-drag: a placeholder is in the grid and CDK has marked it as dragging.
            cancel.mockClear();
            grid.classList.add('cdk-drop-list-dragging');
            addTile(40, 0, { placeholder: true });
            await new Promise((resolve) => setTimeout(resolve, 0));

            expect(animate).toHaveBeenCalled();
            expect(cancel).not.toHaveBeenCalled();
        });

        it('[NTV-407 E19] transitions only the transform, never opacity, on both kinds of slide', () => {
            const sameRow = addTile(0, 0);
            const wrapped = addTile(40, 0);
            component['snapshotTileOffsets']();
            moveTile(sameRow, 50, 0);
            moveTile(wrapped, 0, 100);

            component['animateTileShift']();

            for (const tile of [sameRow, wrapped]) {
                const mover = moverOf(tile);
                expect(mover.style.transition).toContain(`transform ${TILE_SLIDE_MS}ms`);
                expect(mover.style.transition).not.toContain('opacity');
                expect(mover.style.opacity).toBe('');
            }
        });
    });

    describe('drag preview styles', () => {
        /** Adds a stand-in for the CDK drag preview, which CDK appends to `body`. */
        const addPreview = (): HTMLElement => {
            const preview = document.createElement('div');
            preview.className = 'cdk-drag-preview thumbnail-gallery__grid-item';
            for (const name of [
                'thumbnail-item__hover-checkbox',
                'thumbnail-item__selection-checkbox',
            ]) {
                const checkbox = document.createElement('div');
                checkbox.className = name;
                preview.appendChild(checkbox);
            }
            document.body.appendChild(preview);
            return preview;
        };

        it('[NTV-407 E20] hides both checkboxes on the tile being dragged', () => {
            const preview = addPreview();

            for (const name of [
                '.thumbnail-item__hover-checkbox',
                '.thumbnail-item__selection-checkbox',
            ]) {
                expect(getComputedStyle(preview.querySelector(name)!).display, name).toBe('none');
            }

            preview.remove();
        });

        it('[NTV-407 E21] shows the grabbing cursor across the page only while a tile is dragged', () => {
            const elsewhere = document.createElement('div');
            document.body.appendChild(elsewhere);
            expect(getComputedStyle(elsewhere).cursor).not.toBe('grabbing');

            const preview = addPreview();
            expect(getComputedStyle(document.body).cursor).toBe('grabbing');
            expect(
                getComputedStyle(elsewhere).cursor,
                'off any tile, e.g. a gap between cards',
            ).toBe('grabbing');

            preview.remove();
            expect(getComputedStyle(elsewhere).cursor).not.toBe('grabbing');
            elsewhere.remove();
        });
    });
});
