/** Angular Imports */
import { provideZonelessChangeDetection } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';

/** Shared Imports */
import { UIChannelLibraryItem } from '@shared/interfaces';

/** Local Imports */
import { SingleChannelContentItem } from '../../single-channel.interfaces';
import { ChannelContentsComponent } from './contents.component';

/**
 * Builds a channel content item with sensible defaults.
 *
 * @param overrides - Fields to replace on the default item.
 * @returns A complete content item.
 */
function buildItem(overrides: Partial<SingleChannelContentItem> = {}): SingleChannelContentItem {
    return {
        id: 'content-1',
        title: 'Alpha',
        thumbnailUrl: 'https://cdn.test/a.jpg',
        mediaType: 'image',
        duration: 10,
        uploadedBy: 'Jane',
        uploadedById: 'user-1',
        createdAt: '2026-01-01T00:00:00.000Z',
        durationLabel: '10s',
        durationTimecode: '',
        sizeLabel: '1 MB',
        ...overrides,
    };
}

describe('ChannelContentsComponent', () => {
    let fixture: ComponentFixture<ChannelContentsComponent>;
    let component: ChannelContentsComponent;

    beforeEach(async () => {
        // Logic-only: the grid/uploader/preview children are not under test here.
        TestBed.overrideComponent(ChannelContentsComponent, { set: { template: '', imports: [] } });

        await TestBed.configureTestingModule({
            imports: [ChannelContentsComponent],
            providers: [provideZonelessChangeDetection()],
        }).compileComponents();

        fixture = TestBed.createComponent(ChannelContentsComponent);
        component = fixture.componentInstance;
    });

    describe('reorder mode', () => {
        it('[NTV-442 AC2] ignores the active search/media-type filter while reorder mode is on', () => {
            fixture.componentRef.setInput('contents', [
                buildItem({ id: 'a', title: 'Alpha', mediaType: 'image' }),
                buildItem({ id: 'b', title: 'Bravo', mediaType: 'video' }),
            ]);
            fixture.detectChanges();
            component.onSearchTriggered('alpha');
            component.selectMediaType('image');

            component.isReorderMode.set(true);
            fixture.detectChanges();

            expect(component.visibleContents().map((item) => item.id)).toEqual(['a', 'b']);
        });

        it('[NTV-442 AC3] stages the dragged order, and it is what Save hands to the page', () => {
            fixture.componentRef.setInput('contents', [
                buildItem({ id: 'a' }),
                buildItem({ id: 'b' }),
                buildItem({ id: 'c' }),
            ]);
            fixture.detectChanges();
            component.isReorderMode.set(true);
            fixture.detectChanges();

            const emitted: SingleChannelContentItem[][] = [];
            component.reorderSaved.subscribe((items) => emitted.push(items));

            component.onGalleryReorder([
                { id: 'c' } as UIChannelLibraryItem,
                { id: 'a' } as UIChannelLibraryItem,
                { id: 'b' } as UIChannelLibraryItem,
            ]);
            expect(component.visibleContents().map((item) => item.id)).toEqual(['c', 'a', 'b']);

            component.saveReorder();

            expect(emitted).toHaveLength(1);
            expect(emitted[0].map((item) => item.id)).toEqual(['c', 'a', 'b']);
        });

        it('[NTV-442 AC4b] cancel exits reorder mode and emits reorderCancelled', () => {
            component.isReorderMode.set(true);
            fixture.detectChanges();
            let cancelled = 0;
            component.reorderCancelled.subscribe(() => (cancelled += 1));

            component.cancelReorder();

            expect(component.isReorderMode()).toBe(false);
            expect(cancelled).toBe(1);
        });

        it('[NTV-442 E3] cancel does nothing while the save is in flight', () => {
            fixture.componentRef.setInput('isSavingReorder', true);
            component.isReorderMode.set(true);
            fixture.detectChanges();
            let cancelled = 0;
            component.reorderCancelled.subscribe(() => (cancelled += 1));

            component.cancelReorder();

            expect(component.isReorderMode()).toBe(true);
            expect(cancelled).toBe(0);
        });

        it('[NTV-442 E4] save emits nothing when reorder mode was never entered', () => {
            fixture.componentRef.setInput('contents', [buildItem({ id: 'a' })]);
            fixture.detectChanges();
            let emitted = 0;
            component.reorderSaved.subscribe(() => (emitted += 1));

            component.saveReorder();

            expect(emitted).toBe(0);
        });

        it('[NTV-442 E4] save emits nothing after reorder mode has already been cancelled', () => {
            fixture.componentRef.setInput('contents', [
                buildItem({ id: 'a' }),
                buildItem({ id: 'b' }),
            ]);
            fixture.detectChanges();
            component.isReorderMode.set(true);
            fixture.detectChanges();
            component.onGalleryReorder([
                { id: 'b' } as UIChannelLibraryItem,
                { id: 'a' } as UIChannelLibraryItem,
            ]);
            component.cancelReorder();
            fixture.detectChanges();
            let emitted = 0;
            component.reorderSaved.subscribe(() => (emitted += 1));

            component.saveReorder();

            expect(emitted).toBe(0);
        });

        it('requestReorderMode resets the toolbar to grid view with no bulk selection', () => {
            component.viewMode.set('list');
            component.bulkSelectMode.set(true);
            component.selectedItemIds.set(new Set(['a']));
            let requested = 0;
            component.enterReorderRequested.subscribe(() => (requested += 1));

            component.requestReorderMode();

            expect(component.viewMode()).toBe('grid');
            expect(component.bulkSelectMode()).toBe(false);
            expect(component.selectedItemIds().size).toBe(0);
            expect(requested).toBe(1);
        });
    });
});
