/** Angular Imports */
import { provideZonelessChangeDetection } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, provideRouter } from '@angular/router';
import { EMPTY, of, Subject, throwError } from 'rxjs';
import type { MockedObject } from 'vitest';

/** Core Imports */
import { ChannelService, FilestackUploadService, UsersService } from '@core';

/** Shared Imports */
import { UIChannelLibraryItem } from '@shared/interfaces';
import { getFileTypes } from '@shared/utils';

/** Layout Imports */
import { SubNavbarService } from '@layouts/main-layout';

/** Local Imports */
import { SingleChannelComponent } from './single-channel.component';
import { SingleChannelContentItem } from './single-channel.interfaces';

/** A page of channel-content rows, in the paginated envelope the endpoint returns. */
function contentsPage(contentIds: string[]): unknown {
    return {
        data: contentIds.map((contentId) => ({ contentId, fileType: 'jpg' })),
        meta: { pagination: { totalCount: contentIds.length, page: 1, hasNextPage: false } },
    };
}

describe('SingleChannelComponent', () => {
    let fixture: ComponentFixture<SingleChannelComponent>;
    let component: SingleChannelComponent;
    let channelService: MockedObject<ChannelService>;

    beforeEach(async () => {
        channelService = {
            getChannelById: vi.fn().mockReturnValue(EMPTY),
            getChannelContents: vi.fn().mockReturnValue(EMPTY),
            getGenres: vi.fn().mockReturnValue(of([])),
            updateChannelContentDuration: vi.fn().mockReturnValue(of(undefined)),
            deleteChannelContent: vi.fn().mockReturnValue(of(undefined)),
            reorderChannelContents: vi.fn().mockReturnValue(of(undefined)),
            addChannelContents: vi.fn().mockReturnValue(of(undefined)),
        } as unknown as MockedObject<ChannelService>;

        // Logic-only: the page's child tabs and modals are not under test here.
        TestBed.overrideComponent(SingleChannelComponent, { set: { template: '', imports: [] } });

        await TestBed.configureTestingModule({
            imports: [SingleChannelComponent],
            providers: [
                provideZonelessChangeDetection(),
                provideRouter([]),
                { provide: ChannelService, useValue: channelService },
                { provide: UsersService, useValue: {} },
                { provide: FilestackUploadService, useValue: {} },
                { provide: SubNavbarService, useValue: { setHideDate: vi.fn() } },
                {
                    provide: ActivatedRoute,
                    useValue: { snapshot: { params: { id: 'channel-1' } } },
                },
            ],
        }).compileComponents();

        fixture = TestBed.createComponent(SingleChannelComponent);
        component = fixture.componentInstance;
        fixture.detectChanges();
        channelService.getChannelById.mockClear();
        channelService.getChannelContents.mockClear();
    });

    describe('edit duration', () => {
        it('[E2] patches only the edited item, shows Duration Updated and refetches the channel', () => {
            component.onEditDurationRequested({
                itemId: 'content-1',
                durationSeconds: 15,
                applyToAll: false,
            });

            expect(channelService.updateChannelContentDuration).toHaveBeenCalledExactlyOnceWith(
                'channel-1',
                'content-1',
                15,
            );
            expect(component.showDurationSuccessModal()).toBe(true);
            expect(component.durationSuccessData().title).toBe('Duration Updated');
            expect(component.durationSuccessData().message).toBe(
                'The content duration has been successfully updated.',
            );
            expect(channelService.getChannelById).toHaveBeenCalledTimes(1);
            expect(component.isSavingDuration()).toBe(false);
        });

        it('[E3] fetches every image of the channel and patches each one when applied to all', () => {
            channelService.getChannelContents.mockReturnValue(
                of(contentsPage(['img-1', 'img-2'])) as never,
            );

            component.onEditDurationRequested({
                itemId: 'img-1',
                durationSeconds: 30,
                applyToAll: true,
            });

            const [channelId, query] = channelService.getChannelContents.mock.calls[0];
            expect(channelId).toBe('channel-1');
            expect((query as { filters: unknown }).filters).toEqual({
                fileType: { _in: getFileTypes('images') },
            });
            expect(channelService.updateChannelContentDuration).toHaveBeenCalledTimes(2);
            expect(channelService.updateChannelContentDuration).toHaveBeenCalledWith(
                'channel-1',
                'img-1',
                30,
            );
            expect(channelService.updateChannelContentDuration).toHaveBeenCalledWith(
                'channel-1',
                'img-2',
                30,
            );
            expect(component.durationSuccessData().message).toBe(
                'The duration has been successfully applied to every image in this channel.',
            );
        });

        it('[E4] sends no PATCH, and still confirms, when the channel has no images', () => {
            channelService.getChannelContents.mockReturnValue(of(contentsPage([])) as never);

            component.onEditDurationRequested({
                itemId: 'img-1',
                durationSeconds: 30,
                applyToAll: true,
            });

            expect(channelService.updateChannelContentDuration).not.toHaveBeenCalled();
            expect(component.showDurationSuccessModal()).toBe(true);
        });

        it('[E5] shows no success modal and stops saving when the PATCH fails', () => {
            channelService.updateChannelContentDuration.mockReturnValue(
                throwError(() => new Error('patch failed')),
            );

            component.onEditDurationRequested({
                itemId: 'content-1',
                durationSeconds: 15,
                applyToAll: false,
            });

            expect(component.showDurationSuccessModal()).toBe(false);
            expect(component.isSavingDuration()).toBe(false);
            expect(channelService.getChannelById).not.toHaveBeenCalled();
        });

        it('[E6] ignores a second save while the first is still running', () => {
            channelService.updateChannelContentDuration.mockReturnValue(new Subject<void>());
            const event = { itemId: 'content-1', durationSeconds: 15, applyToAll: false };

            component.onEditDurationRequested(event);
            component.onEditDurationRequested(event);

            expect(component.isSavingDuration()).toBe(true);
            expect(channelService.updateChannelContentDuration).toHaveBeenCalledTimes(1);
        });

        it('[E7] hides the Duration Updated modal on close', () => {
            component.onEditDurationRequested({
                itemId: 'content-1',
                durationSeconds: 15,
                applyToAll: false,
            });
            expect(component.showDurationSuccessModal()).toBe(true);

            component.closeDurationSuccessModal();

            expect(component.showDurationSuccessModal()).toBe(false);
        });
    });

    describe('reorder content', () => {
        it('[NTV-442 AC1] enters reorder mode only after the full content fetch resolves', () => {
            const contents$ = new Subject<unknown>();
            channelService.getChannelContents.mockReturnValue(contents$ as never);

            component.onEnterReorderRequested();
            expect(component.contentReorderMode()).toBe(false);
            expect(component.isPreparingReorder()).toBe(true);

            contents$.next(contentsPage(['content-1', 'content-2']));
            contents$.complete();

            expect(component.contentReorderMode()).toBe(true);
            expect(component.isPreparingReorder()).toBe(false);
        });

        it('[NTV-442 AC4a] saves the new order, leaves reorder mode and shows Order Saved', () => {
            component.contentReorderMode.set(true);
            const items = [{ id: 'content-2' }, { id: 'content-1' }] as SingleChannelContentItem[];

            component.onReorderSaved(items);

            expect(channelService.reorderChannelContents).toHaveBeenCalledExactlyOnceWith(
                'channel-1',
                ['content-2', 'content-1'],
            );
            expect(component.contentReorderMode()).toBe(false);
            expect(component.showReorderSuccessModal()).toBe(true);
            expect(component.reorderSuccessData().title).toBe('Order Saved');
            expect(component.isReorderSaving()).toBe(false);
        });

        it('[NTV-442 AC4b] cancelling reorder reloads page 1 and leaves reorder mode', () => {
            component.contentReorderMode.set(true);

            component.onReorderCancelled();

            expect(channelService.getChannelContents).toHaveBeenCalledTimes(1);
            const [, query] = channelService.getChannelContents.mock.calls[0];
            expect((query as { page: number }).page).toBe(1);
        });

        it('[NTV-442 AC4c] switching tabs while reordering discards the draft and leaves reorder mode', () => {
            component.contentReorderMode.set(true);

            component.setActiveTab(1);

            expect(component.activeTab()).toBe(1);
            expect(component.contentReorderMode()).toBe(false);
            expect(channelService.getChannelContents).toHaveBeenCalledTimes(1);
        });

        it('[NTV-442 E1] does nothing when there is no channel id to save against', () => {
            component.channelId.set(null);
            component.contentReorderMode.set(true);

            component.onReorderSaved([{ id: 'content-1' }] as SingleChannelContentItem[]);

            expect(channelService.reorderChannelContents).not.toHaveBeenCalled();
            expect(component.contentReorderMode()).toBe(true);
        });

        it('[NTV-442 E2] ignores a second save while the first PATCH is still in flight', () => {
            channelService.reorderChannelContents.mockReturnValue(new Subject<void>());
            const items = [{ id: 'content-1' }] as SingleChannelContentItem[];

            component.onReorderSaved(items);
            component.onReorderSaved(items);

            expect(component.isReorderSaving()).toBe(true);
            expect(channelService.reorderChannelContents).toHaveBeenCalledTimes(1);
        });
    });

    describe('failed requests', () => {
        it('[E8] keeps the staged ids and shows no success modal when the bulk delete fails', () => {
            channelService.deleteChannelContent.mockReturnValue(
                throwError(() => new Error('delete failed')),
            );
            component.onBulkDeleteRequested(['content-1', 'content-2']);

            component.onConfirmBulkDelete();

            expect(component.showBulkDeleteSuccessModal()).toBe(false);
            expect(component.pendingDeleteIds()).toEqual(['content-1', 'content-2']);
            expect(component.isBulkDeleting()).toBe(false);
            expect(channelService.getChannelById).not.toHaveBeenCalled();
        });

        it('[E9] stays in reorder mode and shows no success modal when saving the order fails', () => {
            channelService.reorderChannelContents.mockReturnValue(
                throwError(() => new Error('reorder failed')),
            );
            const items = [{ id: 'content-2' }, { id: 'content-1' }] as SingleChannelContentItem[];
            component.contentReorderMode.set(true);

            component.onReorderSaved(items);

            expect(component.showReorderSuccessModal()).toBe(false);
            expect(component.contentReorderMode()).toBe(true);
            expect(component.isReorderSaving()).toBe(false);
        });

        it('[E10] keeps the Add Content picker open and shows no success modal when adding fails', () => {
            channelService.addChannelContents.mockReturnValue(
                throwError(() => new Error('add failed')),
            );
            component.openAddContentModal();

            component.onAddContentSelected([
                { id: 'content-9', mediaType: 'image' } as UIChannelLibraryItem,
            ]);

            expect(component.showAddContentModal()).toBe(true);
            expect(component.showAddContentSuccessModal()).toBe(false);
            expect(component.isAddingContents()).toBe(false);
            expect(channelService.getChannelById).not.toHaveBeenCalled();
        });

        it('posts the picked contents with their durations to the channel contents endpoint', () => {
            component.onAddContentSelected([
                { id: 'content-1', mediaType: 'video', duration: 29.6 } as UIChannelLibraryItem,
                { id: 'content-2', mediaType: 'image' } as UIChannelLibraryItem,
            ]);

            expect(channelService.addChannelContents).toHaveBeenCalledWith('channel-1', {
                contents: [
                    { contentId: 'content-1', duration: 30 },
                    { contentId: 'content-2', duration: expect.any(Number) },
                ],
            });
            expect(component.showAddContentSuccessModal()).toBe(true);
        });
    });
});
