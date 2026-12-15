import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';

import { ApiChannel, CollectionCreationStateService } from '@core';

import { ChannelGalleryComponent } from '@shared/components/channel-gallery/channel-gallery.component';
import { CollectionPreviewComponent } from './collection-preview.component';

describe('CollectionPreviewComponent', () => {
    let component: CollectionPreviewComponent;
    let fixture: ComponentFixture<CollectionPreviewComponent>;

    beforeEach(async () => {
        await TestBed.configureTestingModule({
            imports: [CollectionPreviewComponent],
            providers: [provideHttpClient(), provideHttpClientTesting()],
        }).compileComponents();

        fixture = TestBed.createComponent(CollectionPreviewComponent);
        component = fixture.componentInstance;
        await fixture.whenStable();
    });

    it('should create', () => {
        expect(component).toBeTruthy();
    });

    it('keeps the position in the form so it is still submitted', () => {
        component['collectionForm'].patchValue({ position: 22 });

        expect(component['collectionForm'].getRawValue().position).toBe(22);
    });

    describe('header', () => {
        const host = (): HTMLElement => fixture.nativeElement as HTMLElement;
        const byTestId = (id: string): HTMLElement | null =>
            host().querySelector(`[data-testid="${id}"]`);

        beforeEach(() => {
            component['items'].set([
                { id: 'a', name: 'A', type: 'image' as const },
                { id: 'b', name: 'B', type: 'image' as const },
                { id: 'c', name: 'C', type: 'image' as const },
            ]);
            component['isInitialLoading'].set(false);
        });

        it('titles the step with the collection name from the draft', () => {
            TestBed.inject(CollectionCreationStateService).updateCollectionInformation({
                collectionName: '  Holiday Picks  ',
            });
            fixture.detectChanges();

            expect(byTestId('collection-preview-title')?.textContent?.trim()).toBe('Holiday Picks');
        });

        it('counts the selected channels', () => {
            fixture.detectChanges();

            expect(byTestId('collection-preview-selected-count')?.textContent?.trim()).toBe(
                '3 channels selected',
            );
        });

        it('emits editName when the edit icon is clicked', () => {
            const emitted = vi.fn();
            component.editName.subscribe(emitted);
            fixture.detectChanges();

            byTestId('collection-preview-edit-name')?.click();

            expect(emitted).toHaveBeenCalledTimes(1);
        });
    });

    describe('channel name tooltip', () => {
        const LONG_NAME = 'An Unusually Long Channel Name '.repeat(6).trim();

        const host = (): HTMLElement => fixture.nativeElement as HTMLElement;
        const nameWrap = (): HTMLElement =>
            host().querySelector('.content-details__channel-name-wrap') as HTMLElement;
        const tooltip = (): HTMLElement | null =>
            host().querySelector('[data-testid="content-details-channel-name-tooltip"]');

        /** Shows `name` as the selected channel in the details card. */
        const showChannel = async (name: string): Promise<void> => {
            component['items'].set([{ id: 'a', name, type: 'image' as const }]);
            component['isInitialLoading'].set(false);
            await fixture.whenStable();
            fixture.detectChanges();
        };

        const hover = (event: 'mouseenter' | 'mouseleave'): void => {
            nameWrap().dispatchEvent(new MouseEvent(event));
            fixture.detectChanges();
        };

        /** Moves the mock clock and re-renders. */
        const tick = (ms: number): void => {
            vi.advanceTimersByTime(ms);
            fixture.detectChanges();
        };

        afterEach(() => vi.useRealTimers());

        /** Shows `name`, then swaps in the mock clock so the hover delay can be stepped through. */
        const showChannelWithClock = async (name: string): Promise<void> => {
            await showChannel(name);
            vi.useFakeTimers();
        };

        it('does not show the tooltip as the pointer passes over', async () => {
            await showChannelWithClock(LONG_NAME);

            hover('mouseenter');
            tick(699);

            expect(tooltip()).toBeNull();
        });

        it('shows the whole name after the pointer rests on it for 700ms', async () => {
            await showChannelWithClock(LONG_NAME);

            hover('mouseenter');
            tick(700);

            expect(tooltip()?.textContent?.trim()).toBe(LONG_NAME);
        });

        it('never shows the tooltip when the pointer leaves before 700ms', async () => {
            await showChannelWithClock(LONG_NAME);

            hover('mouseenter');
            tick(400);
            hover('mouseleave');
            tick(1000);

            expect(tooltip()).toBeNull();
        });

        it('hides the tooltip once the pointer leaves', async () => {
            await showChannelWithClock(LONG_NAME);

            hover('mouseenter');
            tick(700);
            hover('mouseleave');

            expect(tooltip()).toBeNull();
        });

        it('shows no tooltip for a name that fits', async () => {
            await showChannelWithClock('News');

            hover('mouseenter');
            tick(700);

            expect(tooltip()).toBeNull();
        });
    });

    describe('All Genres popover', () => {
        const host = (): HTMLElement => fixture.nativeElement as HTMLElement;
        const byTestId = (id: string): HTMLElement | null =>
            host().querySelector(`[data-testid="${id}"]`);
        const popover = (): HTMLElement | null => byTestId('content-details-genre-popover');

        /** Shows a channel with far more genres than fit, then opens "+N more". */
        const openPopover = async (): Promise<void> => {
            const genres = Array.from({ length: 22 }, (_, index) => ({
                genreId: `g${index}`,
                genreName: `Genre ${index}`,
                bgColor: '#eee',
                textColor: '#111',
            }));
            component['items'].set([{ id: 'a', name: 'A', type: 'image' as const }]);
            component['isInitialLoading'].set(false);
            await fixture.whenStable();
            component['genreDataMap'].set(new Map(genres.map((genre) => [genre.genreId, genre])));
            component['fetchedChannelDetails'].set({
                genreIds: genres.map((genre) => genre.genreId),
            } as unknown as ApiChannel);
            component['isLoadingDetails'].set(false);
            fixture.detectChanges();

            byTestId('content-details-genre-overflow-trigger')?.click();
            fixture.detectChanges();
        };

        it('opens from "+N more"', async () => {
            await openPopover();

            expect(popover()).not.toBeNull();
        });

        it('lays no full-screen layer over the page, so scrolling and hover still work', async () => {
            await openPopover();

            expect(byTestId('content-details-genre-popover-backdrop')).toBeNull();
            const covering = Array.from(host().querySelectorAll<HTMLElement>('*')).filter(
                (element) => {
                    const style = getComputedStyle(element);
                    return style.position === 'fixed' && style.inset === '0px';
                },
            );
            expect(covering).toEqual([]);
        });

        it('keeps the channel name hoverable while open', async () => {
            await openPopover();

            const nameWrap = host().querySelector(
                '.content-details__channel-name-wrap',
            ) as HTMLElement;
            // `elementFromPoint` only answers for points inside the viewport, so bring it into view.
            nameWrap.scrollIntoView({ block: 'center' });
            const { left, top, width, height } = nameWrap.getBoundingClientRect();
            const hit = document.elementFromPoint(left + width / 2, top + height / 2);

            expect(nameWrap.contains(hit)).toBe(true);
        });

        it('stays open when clicking inside it', async () => {
            await openPopover();

            popover()?.click();
            fixture.detectChanges();

            expect(popover()).not.toBeNull();
        });

        it('closes on a click outside it', async () => {
            await openPopover();

            document.body.click();
            fixture.detectChanges();

            expect(popover()).toBeNull();
        });

        it('stays open while the page scrolls, and the page can still scroll', async () => {
            await openPopover();

            const panel = host().querySelector(
                '[data-testid="collection-preview-panel"]',
            ) as HTMLElement;
            panel.dispatchEvent(new Event('scroll'));
            document.dispatchEvent(new Event('scroll'));
            fixture.detectChanges();

            expect(popover()).not.toBeNull();
        });

        it('closes on Escape', async () => {
            await openPopover();

            document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
            fixture.detectChanges();

            expect(popover()).toBeNull();
        });

        it('closes from its close button', async () => {
            await openPopover();

            byTestId('content-details-genre-popover-close')?.click();
            fixture.detectChanges();

            expect(popover()).toBeNull();
        });
    });

    it('should format a runtime in seconds', () => {
        expect(component['formatDuration'](45)).toBe('0:45 secs');
        expect(component['formatDuration'](330)).toBe('5:30 mins');
        expect(component['formatDuration'](5400)).toBe('1:30:00 mins');
        expect(component['formatDuration'](undefined)).toBe('—');
    });

    it('should render the step inside a scrollable body, without the name or position fields', async () => {
        component['items'].set([{ id: 'a', name: 'A', type: 'image' as const }]);
        component['isInitialLoading'].set(false);
        fixture.detectChanges();
        await fixture.whenStable();

        const host: HTMLElement = fixture.nativeElement;
        const body = host.querySelector('[data-testid="collection-preview-body"]');

        expect(host.querySelector('[data-testid="collection-preview-name"]')).toBeNull();
        expect(host.querySelector('[data-testid="collection-preview-position"]')).toBeNull();

        // The step scrolls inside itself (the body when stacked, each pane when split), so it
        // never grows past the page and pushes the footer buttons off-screen.
        expect(getComputedStyle(body as HTMLElement).overflowY).not.toBe('visible');
    });

    it('should render the picked channels as gallery tiles', async () => {
        component['items'].set([{ id: 'a', name: 'A', type: 'image' as const }]);
        component['isInitialLoading'].set(false);
        fixture.detectChanges();
        await fixture.whenStable();

        const host: HTMLElement = fixture.nativeElement;

        expect(host.querySelector('[data-testid="collection-preview-grid"]')).toBeTruthy();
        expect(host.querySelector('app-channel-gallery')).toBeTruthy();
        expect(host.querySelector('ntv-carousel')).toBeNull();
    });

    it('should group the channel grid and the side panel into separate cards', async () => {
        component['items'].set([{ id: 'a', name: 'A', type: 'image' as const }]);
        component['isInitialLoading'].set(false);
        fixture.detectChanges();
        await fixture.whenStable();

        const host: HTMLElement = fixture.nativeElement;
        const channelsGroup = host.querySelector<HTMLElement>(
            '[data-testid="collection-preview-channels-group"]',
        );

        expect(channelsGroup).toBeTruthy();
        expect(
            channelsGroup?.querySelector('[data-testid="collection-preview-head"]'),
        ).toBeTruthy();
        expect(
            channelsGroup?.querySelector('[data-testid="collection-preview-grid"]'),
        ).toBeTruthy();
        const panel = host.querySelector<HTMLElement>('[data-testid="collection-preview-panel"]');

        // Both halves are bordered surfaces sharing one treatment; the exact border width and
        // padding are a design choice, so only the grouping itself is pinned here.
        const channelsStyle = getComputedStyle(channelsGroup as HTMLElement);
        const panelStyle = getComputedStyle(panel as HTMLElement);

        expect(parseFloat(channelsStyle.borderTopWidth)).toBeGreaterThan(0);
        expect(panelStyle.borderTopWidth).toBe(channelsStyle.borderTopWidth);
        expect(panelStyle.padding).toBe(channelsStyle.padding);
    });

    it('should label the details grid with the four channel facts', async () => {
        component['items'].set([{ id: 'a', name: 'A', type: 'image' as const }]);
        component['isInitialLoading'].set(false);
        fixture.detectChanges();
        await fixture.whenStable();

        const host: HTMLElement = fixture.nativeElement;
        const labels = Array.from(host.querySelectorAll('.content-details__meta-label')).map(
            (label) => label.textContent?.trim(),
        );

        expect(labels).toEqual(['Created by', 'Date created', 'Channel Duration', 'Channel Size']);
        expect(
            host.querySelector('.content-details__header .content-details__genre-row'),
        ).toBeTruthy();
    });

    it('should size the genre row from the layout, not from its pills', async () => {
        component['items'].set([{ id: 'a', name: 'A', type: 'image' as const }]);
        component['isInitialLoading'].set(false);
        fixture.detectChanges();
        await fixture.whenStable();

        const row = fixture.nativeElement.querySelector(
            '.content-details__genre-row',
        ) as HTMLElement;
        const style = getComputedStyle(row);

        // A content-sized row feeds its own width back into the ResizeObserver that splits the
        // pills, which oscillates on every frame.
        expect(style.flexShrink).toBe('0');
        expect(style.flexBasis).not.toBe('auto');
    });

    it('should play the selected channel rotation in the side panel', async () => {
        component['items'].set([
            { id: 'a', name: 'A', type: 'image' as const },
            { id: 'b', name: 'B', type: 'image' as const },
        ]);
        component['isInitialLoading'].set(false);
        component['fetchedChannelDetails'].set({
            channelId: 'a',
            channelName: 'A',
            contents: [
                {
                    content: { contentId: '2', url: 'b.jpg', fileType: 'image/jpeg' },
                    channelMeta: { sequenceOrder: 2, duration: 7 },
                },
                {
                    content: { contentId: '1', url: 'a.mp4', fileType: 'video/mp4' },
                    channelMeta: { sequenceOrder: 1, duration: 30 },
                },
            ],
        } as ApiChannel);
        fixture.detectChanges();
        await fixture.whenStable();

        const host: HTMLElement = fixture.nativeElement;

        // Sequence order wins over payload order, so the video is step one.
        const video = host.querySelector('[data-testid="collection-preview-video"]');
        expect(video?.getAttribute('src')).toBe('a.mp4');
        expect(component['isStepBuffering']()).toBe(true);

        component['onStepReady']();
        fixture.detectChanges();
        expect(component['isStepBuffering']()).toBe(false);

        // The video playing out hands over to the still.
        component['onStepEnded']();
        fixture.detectChanges();
        await fixture.whenStable();

        const image = host.querySelector('[data-testid="collection-preview-img"]');
        expect(image?.getAttribute('src')).toBe('b.jpg');
    });

    it('should restart the rotation when another channel is selected', async () => {
        component['items'].set([{ id: 'a', name: 'A', type: 'image' as const }]);
        component['isInitialLoading'].set(false);
        component['fetchedChannelDetails'].set({
            channelId: 'a',
            channelName: 'A',
            contents: [
                { content: { contentId: '1', url: 'a.mp4', fileType: 'video/mp4' } },
                { content: { contentId: '2', url: 'b.mp4', fileType: 'video/mp4' } },
            ],
        } as ApiChannel);
        fixture.detectChanges();
        await fixture.whenStable();

        component['onStepEnded']();
        fixture.detectChanges();
        expect(component['stepIndex']()).toBe(1);

        component['fetchedChannelDetails'].set({
            channelId: 'b',
            channelName: 'B',
            contents: [{ content: { contentId: '9', url: 'c.mp4', fileType: 'video/mp4' } }],
        } as ApiChannel);
        fixture.detectChanges();
        await fixture.whenStable();

        expect(component['stepIndex']()).toBe(0);
        expect(component['currentStep']()?.url).toBe('c.mp4');
    });

    it('should follow the grid selection onto the clicked channel', () => {
        const first = { id: 'a', name: 'A', type: 'image' as const };
        const second = { id: 'b', name: 'B', type: 'image' as const };
        component['items'].set([first, second]);
        fixture.componentRef.setInput('isActive', true);

        // A selectable pantry tile reports a click as a selection, never as `itemClick`, so the
        // panel has to follow `selectionChange` or it never moves off the first channel.
        component['onTileSelected']({
            selectedItems: [second],
            item: second,
            selected: true,
            event: new MouseEvent('click'),
        });

        expect(
            (
                component['selectedItem']() as {
                    id?: string;
                } | null
            )?.id,
        ).toBe('b');
        expect(component['activeIds']()).toEqual(['b']);
    });

    it('[NTV-407 AC4.3] highlights one channel by default as the active preview selection', async () => {
        component['items'].set([
            { id: 'a', name: 'A', type: 'image' as const },
            { id: 'b', name: 'B', type: 'image' as const },
            { id: 'c', name: 'C', type: 'image' as const },
        ]);
        component['isInitialLoading'].set(false);
        fixture.detectChanges();
        await fixture.whenStable();

        // Nothing has been clicked, so the highlight comes from the leading tile alone.
        expect(component['selectedItem']()).toBeNull();
        expect(component['activeIds'](), 'exactly one tile starts highlighted').toEqual(['a']);

        const gallery = fixture.debugElement.query(By.directive(ChannelGalleryComponent))
            .componentInstance as ChannelGalleryComponent;
        expect(gallery.selectedIds()).toEqual(['a']);
    });

    it('should link the details card to the channel page', async () => {
        component['items'].set([{ id: 'a', name: 'A', type: 'image' as const }]);
        component['isInitialLoading'].set(false);
        component['fetchedChannelDetails'].set({ channelId: 'chan-42', channelName: 'A' });
        fixture.detectChanges();
        await fixture.whenStable();

        const link = fixture.nativeElement.querySelector(
            '[data-testid="content-details-link"]',
        ) as HTMLAnchorElement;

        expect(link).toBeTruthy();
        expect(link.getAttribute('href')).toBe('/channels/chan-42');
        expect(link.getAttribute('target')).toBe('_blank');
    });

    it('should let the channel link navigate while still swallowing other anchors', () => {
        // Built detached and never dispatched: a real click on an anchor navigates the karma
        // runner and takes the whole suite down with it.
        const clickOn = (element: HTMLElement) => {
            const preventDefault = vi.fn().mockName('preventDefault');
            component['onBodyClick']({ target: element, preventDefault } as unknown as MouseEvent);
            return preventDefault;
        };

        const channelLink = document.createElement('a');
        channelLink.setAttribute('href', '/channels/chan-42');
        channelLink.setAttribute('data-channel-link', '');
        expect(clickOn(channelLink)).not.toHaveBeenCalled();

        const strayLink = document.createElement('a');
        strayLink.setAttribute('href', '/somewhere');
        expect(clickOn(strayLink)).toHaveBeenCalled();
    });

    it('should not ring the active tile in the preview grid', async () => {
        component['items'].set([{ id: 'a', name: 'A', type: 'image' as const }]);
        component['isInitialLoading'].set(false);
        fixture.detectChanges();
        await fixture.whenStable();
        await new Promise((resolve) => setTimeout(resolve, 400));
        fixture.detectChanges();

        const tile = fixture.nativeElement.querySelector('.thumbnail-item') as HTMLElement;

        // Selection here means "showing in the side panel", not "picked", so it carries no ring.
        expect(getComputedStyle(tile).borderWidth).toBe('0px');
    });

    it('should total the byte size of every content in the channel', () => {
        component['fetchedChannelDetails'].set({
            channelId: 'a',
            channelName: 'A',
            contents: [
                { content: { contentId: '1', fileSize: '1000' } },
                { content: { contentId: '2', fileSize: 500 } },
                { content: { contentId: '3' } },
            ],
        } as ApiChannel);

        expect(component['getChannelSizeBytes']()).toBe(1500);
    });

    describe('reorder buttons', () => {
        const host = (): HTMLElement => fixture.nativeElement as HTMLElement;
        /** The `ntv-button` host with that test id. */
        const button = (id: string): HTMLElement | null =>
            host().querySelector<HTMLElement>(`ntv-button[data-testid="${id}"]`);
        /** Clicks the native button inside an `ntv-button`, the way a user does. */
        const click = (id: string): void => {
            button(id)!.querySelector('button')!.click();
            fixture.detectChanges();
        };
        const tiles = [
            { id: 'a', name: 'A', type: 'image' as const },
            { id: 'b', name: 'B', type: 'image' as const },
        ];

        beforeEach(() => {
            component['items'].set(tiles);
            component['isInitialLoading'].set(false);
            fixture.detectChanges();
        });

        it('offers Reorder Channels, and nothing else, until it is clicked', () => {
            expect(button('collection-preview-reorder')!.textContent).toContain('Reorder Channels');
            expect(button('collection-preview-save-order')).toBeNull();
            expect(button('collection-preview-cancel-reorder')).toBeNull();
            expect(component.isDraggable()).toBe(false);
        });

        it('keeps the gallery draggable all the time and only locks it outside reorder mode', () => {
            const gallery = (): ChannelGalleryComponent =>
                fixture.debugElement.query(By.directive(ChannelGalleryComponent))
                    .componentInstance as ChannelGalleryComponent;

            expect(
                gallery().draggable(),
                'markup is stable, so toggling cannot re-create tiles',
            ).toBe(true);
            expect(gallery().dragLocked()).toBe(true);
            expect(gallery().isReordering()).toBe(false);

            click('collection-preview-reorder');

            expect(gallery().draggable()).toBe(true);
            expect(gallery().dragLocked()).toBe(false);
            expect(gallery().isReordering()).toBe(true);

            click('collection-preview-cancel-reorder');

            expect(gallery().draggable()).toBe(true);
            expect(gallery().dragLocked()).toBe(true);
        });

        it('[NTV-407 AC4.2] lets a tile be dragged only after Reorder is clicked', () => {
            const galleryHost = (): HTMLElement =>
                fixture.debugElement.query(By.directive(ChannelGalleryComponent))
                    .nativeElement as HTMLElement;

            /** Presses one of pantry's drag wrappers and reports whether the drag may start. */
            const tilePressStartsDrag = (): boolean => {
                const wrapper = document.createElement('div');
                const tile = document.createElement('div');
                tile.className = 'thumbnail-gallery__grid-item';
                wrapper.appendChild(tile);
                galleryHost().appendChild(wrapper);

                let started = false;
                wrapper.addEventListener('mousedown', () => (started = true));
                tile.dispatchEvent(new Event('mousedown', { bubbles: true }));
                wrapper.remove();

                return started;
            };

            expect(tilePressStartsDrag(), 'tiles are fixed until Reorder is clicked').toBe(false);

            click('collection-preview-reorder');
            expect(tilePressStartsDrag(), 'reorder mode hands the tiles over').toBe(true);

            click('collection-preview-cancel-reorder');
            expect(tilePressStartsDrag(), 'leaving reorder mode fixes them again').toBe(false);
        });

        it('hides the buttons when there is nothing to reorder', () => {
            component['items'].set([tiles[0]]);
            fixture.detectChanges();

            expect(button('collection-preview-reorder')).toBeNull();
        });

        it('makes the tiles draggable and swaps in Save Order and Cancel on Reorder', () => {
            click('collection-preview-reorder');

            expect(component.isDraggable()).toBe(true);
            expect(button('collection-preview-reorder')).toBeNull();
            expect(button('collection-preview-save-order')).not.toBeNull();
            expect(button('collection-preview-cancel-reorder')).not.toBeNull();
        });

        it('keeps Save Order off until a tile has moved', () => {
            click('collection-preview-reorder');

            expect(component.hasOrderChanged()).toBe(false);
            expect(
                button('collection-preview-save-order')!.querySelector('button')!.disabled,
                'nothing moved yet',
            ).toBe(true);

            component['onItemsReorder']([tiles[1], tiles[0]]);
            fixture.detectChanges();

            expect(component.hasOrderChanged()).toBe(true);
            expect(
                button('collection-preview-save-order')!.querySelector('button')!.disabled,
                'a tile moved',
            ).toBe(false);
        });

        it('turns Save Order off again when the tiles are put back where they were', () => {
            click('collection-preview-reorder');
            component['onItemsReorder']([tiles[1], tiles[0]]);
            component['onItemsReorder']([tiles[0], tiles[1]]);
            fixture.detectChanges();

            expect(component.hasOrderChanged()).toBe(false);
            expect(button('collection-preview-save-order')!.querySelector('button')!.disabled).toBe(
                true,
            );
        });

        it('commits the new order to the draft on Save Order', () => {
            const stateService = TestBed.inject(CollectionCreationStateService);
            stateService.updateSelectChannels({
                selectedIds: ['a', 'b'],
                selectedChannels: tiles as never,
            });
            click('collection-preview-reorder');
            component['onItemsReorder']([tiles[1], tiles[0]]);
            fixture.detectChanges();

            click('collection-preview-save-order');

            expect(stateService.selectChannels().selectedIds).toEqual(['b', 'a']);
            expect(component.isDraggable()).toBe(false);
            expect(button('collection-preview-reorder')).not.toBeNull();
        });

        it('puts the order back on Cancel', () => {
            click('collection-preview-reorder');
            component['onItemsReorder']([tiles[1], tiles[0]]);

            click('collection-preview-cancel-reorder');

            expect(component['items']().map((item) => item.id)).toEqual(['a', 'b']);
            expect(component.isDraggable()).toBe(false);
            expect(button('collection-preview-reorder')).not.toBeNull();
        });
    });

    it('should restore the previous order when a reorder is cancelled', () => {
        const original = [
            { id: 'a', name: 'A', type: 'image' as const },
            { id: 'b', name: 'B', type: 'image' as const },
        ];
        component['items'].set(original);

        component.toggleReorder();
        expect(component.isDraggable()).toBe(true);

        component['items'].set([original[1], original[0]]);
        component.cancelReorder();

        expect(component.isDraggable()).toBe(false);
        expect(component['items']().map((item) => item.id)).toEqual(['a', 'b']);
    });
    describe('channel details loading', () => {
        let httpMock: HttpTestingController;
        let stateService: CollectionCreationStateService;

        const channelOf = (id: string, channelDuration: number, createdBy = ''): ApiChannel =>
            ({
                channelId: id,
                channelName: `Channel ${id}`,
                channelDuration,
                createdBy,
                genreIds: [],
            }) as unknown as ApiChannel;
        const tile = (id: string) => ({ id, name: `Channel ${id}`, type: 'image' as const });
        const openStep = (ids: string[]): void => {
            const selectedChannels = ids.map(tile);
            stateService.updateSelectChannels({
                selectedIds: ids,
                selectedChannels,
                cachedChannelItems: selectedChannels,
            } as Parameters<CollectionCreationStateService['updateSelectChannels']>[0]);
            fixture.componentRef.setInput('isActive', true);
            fixture.detectChanges();
        };
        const clickTile = (id: string): void => {
            component['onTileSelected']({
                selectedItems: [tile(id)],
                item: tile(id),
                selected: true,
                event: new MouseEvent('click'),
            });
            fixture.detectChanges();
        };

        beforeEach(() => {
            httpMock = TestBed.inject(HttpTestingController);
            stateService = TestBed.inject(CollectionCreationStateService);
        });

        it('loads only the leading channel when the step opens', () => {
            openStep(['a', 'b', 'c']);

            httpMock.expectOne('/api/channels/a').flush({ data: channelOf('a', 60) });
            httpMock.expectNone('/api/channels/b');
            httpMock.expectNone('/api/channels/c');
        });

        it('loads a channel when it is clicked, then serves it from the cache', () => {
            openStep(['a', 'b']);
            httpMock.expectOne('/api/channels/a').flush({ data: channelOf('a', 60) });

            clickTile('b');
            httpMock.expectOne('/api/channels/b').flush({ data: channelOf('b', 90) });

            clickTile('a');
            clickTile('b');
            httpMock.expectNone('/api/channels/a');
            httpMock.expectNone('/api/channels/b');
        });

        it('writes the loaded channel duration onto its tile', () => {
            openStep(['a']);
            httpMock.expectOne('/api/channels/a').flush({ data: channelOf('a', 75) });

            const saved = stateService
                .selectChannels()
                .selectedChannels.find((item) => String(item.id) === 'a');
            expect(saved?.duration).toBe('75');
        });

        it('shows a loading state on the creator name until it resolves', () => {
            openStep(['a']);
            httpMock.expectOne('/api/channels/a').flush({ data: channelOf('a', 60, 'user-1') });
            fixture.detectChanges();

            expect(component['isLoadingCreatorName']()).toBe(true);
            expect(component['channelCreatedByName']()).toBe('');

            httpMock
                .expectOne((req) => req.url.endsWith('user-1'))
                .flush({ data: { firstName: 'Ada', lastName: 'Lovelace' } });
            fixture.detectChanges();

            expect(component['isLoadingCreatorName']()).toBe(false);
            expect(component['channelCreatedByName']()).toBe('Ada Lovelace');
        });
    });
    describe('NTV-407 preview details', () => {
        let httpMock: HttpTestingController;
        let stateService: CollectionCreationStateService;

        const channelOf = (
            id: string,
            overrides: Partial<Record<string, unknown>> = {},
        ): ApiChannel =>
            ({
                channelId: id,
                channelName: `Channel ${id}`,
                channelDuration: 60,
                createdBy: '',
                genreIds: [],
                ...overrides,
            }) as unknown as ApiChannel;
        const tile = (id: string) => ({ id, name: `Channel ${id}`, type: 'image' as const });
        const openStep = (ids: string[], isActive = true): void => {
            const selectedChannels = ids.map(tile);
            stateService.updateSelectChannels({
                selectedIds: ids,
                selectedChannels,
                cachedChannelItems: selectedChannels,
            } as Parameters<CollectionCreationStateService['updateSelectChannels']>[0]);
            fixture.componentRef.setInput('isActive', isActive);
            fixture.detectChanges();
        };
        const clickTile = (id: string): void => {
            component['onTileSelected']({
                selectedItems: [tile(id)],
                item: tile(id),
                selected: true,
                event: new MouseEvent('click'),
            });
            fixture.detectChanges();
        };
        const flushChannel = (id: string, overrides: Partial<Record<string, unknown>> = {}) => {
            httpMock.expectOne(`/api/channels/${id}`).flush({ data: channelOf(id, overrides) });
            fixture.detectChanges();
        };
        const userRequests = (userId: string) =>
            httpMock.match((req) => req.url.endsWith(`/api/users/${userId}`));
        const savedTile = (id: string) =>
            stateService.selectChannels().selectedChannels.find((item) => String(item.id) === id);
        const createdByValue = (): HTMLElement | null =>
            (fixture.nativeElement as HTMLElement)
                .querySelector('[data-testid="content-details-meta-item"]')
                ?.querySelector('.content-details__meta-value') ?? null;

        beforeEach(() => {
            httpMock = TestBed.inject(HttpTestingController);
            stateService = TestBed.inject(CollectionCreationStateService);
        });

        it('[NTV-407 AC4.1] writes fetched duration onto the leading tile in draft state', () => {
            openStep(['a', 'b']);
            flushChannel('a', { channelDuration: 120 });

            expect(savedTile('a')?.duration).toBe('120');
            expect(savedTile('a')?.metadata?.['channelDuration']).toBe(120);
            expect(
                stateService
                    .selectChannels()
                    .cachedChannelItems.find((item) => String(item.id) === 'a')?.duration,
            ).toBe('120');
        });

        it('[NTV-407 AC4.3] selects the leading channel and loads only its details on open', () => {
            openStep(['a', 'b', 'c']);

            expect(String(component['selectedItem']()?.id)).toBe('a');
            flushChannel('a');
            httpMock.expectNone('/api/channels/b');
            httpMock.expectNone('/api/channels/c');
            expect(component['fetchedChannelDetails']()?.channelId).toBe('a');
        });

        it('[NTV-407 AC4.4] clicking another tile makes it active and loads its details', () => {
            openStep(['a', 'b']);
            flushChannel('a');

            clickTile('b');
            flushChannel('b');

            expect(String(component['selectedItem']()?.id)).toBe('b');
            expect(component['fetchedChannelDetails']()?.channelId).toBe('b');
        });

        it('[NTV-407 AC4.5] hides "Created by" value while creator resolves, then shows full name', () => {
            openStep(['a']);
            flushChannel('a', { createdBy: 'user-1' });

            expect(component['isLoadingCreatorName']()).toBe(true);
            expect(createdByValue()).toBeNull();

            userRequests('user-1')[0].flush({ data: { firstName: 'Ada', lastName: 'Lovelace' } });
            fixture.detectChanges();

            expect(createdByValue()?.textContent?.trim()).toBe('Ada Lovelace');
        });

        it('[NTV-407 E1] shows "—" and sends no user request when createdBy is empty', () => {
            openStep(['a']);
            flushChannel('a', { createdBy: '   ' });

            httpMock.expectNone((req) => req.url.includes('/api/users/'));
            expect(component['isLoadingCreatorName']()).toBe(false);
            expect(createdByValue()?.textContent?.trim()).toBe('—');
        });

        it('[NTV-407 E2] uses a createdBy with whitespace as the name without a user request', () => {
            openStep(['a']);
            flushChannel('a', { createdBy: 'Grace Hopper' });

            httpMock.expectNone((req) => req.url.includes('/api/users/'));
            expect(component['isLoadingCreatorName']()).toBe(false);
            expect(component['channelCreatedByName']()).toBe('Grace Hopper');
        });

        it('[NTV-407 E3] reuses a cached creator name instead of requesting it again', () => {
            openStep(['a', 'b']);
            flushChannel('a', { createdBy: 'user-1' });
            userRequests('user-1')[0].flush({ data: { firstName: 'Ada', lastName: 'Lovelace' } });

            clickTile('b');
            flushChannel('b', { createdBy: 'user-1' });

            expect(userRequests('user-1').length).toBe(0);
            expect(component['isLoadingCreatorName']()).toBe(false);
            expect(component['channelCreatedByName']()).toBe('Ada Lovelace');
        });

        it('[NTV-407 E4] shows "—" when the creator lookup fails', () => {
            openStep(['a']);
            flushChannel('a', { createdBy: 'user-1' });

            userRequests('user-1')[0].flush('boom', { status: 500, statusText: 'Server Error' });
            fixture.detectChanges();

            expect(component['isLoadingCreatorName']()).toBe(false);
            expect(createdByValue()?.textContent?.trim()).toBe('—');
        });

        it('[NTV-407 E5] ignores a creator name that resolves after another channel was picked', () => {
            openStep(['a', 'b']);
            flushChannel('a', { createdBy: 'user-1' });
            const staleRequest = userRequests('user-1')[0];

            clickTile('b');
            flushChannel('b', { createdBy: 'user-2' });

            staleRequest.flush({ data: { firstName: 'Old', lastName: 'Creator' } });
            fixture.detectChanges();

            expect(component['channelCreatedByName']()).not.toBe('Old Creator');
            expect(component['isLoadingCreatorName']()).toBe(true);
        });

        it('[NTV-407 E6] leaves the draft untouched when the channel has no duration', () => {
            openStep(['a']);
            flushChannel('a', { channelDuration: null });

            expect(savedTile('a')?.duration).toBeUndefined();
            expect(savedTile('a')?.metadata?.['channelDuration']).toBeUndefined();
        });

        it('[NTV-407 E7] falls back to totalContent, then contents length, for the content count', () => {
            openStep(['a', 'b']);
            flushChannel('a', { totalContent: 4 });

            clickTile('b');
            flushChannel('b', { contents: [{}, {}, {}] });

            expect(savedTile('a')?.metadata?.['totalContents']).toBe(4);
            expect(savedTile('b')?.metadata?.['totalContents']).toBe(3);
        });

        it('[NTV-407 E8] clears the details and stops loading when the channel fetch fails', () => {
            openStep(['a']);

            httpMock
                .expectOne('/api/channels/a')
                .flush('boom', { status: 500, statusText: 'Server Error' });
            fixture.detectChanges();

            expect(component['isLoadingDetails']()).toBe(false);
            expect(component['fetchedChannelDetails']()).toBeNull();
        });

        it('[NTV-407 E9] sends no channel request while the step is inactive', () => {
            openStep(['a', 'b'], false);

            httpMock.expectNone((req) => req.url.includes('/api/channels/'));
            expect(component['items']().length).toBe(2);
        });

        it('[NTV-407 E10] stops the initial loading state as soon as the step opens', () => {
            openStep(['a', 'b']);

            expect(component['isInitialLoading']()).toBe(false);
            httpMock.expectOne('/api/channels/a');
        });
    });
});
