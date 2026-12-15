import { provideZonelessChangeDetection } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';

import { AddContentStepsService } from '@core';
import { PreviewComponent } from './preview.component';

describe('PreviewComponent', () => {
    let component: PreviewComponent;
    let fixture: ComponentFixture<PreviewComponent>;

    beforeEach(async () => {
        await TestBed.configureTestingModule({
            imports: [PreviewComponent],
        }).compileComponents();

        fixture = TestBed.createComponent(PreviewComponent);
        component = fixture.componentInstance;
        await fixture.whenStable();
    });

    it('should create', () => {
        expect(component).toBeTruthy();
    });
});

describe('PreviewComponent — block channel lock', () => {
    let fixture: ComponentFixture<PreviewComponent>;

    /** Made-up block picks: one channel and one image. */
    const items = [
        { id: 'channel-1', contentId: 'channel-1', name: 'Example Channel', type: 'feed' },
        { id: 'image-1', contentId: 'image-1', name: 'Example.jpg', type: 'image' },
    ];

    const create = async (lockChannel: boolean): Promise<void> => {
        const steps = TestBed.inject(AddContentStepsService);
        steps.clearDraft();
        steps.updateDraft('selectedContents', { selectedItems: items as any });
        fixture = TestBed.createComponent(PreviewComponent);
        fixture.componentRef.setInput('contentType', 'block');
        fixture.componentRef.setInput('lockChannel', lockChannel);
        await fixture.whenStable();
    };

    const removeButtons = (): number =>
        fixture.nativeElement.querySelectorAll('[data-testid="preview-card-remove"]').length;

    beforeEach(async () => {
        await TestBed.configureTestingModule({
            imports: [PreviewComponent],
            providers: [provideZonelessChangeDetection()],
        }).compileComponents();
    });

    it('hides the remove button on an edited block’s channel only', async () => {
        await create(true);

        expect(removeButtons()).toBe(1);
    });

    it('keeps the channel if a remove is asked for anyway', async () => {
        await create(true);

        (fixture.componentInstance as any).onRemoveItem('channel-1');

        const left =
            TestBed.inject(AddContentStepsService).getDraft().selectedContents?.selectedItems;
        expect(left?.map((item) => item.id)).toEqual(['channel-1', 'image-1']);
    });

    it('lets a new block’s channel be removed', async () => {
        await create(false);

        expect(removeButtons()).toBe(2);
    });
});

describe('PreviewComponent — drag to reorder', () => {
    /** Made-up picks, kept with the tab they were picked on. */
    const items = [
        { id: 'channel-1', contentId: 'channel-1', name: 'Example Channel', type: 'feed' },
        { id: 'image-1', contentId: 'image-1', name: 'Example.jpg', type: 'image' },
        { id: 'video-1', contentId: 'video-1', name: 'Example.mp4', type: 'video' },
    ];

    beforeEach(async () => {
        await TestBed.configureTestingModule({
            imports: [PreviewComponent],
            providers: [provideZonelessChangeDetection()],
        }).compileComponents();
    });

    it('moves a dropped card and keeps the rest of the draft', async () => {
        const steps = TestBed.inject(AddContentStepsService);
        steps.clearDraft();
        steps.updateDraft('selectedContents', { selectedItems: items as any, tabId: 2 });
        const fixture = TestBed.createComponent(PreviewComponent);
        await fixture.whenStable();

        (fixture.componentInstance as any).onDrop({ previousIndex: 2, currentIndex: 0 });
        await fixture.whenStable();

        const draft = steps.getDraft().selectedContents;
        expect(draft?.selectedItems.map((item) => item.id)).toEqual([
            'video-1',
            'channel-1',
            'image-1',
        ]);
        expect(draft?.tabId).toBe(2);
        const names = [...fixture.nativeElement.querySelectorAll('.preview-card__name')].map(
            (el: HTMLElement) => el.textContent?.trim(),
        );
        expect(names).toEqual(['Example.mp4', 'Example Channel', 'Example.jpg']);
    });
});
