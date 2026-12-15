import { provideZonelessChangeDetection } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';

import { BlockCardComponent } from './block-card.component';
import { BlockCardItem } from './block-card.interface';

describe('BlockCardComponent', () => {
    let fixture: ComponentFixture<BlockCardComponent>;
    const host = (): HTMLElement => fixture.nativeElement as HTMLElement;
    const block = (): HTMLElement => host().querySelector('.block-card') as HTMLElement;
    const text = (): string => (host().textContent ?? '').replace(/\s+/g, ' ').trim();

    const items: BlockCardItem[] = [
        { id: 'c', name: 'Beyond the Blue', type: 'channel', thumbnail: 't.jpg', duration: 150 },
        { id: 'i', name: 'Telescope.jpg', type: 'image', thumbnail: 't.jpg', duration: 30 },
        { id: 'v', name: 'Drift.mp4', type: 'video', thumbnail: 't.jpg', duration: 20 },
    ];

    const set = async (inputs: Record<string, unknown>): Promise<void> => {
        Object.entries(inputs).forEach(([key, value]) => fixture.componentRef.setInput(key, value));
        await fixture.whenStable();
    };

    beforeEach(async () => {
        await TestBed.configureTestingModule({
            imports: [BlockCardComponent],
            providers: [provideZonelessChangeDetection()],
        }).compileComponents();

        fixture = TestBed.createComponent(BlockCardComponent);
        await set({ items, name: 'Space Block' });
    });

    it('draws a channel wide with its duration, and the other items as tiles', () => {
        expect(host().querySelectorAll('.mini-card--wide').length).toBe(1);
        expect(host().querySelectorAll('ntv-thumbnail-item').length).toBe(2);
        expect(text()).toContain('Beyond the Blue');
        expect(text()).toContain('150 sec');
    });

    it('spans the columns its items need, or the ones it is given', async () => {
        expect(host().style.gridColumn).toContain('span 4');

        await set({ columns: 6 });
        expect(host().style.gridColumn).toContain('span 6');
    });

    it('takes the grid card height, or any height it is given', async () => {
        expect(host().style.height).toBe('var(--card-height)');

        await set({ height: '200px' });
        expect(host().style.height).toBe('200px');
    });

    it('is orange until given a colour preset or a custom colour', async () => {
        expect(block().getAttribute('data-color')).toBe('orange');

        await set({ color: 'green' });
        expect(block().getAttribute('data-color')).toBe('green');

        await set({ customColor: '#7b3fe4' });
        expect(block().style.getPropertyValue('--block-color')).toBe('#7b3fe4');
        expect(block().style.getPropertyValue('--block-tint')).toContain('#7b3fe4');

        await set({ customTint: 'rgba(1, 2, 3, 0.5)' });
        expect(block().style.getPropertyValue('--block-tint')).toBe('rgba(1, 2, 3, 0.5)');
    });

    it('reports its own counts in the overlay, or those of the whole Block', async () => {
        expect(text()).toContain('3 contents');
        expect(text()).toContain('3 min and 20 sec');

        await set({ totalItems: 5, totalDuration: 250 });
        expect(text()).toContain('5 contents');
        expect(text()).toContain('4 min and 10 sec');
    });

    it('can leave out the overlay, the options button and the checkbox', async () => {
        await set({ showMenu: false });
        expect(host().querySelector('[data-testid="single-playlist-block-menu"]')).toBeNull();

        await set({ selectable: false });
        expect(host().querySelector('[data-testid="single-playlist-block-check"]')).toBeNull();

        await set({ showOverlay: false });
        expect(host().querySelector('.block-card__overlay')).toBeNull();
    });

    it('offers the checkbox on the first piece of a cut Block only', async () => {
        const check = (): Element | null =>
            host().querySelector('[data-testid="single-playlist-block-check"]');

        for (const part of ['whole', 'start']) {
            await set({ part });
            expect(check()).toBeTruthy();
        }
        for (const part of ['middle', 'end']) {
            await set({ part });
            expect(check()).toBeNull();
        }
    });

    it('emits selection and menu clicks, and hover changes', async () => {
        const toggled: string[] = [];
        const menus: MouseEvent[] = [];
        const hovers: boolean[] = [];
        fixture.componentInstance.selectionToggle.subscribe(() => toggled.push('toggle'));
        fixture.componentInstance.menuClick.subscribe((event) => menus.push(event));
        fixture.componentInstance.hoverChange.subscribe((hovered) => hovers.push(hovered));

        (
            host().querySelector('[data-testid="single-playlist-block-check"]') as HTMLElement
        ).click();
        (host().querySelector('[data-testid="single-playlist-block-menu"]') as HTMLElement).click();
        block().dispatchEvent(new Event('mouseenter'));
        block().dispatchEvent(new Event('mouseleave'));

        expect(toggled).toEqual(['toggle']);
        expect(menus.length).toBe(1);
        expect(hovers).toEqual([true, false]);
    });

    it('shows the overlay while hovered or while told it is active', async () => {
        const overlayEvents = (): string =>
            getComputedStyle(host().querySelector('.block-card__overlay') as HTMLElement)
                .pointerEvents;
        expect(overlayEvents()).toBe('none');

        block().dispatchEvent(new Event('mouseenter'));
        await fixture.whenStable();
        expect(overlayEvents()).toBe('auto');

        block().dispatchEvent(new Event('mouseleave'));
        await set({ active: true });
        expect(overlayEvents()).toBe('auto');
    });

    it('shows the checkbox as checked', async () => {
        await set({ selected: true });

        expect(
            host()
                .querySelector('[data-testid="single-playlist-block-check"]')
                ?.classList.contains('block-check--checked'),
        ).toBe(true);
    });

    describe('preview (eye) button', () => {
        const viewButton = (): HTMLButtonElement | null =>
            host().querySelector('[data-testid="block-card-view"]');

        it('is off by default, so pages that cannot play a Block do not show it', () => {
            expect(viewButton()).toBeNull();
        });

        it('shows when asked for, drawing the sprite eye', async () => {
            await set({ showView: true });

            expect(viewButton()).not.toBeNull();
            expect(viewButton()!.querySelector('use')?.getAttribute('href')).toBe(
                'assets/icons/icons-sprite.svg#eye-glyph',
            );
        });

        it('emits viewClick on a click, without the click reaching the card', async () => {
            await set({ showView: true });
            const view = vi.fn().mockName('viewClick');
            fixture.componentInstance.viewClick.subscribe(view);
            const outer = vi.fn().mockName('outer click');
            host().addEventListener('click', outer);

            viewButton()!.click();

            expect(view).toHaveBeenCalledTimes(1);
            expect(outer).not.toHaveBeenCalled();
        });

        it('sits left of the options button when both show, and in its place otherwise', async () => {
            await set({ showView: true, showMenu: false });
            expect(viewButton()!.classList).not.toContain('block-card__view--beside-menu');

            await set({ showMenu: true });
            expect(viewButton()!.classList).toContain('block-card__view--beside-menu');
        });

        it('hides with the rest of the details on a piece that does not show them', async () => {
            await set({ showView: true, showDetails: false });

            expect(viewButton()).toBeNull();
        });
    });
});
