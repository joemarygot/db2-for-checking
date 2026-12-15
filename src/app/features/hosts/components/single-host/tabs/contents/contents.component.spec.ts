import { provideZonelessChangeDetection } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { combineLatest, map, Observable } from 'rxjs';

import {
    ChannelApiContent,
    HostContentsStreamConfig,
    HostsService,
    PaginatedResponse,
} from '@core';

import { ContentsComponent } from './contents.component';

/** Resolves after the given number of milliseconds, to let effects and streams flush. */
const sleep = (ms: number): Promise<void> => new Promise((resolve) => setTimeout(resolve, ms));

/** Builds `count` content records starting at `offset`. */
function buildContents(count: number, offset = 0): ChannelApiContent[] {
    return Array.from({ length: count }, (_, i) => {
        const n = offset + i;
        const isVideo = n % 2 === 1;
        return {
            contentId: `content-${n}`,
            title: `Content ${n}`,
            fileName: `content-${n}.${isVideo ? 'mp4' : 'png'}`,
            fileType: isVideo ? 'video/mp4' : 'image/png',
            fileSize: 1024,
            url: `https://cdn.example.com/content-${n}`,
            thumbnail: `https://cdn.example.com/thumb-${n}.png`,
            isConverted: true,
            createdAt: '2026-10-01T00:00:00Z',
        };
    });
}

describe('ContentsComponent', () => {
    let component: ContentsComponent;
    let fixture: ComponentFixture<ContentsComponent>;
    let requests: { hostId: string; search: string; mediaType: string | null; page: number }[];

    beforeEach(async () => {
        requests = [];
        const service = {
            getHostContentsStream: vi.fn(
                (
                    config: HostContentsStreamConfig,
                ): Observable<PaginatedResponse<ChannelApiContent>> =>
                    combineLatest([
                        config.hostId$,
                        config.searchTerm$,
                        config.mediaType$,
                        config.page$,
                    ]).pipe(
                        map(([hostId, search, mediaType, page]) => {
                            requests.push({ hostId, search, mediaType, page });
                            return {
                                data: buildContents(page === 1 ? 20 : 5, (page - 1) * 20),
                                total: 25,
                                page,
                                pageSize: 20,
                            };
                        }),
                    ),
            ),
        } as unknown as HostsService;

        await TestBed.configureTestingModule({
            imports: [ContentsComponent],
            providers: [
                provideZonelessChangeDetection(),
                { provide: HostsService, useValue: service },
                provideRouter([]),
            ],
        }).compileComponents();

        fixture = TestBed.createComponent(ContentsComponent);
        component = fixture.componentInstance;
        fixture.componentRef.setInput('hostId', 'host-1');
        fixture.detectChanges();
        await sleep(0);
        fixture.detectChanges();
    });

    it('loads the host contents as tiles with thumbnail, type and file name', () => {
        const [first, second] = component.contents();

        expect(requests.at(-1)).toEqual({ hostId: 'host-1', search: '', mediaType: null, page: 1 });
        expect(fixture.nativeElement.querySelectorAll('[data-testid="contents-tile"]').length).toBe(
            20,
        );
        expect(first).toMatchObject({
            id: 'content-0',
            name: 'Content 0',
            type: 'image',
            thumbnail: 'https://cdn.example.com/thumb-0.png',
        });
        expect(second.type).toBe('video');
        expect(second).toMatchObject({
            src: 'https://cdn.example.com/content-1',
            url: 'https://cdn.example.com/content-1',
        });
    });

    it('shows "Showing X of Y items" and Show More appends the next page', async () => {
        expect(
            fixture.nativeElement.querySelector('[data-testid="pagination-info-count"]')
                ?.textContent,
        ).toContain('Showing 20 of 25 items');

        component.onShowMore();
        await sleep(0);
        fixture.detectChanges();

        expect(requests.at(-1)?.page).toBe(2);
        expect(component.contents().length).toBe(25);
    });

    it('search sends the term and reloads from page 1', async () => {
        component.page.set(2);
        component.onSearch('  banner ');
        await sleep(0);

        expect(requests.at(-1)).toMatchObject({ search: 'banner', page: 1 });
    });

    it('Filter by sends the media type, "All" clears it, and the panel closes', async () => {
        component.isFilterOpen.set(true);
        component.selectMediaFilter('video');
        await sleep(0);

        expect(requests.at(-1)).toMatchObject({ mediaType: 'video', page: 1 });
        expect(component.isFilterOpen()).toBe(false);
        expect(component.filterLabel()).toBe('Video');

        component.selectMediaFilter('all');
        await sleep(0);
        expect(requests.at(-1)?.mediaType).toBeNull();
    });

    it('shows skeleton thumbnails instead of the grid while a page loads', () => {
        const el: HTMLElement = fixture.nativeElement;

        component.isLoading.set(true);
        fixture.detectChanges();
        expect(el.querySelectorAll('[data-testid="skeleton-tile"]').length).toBe(20);
        expect(el.querySelector('[data-testid="contents-grid"]')).toBeNull();

        component.isLoading.set(false);
        fixture.detectChanges();
        expect(el.querySelector('[data-testid="contents-grid-skeleton"]')).toBeNull();
        expect(el.querySelectorAll('[data-testid="contents-tile"]').length).toBe(20);
    });

    it('Filter by offers All, Image and Video', () => {
        expect(component.mediaFilters.map((option) => option.label)).toEqual([
            'All',
            'Image',
            'Video',
        ]);
    });

    it('clicking a tile opens its Single Media Library page in a new tab', () => {
        const openSpy = vi.spyOn(window, 'open').mockImplementation(() => null);

        fixture.nativeElement.querySelector('[data-testid="contents-tile"]').click();

        expect(openSpy).toHaveBeenCalledWith('/media-library/content-0', '_blank');
        openSpy.mockRestore();
    });

    it('[E6] onSearch is a no-op when the trimmed term is unchanged', async () => {
        const before = requests.length;
        component.onSearch('');
        await sleep(0);

        expect(requests.length).toBe(before);
    });

    it('[E7] selectMediaFilter is a no-op when the same filter is reselected, but closes the panel', async () => {
        component.isFilterOpen.set(true);
        const before = requests.length;
        component.selectMediaFilter('all');
        await sleep(0);

        expect(requests.length).toBe(before);
        expect(component.isFilterOpen()).toBe(false);
    });

    it('[E8] onShowMore is a no-op once every content is loaded', async () => {
        component.onShowMore();
        await sleep(0);
        fixture.detectChanges();
        expect(component.contents().length).toBe(25);

        const before = requests.length;
        component.onShowMore();
        await sleep(0);

        expect(requests.length).toBe(before);
    });
});
