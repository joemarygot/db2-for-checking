/** Angular Imports */
import { provideZonelessChangeDetection } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { EMPTY, of, Subject } from 'rxjs';
import type { MockedObject } from 'vitest';

/** Core Imports */
import { ChannelService } from '@core';
import { ApiContentChannel } from '@core/services/channels/channel-library.interfaces';
import { ChannelLibraryService } from '@core/services/channels/channel-library.service';

/** Local Imports */
import { UIHeroContentOption } from '../../collections.interfaces';
import { EditHeroModalComponent } from './edit-hero-modal.component';

/** A page of channel-library contents, in the paginated envelope the endpoint returns. */
function contentsPage(
    ids: string[],
    options: { hasNextPage?: boolean; totalCount?: number } = {},
): unknown {
    return {
        data: ids.map((id) => ({
            contentId: id,
            title: id,
            fileName: `${id}.jpg`,
            fileType: 'jpg',
            fileSize: 1,
            url: `https://cdn.test/${id}.jpg`,
            isConverted: true,
            createdAt: '2026-01-01T00:00:00.000Z',
        })),
        meta: {
            pagination: {
                hasNextPage: options.hasNextPage ?? false,
                totalCount: options.totalCount ?? ids.length,
            },
        },
    };
}

function buildOption(overrides: Partial<UIHeroContentOption> = {}): UIHeroContentOption {
    return {
        id: 'a',
        title: 'Alpha',
        thumbnail: 'https://cdn.test/a.jpg',
        isVideo: false,
        durationLabel: '00:10',
        ...overrides,
    };
}

describe('EditHeroModalComponent', () => {
    let fixture: ComponentFixture<EditHeroModalComponent>;
    let component: EditHeroModalComponent;
    let channelLibraryService: MockedObject<ChannelLibraryService>;
    let channelService: MockedObject<ChannelService>;

    beforeEach(async () => {
        channelLibraryService = {
            getContents: vi.fn().mockReturnValue(of(contentsPage([]))),
            getContentsInChannels: vi.fn().mockReturnValue(of([] as ApiContentChannel[])),
        } as unknown as MockedObject<ChannelLibraryService>;

        channelService = {
            getGenres: vi.fn().mockReturnValue(of([])),
        } as unknown as MockedObject<ChannelService>;

        // Logic-only: the stepper/grid/searchbar children are not under test here.
        TestBed.overrideComponent(EditHeroModalComponent, { set: { template: '', imports: [] } });

        await TestBed.configureTestingModule({
            imports: [EditHeroModalComponent],
            providers: [
                provideZonelessChangeDetection(),
                { provide: ChannelLibraryService, useValue: channelLibraryService },
                { provide: ChannelService, useValue: channelService },
            ],
        }).compileComponents();

        fixture = TestBed.createComponent(EditHeroModalComponent);
        component = fixture.componentInstance;
    });

    /** Opens the modal (isVisible true) and lets the constructor effect's reset/fetch run. */
    function open(): void {
        fixture.componentRef.setInput('isVisible', true);
        fixture.detectChanges();
    }

    describe('opening the modal', () => {
        it('[NTV-549 AC1.1] resets to Step 1 Select Assets, clears selection/search, and loads page 1', () => {
            channelLibraryService.getContents.mockReturnValue(
                of(contentsPage(['a', 'b'])) as never,
            );

            open();

            expect(component.currentStep()).toBe(0);
            expect(component.selectedContents()).toEqual([]);
            expect(channelLibraryService.getContents).toHaveBeenCalledExactlyOnceWith(
                expect.objectContaining({ page: 1 }),
            );
            expect(component.contents().map((c) => c.id)).toEqual(['a', 'b']);
        });

        it('[NTV-549 AC2.1] shows exactly the Select Assets and Preview steps', () => {
            expect(component.steps.map((step) => step.label)).toEqual(['Select Assets', 'Preview']);
        });
    });

    describe('select assets', () => {
        it('[NTV-549 AC2.7] Next does nothing with no selection, advances once one is picked', () => {
            open();
            component.onNext();
            expect(component.currentStep()).toBe(0);

            component.toggleContent(buildOption({ id: 'a' }));
            component.onNext();

            expect(component.currentStep()).toBe(1);
        });

        it('[NTV-549 AC2.6] toggling the same content again deselects it', () => {
            open();
            const option = buildOption({ id: 'a' });

            component.toggleContent(option);
            expect(component.selectedContentIds().has('a')).toBe(true);

            component.toggleContent(option);
            expect(component.selectedContentIds().has('a')).toBe(false);
        });

        it('[NTV-549 E3] ignores a new pick once 5 are selected, but still allows deselecting one', () => {
            open();
            for (let i = 0; i < 5; i += 1) component.toggleContent(buildOption({ id: `c${i}` }));
            expect(component.isContentLimitReached()).toBe(true);

            component.toggleContent(buildOption({ id: 'overflow' }));
            expect(component.selectedContents()).toHaveLength(5);

            component.toggleContent(buildOption({ id: 'c0' }));
            expect(component.selectedContents()).toHaveLength(4);
            expect(component.selectedContentIds().has('c0')).toBe(false);
        });

        it('[NTV-549 E2] showMoreContents no-ops when there is no next page', () => {
            open();
            component.showMoreContents();
            expect(channelLibraryService.getContents).toHaveBeenCalledTimes(1);
        });

        it('[NTV-549 E2] showMoreContents no-ops while a page is already loading', () => {
            channelLibraryService.getContents
                .mockReturnValueOnce(of(contentsPage(['a'], { hasNextPage: true })) as never)
                .mockReturnValueOnce(new Subject() as never);
            open();

            component.showMoreContents();
            component.showMoreContents();

            expect(channelLibraryService.getContents).toHaveBeenCalledTimes(2);
        });

        it('[NTV-549 E1] a new search cancels the previous page request in flight', () => {
            const first = new Subject<unknown>();
            channelLibraryService.getContents.mockReturnValueOnce(first as never);
            open();

            channelLibraryService.getContents.mockReturnValueOnce(of(contentsPage(['a'])) as never);
            component.onSearch('alpha');
            // The cancelled first page's late response must not overwrite the newer search's result.
            first.next(contentsPage(['stale']));

            expect(component.contents().map((c) => c.id)).toEqual(['a']);
        });
    });

    describe('preview', () => {
        it('[NTV-549 AC3.2] Count reflects the number of selected contents', () => {
            open();
            component.toggleContent(buildOption({ id: 'a' }));
            component.toggleContent(buildOption({ id: 'b' }));
            expect(component.selectedContents()).toHaveLength(2);
        });

        it('[NTV-549 AC3.4] removing a content updates the selection immediately', () => {
            open();
            component.toggleContent(buildOption({ id: 'a' }));
            component.toggleContent(buildOption({ id: 'b' }));

            component.removeContent('a');

            expect(component.selectedContents().map((c) => c.id)).toEqual(['b']);
        });

        it('[NTV-549 AC3.5] Previous returns to Step 1 keeping every selection', () => {
            open();
            component.toggleContent(buildOption({ id: 'a' }));
            component.currentStep.set(1);

            component.onPrevious();

            expect(component.currentStep()).toBe(0);
            expect(component.selectedContents().map((c) => c.id)).toEqual(['a']);
        });

        it('[NTV-549 E6] Previous skips refetching when no search term was applied', () => {
            open();
            channelLibraryService.getContents.mockClear();

            component.onPrevious();

            expect(channelLibraryService.getContents).not.toHaveBeenCalled();
        });

        it('[NTV-549 E6] Previous refetches once a search term is cleared', () => {
            open();
            channelLibraryService.getContents.mockReturnValue(of(contentsPage([])) as never);
            component.onSearch('alpha');
            channelLibraryService.getContents.mockClear();

            component.onPrevious();

            expect(channelLibraryService.getContents).toHaveBeenCalledExactlyOnceWith(
                expect.objectContaining({ page: 1 }),
            );
        });

        it('[NTV-549 AC3.6] Save emits the selected ids in selection order', () => {
            open();
            component.toggleContent(buildOption({ id: 'b' }));
            component.toggleContent(buildOption({ id: 'a' }));
            const emitted: string[][] = [];
            component.save.subscribe((ids) => emitted.push(ids));

            component.onSave();

            expect(emitted).toEqual([['b', 'a']]);
        });

        it('[NTV-549 E5] Save does nothing with no selection', () => {
            open();
            let emitted = 0;
            component.save.subscribe(() => (emitted += 1));

            component.onSave();

            expect(emitted).toBe(0);
        });

        it('[NTV-549 E5] Save is ignored while a save is already in flight', () => {
            open();
            component.toggleContent(buildOption({ id: 'a' }));
            fixture.componentRef.setInput('isSaving', true);
            let emitted = 0;
            component.save.subscribe(() => (emitted += 1));

            component.onSave();

            expect(emitted).toBe(0);
        });

        it('[NTV-549 E5] Close is ignored while a save is in flight', () => {
            open();
            fixture.componentRef.setInput('isSaving', true);
            let closed = 0;
            component.modalClose.subscribe(() => (closed += 1));

            component.onClose();

            expect(closed).toBe(0);
        });

        it('[NTV-549 E5] Close emits when no save is in flight', () => {
            open();
            let closed = 0;
            component.modalClose.subscribe(() => (closed += 1));

            component.onClose();

            expect(closed).toBe(1);
        });
    });
});
