import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';

import { CollectionCreationStateService } from '@core';

import { CollectionInformationComponent } from './collection-information.component';

describe('CollectionInformationComponent', () => {
    let component: CollectionInformationComponent;
    let fixture: ComponentFixture<CollectionInformationComponent>;

    beforeEach(async () => {
        await TestBed.configureTestingModule({
            imports: [CollectionInformationComponent],
            providers: [provideHttpClient(), provideHttpClientTesting()],
        }).compileComponents();

        fixture = TestBed.createComponent(CollectionInformationComponent);
        component = fixture.componentInstance;
        await fixture.whenStable();
    });

    it('should create', () => {
        expect(component).toBeTruthy();
    });

    it('should not let a thumbnail be dragged', () => {
        const container = (fixture.nativeElement as HTMLElement).querySelector(
            '[data-testid="gallery-container"]',
        ) as HTMLElement;
        const drag = new DragEvent('dragstart', { bubbles: true, cancelable: true });

        container.dispatchEvent(drag);

        expect(drag.defaultPrevented).toBe(true);
    });

    describe('loading pages', () => {
        let httpMock: HttpTestingController;

        /** `count` channel rows, numbered from `start`. */
        const channelRows = (count: number, start: number) =>
            Array.from({ length: count }, (_, i) => ({
                channelId: `channel-${start + i}`,
                channelName: `Channel ${start + i}`,
            }));

        /** Answers the pending request for `page` with its slice of a `total`-channel list. */
        const flushPage = (page: number, total: number): void => {
            const start = (page - 1) * 56;
            const count = Math.max(0, Math.min(56, total - start));
            httpMock
                .expectOne(
                    (request) =>
                        request.url.includes('/api/channels') &&
                        request.params.get('page') === String(page),
                )
                .flush({
                    data: channelRows(count, start + 1),
                    meta: {
                        pagination: { totalCount: total, hasNextPage: start + count < total, page },
                    },
                });
        };

        /** Requests for a channels page still waiting on an answer. */
        const pendingPages = () =>
            httpMock.match((request) => request.url.includes('/api/channels'));

        const shown = (): number => component['channelItems']().length;

        beforeEach(() => {
            httpMock = TestBed.inject(HttpTestingController);
            httpMock
                .match((request) => request.url.includes('/api/genres'))
                .forEach((request) => request.flush({ data: [] }));
        });

        it('leaves "See More" up while more than a row is left', () => {
            flushPage(1, 113);

            expect(shown()).toBe(56);
            expect(component['hasMore']()).toBe(true);
            expect(pendingPages().length).toBe(0);
        });

        it('folds a last row of one channel into the "See More" batch', () => {
            flushPage(1, 113);
            component.loadMoreChannels();
            flushPage(2, 113);

            // Not shown yet: the leftover channel is still on its way, in the same batch.
            expect(shown()).toBe(56);
            flushPage(3, 113);

            expect(shown()).toBe(113);
            expect(component['hasMore']()).toBe(false);
            expect(component['isLoadingMore']()).toBe(false);
        });

        it('folds in a full last row of 8', () => {
            flushPage(1, 120);
            component.loadMoreChannels();
            flushPage(2, 120);
            flushPage(3, 120);

            expect(shown()).toBe(120);
            expect(component['hasMore']()).toBe(false);
        });

        it('leaves "See More" up when 9 would be left — more than a row', () => {
            flushPage(1, 121);
            component.loadMoreChannels();
            flushPage(2, 121);

            expect(shown()).toBe(112);
            expect(component['hasMore']()).toBe(true);
            expect(pendingPages().length).toBe(0);
        });

        it('folds the last row into the first load too', () => {
            flushPage(1, 60);
            flushPage(2, 60);

            expect(shown()).toBe(60);
            expect(component['hasMore']()).toBe(false);
        });

        it('still shows the batch, with "See More" up, if the last row fails to load', () => {
            flushPage(1, 113);
            component.loadMoreChannels();
            flushPage(2, 113);
            httpMock
                .expectOne((request) => request.params.get('page') === '3')
                .flush('error', { status: 500, statusText: 'Server Error' });

            expect(shown()).toBe(112);
            expect(component['hasMore']()).toBe(true);
        });
    });

    it('should reject a search shorter than three characters', () => {
        component['collectionForm'].get('search')?.setValue('ab');
        component.onSearchButtonClick();

        expect(component['searchErrorMessage']()).toBe('Input at least 3 characters');
    });

    it('should mark picked channels with a single red line', async () => {
        const httpMock = TestBed.inject(HttpTestingController);
        httpMock
            .match((request) => request.url.includes('/api/genres'))
            .forEach((request) => request.flush({ data: [] }));
        httpMock
            .match((request) => request.url.includes('/api/channels'))
            .forEach((request) =>
                request.flush({
                    data: [
                        { channelId: 'a', channelName: 'A' },
                        { channelId: 'b', channelName: 'B' },
                    ],
                    meta: { pagination: { totalCount: 2, hasNextPage: false, page: 1 } },
                }),
            );

        await fixture.whenStable();
        const host = fixture.nativeElement as HTMLElement;

        // Pick the channel the way a user does.
        host.querySelector<HTMLElement>('.thumbnail-item')?.click();
        await fixture.whenStable();
        await new Promise((resolve) => setTimeout(resolve, 400));
        fixture.detectChanges();

        expect(component['selectedCount'](), 'channels picked').toBe(1);
        const selected = host.querySelector<HTMLElement>('.thumbnail-item--selected');

        // Pantry draws the line as an inset `::after`; no ring or outline is added on top, so the
        // tile shows one border, the same as a picked content in Create Channel.
        expect(selected).toBeTruthy();
        const line = getComputedStyle(selected as HTMLElement, '::after');
        expect(line.borderTopWidth).toBe('1px');
        expect(line.borderTopColor).toBe('rgb(209, 3, 52)');
        expect(getComputedStyle(selected as HTMLElement).boxShadow).not.toContain(
            'rgb(209, 3, 52)',
        );
    });

    describe('Selected Channel list', () => {
        let state: CollectionCreationStateService;

        const host = (): HTMLElement => fixture.nativeElement as HTMLElement;
        const rows = (): HTMLElement[] =>
            Array.from(host().querySelectorAll<HTMLElement>('[data-testid="selected-channel"]'));
        const channels = [
            {
                id: 'a',
                name: 'Alpha',
                type: 'image' as const,
                totalMins: '4:27 mins',
                metadata: { totalContents: 4 },
            },
            { id: 'b', name: 'Bravo', type: 'image' as const, metadata: { totalContents: 1 } },
        ];

        beforeEach(() => {
            state = TestBed.inject(CollectionCreationStateService);
        });

        afterEach(() => state.resetAllStates());

        it('renders the Collection Name field in the details panel', () => {
            fixture.detectChanges();

            expect(component.nameField()).toBeDefined();
            expect(
                host().querySelector(
                    '[data-testid="collection-information-details"] [data-testid="collection-preview-name"]',
                ),
            ).not.toBeNull();
        });

        it('renders a row for each selected channel from the draft', () => {
            state.updateSelectChannels({
                selectedIds: ['a', 'b'],
                selectedChannels: channels as never,
            });
            fixture.detectChanges();

            const textOf = (row: HTMLElement, selector: string): string =>
                row.querySelector(selector)?.textContent?.trim() ?? '';

            expect(rows().map((row) => textOf(row, '.selected-channel__name'))).toEqual([
                'Alpha',
                'Bravo',
            ]);
            expect(rows().map((row) => textOf(row, '.selected-channel__meta'))).toEqual([
                '4:27 mins · 4 Contents',
                '1 Content',
            ]);
            expect(
                host().querySelector('[data-testid="collection-information-selected-empty"]'),
            ).toBeNull();
            expect(
                host().querySelector('[data-testid="collection-information-selected"]')
                    ?.textContent,
            ).toContain('(2)');
        });

        it('takes a channel out of the draft when its remove button is clicked', () => {
            state.updateSelectChannels({
                selectedIds: ['a', 'b'],
                selectedChannels: channels as never,
            });
            fixture.detectChanges();

            rows()[0]
                .querySelector<HTMLElement>('[data-testid="selected-channel-remove"]')
                ?.click();
            fixture.detectChanges();

            expect(state.selectChannels().selectedIds).toEqual(['b']);
            expect(state.selectChannels().selectedChannels.map((channel) => channel.id)).toEqual([
                'b',
            ]);
            expect(rows().length).toBe(1);
        });

        it('shows the empty state when no channel is selected', () => {
            fixture.detectChanges();

            expect(rows().length).toBe(0);
            expect(
                host().querySelector('[data-testid="collection-information-selected-empty"]')
                    ?.textContent,
            ).toContain('No channels selected yet');
        });
    });

    describe('search', () => {
        let httpMock: HttpTestingController;

        const host = (): HTMLElement => fixture.nativeElement as HTMLElement;
        const CHANNELS = ['Alpha', 'Bravo', 'Charlie'];

        /** Names of the selected tiles; a tile's name element also holds its runtime, so match. */
        const selectedNames = (): string[] =>
            Array.from(host().querySelectorAll('.thumbnail-item--selected')).map(
                (tile) => CHANNELS.find((name) => (tile.textContent ?? '').includes(name)) ?? '',
            );
        const tile = (name: string): HTMLElement =>
            Array.from(host().querySelectorAll<HTMLElement>('.thumbnail-item')).find((item) =>
                (item.textContent ?? '').includes(name),
            ) as HTMLElement;

        /** Answers the pending channels request with the given channels. */
        const answerChannels = (names: string[]): void =>
            httpMock
                .match((request) => request.url.includes('/api/channels'))
                .forEach((request) =>
                    request.flush({
                        data: names.map((name) => ({ channelId: name, channelName: name })),
                        meta: {
                            pagination: { totalCount: names.length, hasNextPage: false, page: 1 },
                        },
                    }),
                );

        /** Lets the gallery settle after a click, a search or a reload. */
        const settle = async (): Promise<void> => {
            await fixture.whenStable();
            await new Promise((resolve) => setTimeout(resolve, 400));
            fixture.detectChanges();
        };

        /** Runs a search for `query` (empty restores the full list), answered with `results`. */
        const search = async (query: string, results: string[]): Promise<void> => {
            // Straight to the lookup, skipping the field's 500ms typing debounce.
            component['collectionForm'].get('search')?.setValue(query);
            component.onSearchButtonClick();
            await settle();
            answerChannels(results);
            await settle();
        };

        beforeEach(async () => {
            httpMock = TestBed.inject(HttpTestingController);
            httpMock
                .match((request) => request.url.includes('/api/genres'))
                .forEach((request) => request.flush({ data: [] }));
            answerChannels(CHANNELS);
            await settle();
        });

        it('keeps earlier picks selected once the search is cleared', async () => {
            tile('Alpha').click();
            tile('Bravo').click();
            await settle();

            await search('Cha', ['Charlie']);
            await search('', CHANNELS);

            expect(selectedNames()).toEqual(['Alpha', 'Bravo']);
            expect(component['selectedChannelIds']()).toEqual(['Alpha', 'Bravo']);
        });

        it('keeps earlier picks when another channel is picked from the search results', async () => {
            tile('Alpha').click();
            await settle();

            await search('Cha', ['Charlie']);
            tile('Charlie').click();
            await settle();
            await search('', CHANNELS);

            expect(selectedNames()).toEqual(['Alpha', 'Charlie']);
            expect(component['selectedChannelIds']()).toEqual(['Alpha', 'Charlie']);
        });

        it('keeps a picked channel selected while it shows in the search results', async () => {
            tile('Charlie').click();
            await settle();

            await search('Cha', ['Charlie']);

            expect(selectedNames()).toEqual(['Charlie']);
        });

        it('keeps earlier picks after clicking another tile once the search is cleared', async () => {
            tile('Alpha').click();
            await settle();

            await search('Cha', ['Charlie']);
            await search('', CHANNELS);
            tile('Bravo').click();
            await settle();

            expect(component['selectedChannelIds']()).toEqual(['Alpha', 'Bravo']);
        });
    });
});
