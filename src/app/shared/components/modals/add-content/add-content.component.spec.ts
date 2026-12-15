import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideZonelessChangeDetection } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';

import { AddContentStepsService } from '@core';
import { UiThumbnailContent } from '@features/media-library/interfaces';
import { UIChannelLibraryItem } from '@shared/interfaces';

import { AddContentComponent } from './add-content.component';

/** A channel-library picker tile */
const makeChannelItem = (id: string): UIChannelLibraryItem => ({
    id,
    title: `Content ${id}`,
    thumbnailUrl: `https://example.com/${id}.jpg`,
    mediaType: 'image',
});

/** A drafted channel pick */
const CHANNEL_PICK: UiThumbnailContent = {
    id: 'ch-1',
    contentId: 'ch-1',
    name: 'Spongebob',
    type: 'feed',
} as UiThumbnailContent;

/** A drafted image pick */
const IMAGE_PICK: UiThumbnailContent = {
    id: 'img-1',
    contentId: 'img-1',
    name: 'Telescope.jpg',
    type: 'image',
} as UiThumbnailContent;

/** A drafted video pick */
const VIDEO_PICK: UiThumbnailContent = {
    id: 'vid-1',
    contentId: 'vid-1',
    name: 'Drift.mp4',
    type: 'video',
} as UiThumbnailContent;

describe('AddContentComponent', () => {
    let fixture: ComponentFixture<AddContentComponent>;
    let cmp: any;
    let steps: AddContentStepsService;

    // Nothing is rendered: these drive the component's own close logic, which never reads the view
    // past Select Assets.
    beforeEach(async () => {
        await TestBed.configureTestingModule({
            imports: [AddContentComponent],
            providers: [
                provideZonelessChangeDetection(),
                provideHttpClient(),
                provideHttpClientTesting(),
            ],
        }).compileComponents();

        fixture = TestBed.createComponent(AddContentComponent);
        fixture.componentRef.setInput('showAddContentModal', true);
        cmp = fixture.componentInstance;
        steps = TestBed.inject(AddContentStepsService);
        steps.clearDraft();
    });

    afterEach(() => steps.clearDraft());

    it('should create', () => {
        expect(cmp).toBeTruthy();
    });

    describe('closing with X', () => {
        beforeEach(() => {
            fixture.componentRef.setInput('confirmDiscard', true);
            // Past Select Assets, so the picks are read from the draft.
            cmp.currentStepIndex.set(1);
        });

        it('asks before discarding picks', () => {
            steps.updateDraft('selectedContents', { selectedItems: [CHANNEL_PICK] });

            cmp.onRequestClose();

            expect(cmp.showDiscardModal()).toBe(true);
            expect(cmp.isClosing()).toBe(false);
        });

        it('closes straight away when nothing was picked', () => {
            cmp.onRequestClose();

            expect(cmp.showDiscardModal()).toBe(false);
            expect(cmp.isClosing()).toBe(true);
        });

        it('stays open on Cancel and closes on Discard', () => {
            steps.updateDraft('selectedContents', { selectedItems: [CHANNEL_PICK] });

            cmp.onRequestClose();
            cmp.onCancelDiscard();
            expect(cmp.showDiscardModal()).toBe(false);
            expect(cmp.isClosing()).toBe(false);

            cmp.onRequestClose();
            cmp.onConfirmDiscard();
            expect(cmp.showDiscardModal()).toBe(false);
            expect(cmp.isClosing()).toBe(true);
        });

        it('closes without asking when a seeded draft is left as it opened, eg. Modify Block', () => {
            cmp.seedDraft({ selectedContents: { selectedItems: [CHANNEL_PICK] } });

            cmp.onRequestClose();

            expect(cmp.showDiscardModal()).toBe(false);
            expect(cmp.isClosing()).toBe(true);
        });

        it('asks once a seeded draft is edited', () => {
            cmp.seedDraft({ selectedContents: { selectedItems: [CHANNEL_PICK] } });
            steps.updateDraft('selectedContents', { selectedItems: [] });

            cmp.onRequestClose();

            expect(cmp.showDiscardModal()).toBe(true);
        });

        it('counts the picks of a new block', () => {
            fixture.componentRef.setInput('selectedContentType', 'block');
            steps.updateDraft('selectedContents', {
                selectedItems: [CHANNEL_PICK, IMAGE_PICK, VIDEO_PICK],
            });

            cmp.onRequestClose();

            expect(cmp.discardCopy().title).toBe('Discard this block?');
            expect(cmp.discardCopy().message).toContain('<b>1 channel</b> and <b>2 assets</b>');
        });

        it('speaks of unsaved changes when an edited block is closed', () => {
            fixture.componentRef.setInput('selectedContentType', 'block');
            cmp.seedDraft({ selectedContents: { selectedItems: [CHANNEL_PICK] } });
            steps.updateDraft('selectedContents', { selectedItems: [CHANNEL_PICK, IMAGE_PICK] });

            cmp.onRequestClose();

            expect(cmp.discardCopy().title).toBe('Discard your changes?');
            expect(cmp.discardCopy().message).toContain("haven't saved it yet");
        });

        it('closes without asking when confirmDiscard is off', () => {
            fixture.componentRef.setInput('confirmDiscard', false);
            steps.updateDraft('selectedContents', { selectedItems: [CHANNEL_PICK] });

            cmp.onRequestClose();

            expect(cmp.showDiscardModal()).toBe(false);
            expect(cmp.isClosing()).toBe(true);
        });
    });

    describe('jumping with the stepper', () => {
        /** Puts the wizard on a step, as Next would, with the service following along. */
        const goTo = (step: number): void => {
            cmp.currentStepIndex.set(step);
            steps.setCurrentStepIdx(step);
        };
        const click = (index: number): void => cmp.onStepClick({ step: {}, index });

        it('leaves the steps not reached yet disabled', () => {
            cmp.furthestStepIndex.set(1);

            expect(
                cmp.addContentSteps().map((step: { disabled: boolean }) => step.disabled),
            ).toEqual([false, false, true]);
        });

        it('jumps back to an earlier step', () => {
            cmp.furthestStepIndex.set(2);
            goTo(2);

            click(0);

            expect(cmp.currentStepIndex()).toBe(0);
        });

        it('jumps forward to a reached step once the steps before it are valid', () => {
            cmp.furthestStepIndex.set(2);
            goTo(0);
            steps.setStepValidity(0, true);
            steps.setStepValidity(1, true);

            click(2);

            expect(cmp.currentStepIndex()).toBe(2);
        });

        it('stays put for a step not reached yet', () => {
            goTo(0);
            steps.setStepValidity(0, true);

            click(1);

            expect(cmp.currentStepIndex()).toBe(0);
        });

        it('stays put when a step before the target is invalid', () => {
            cmp.furthestStepIndex.set(2);
            goTo(0);
            steps.setStepValidity(0, true);
            steps.setStepValidity(1, false);

            click(2);

            expect(cmp.currentStepIndex()).toBe(0);
        });

        it('records the furthest step reached with Next', () => {
            steps.setStepValidity(0, true);

            cmp.onNextStep();
            goTo(0);

            expect(cmp.furthestStepIndex()).toBe(1);
            expect(cmp.addContentSteps()[1].disabled).toBe(false);
        });
    });

    describe('channel-library picker selection', () => {
        it('[E1] toggling a tile on adds it to the selection', () => {
            const item = makeChannelItem('c1');

            cmp.onChannelSelectionToggle({ item, selected: true });

            expect(cmp.hasChannelSelection()).toBe(true);
            expect(cmp.channelSelectedIds().has('c1')).toBe(true);
        });

        it('[E2] toggling a tile off removes it from the selection', () => {
            const item = makeChannelItem('c1');
            cmp.onChannelSelectionToggle({ item, selected: true });

            cmp.onChannelSelectionToggle({ item, selected: false });

            expect(cmp.hasChannelSelection()).toBe(false);
            expect(cmp.channelSelectedIds().has('c1')).toBe(false);
        });

        it('[E3] channelSelectedItems preserves pick order', () => {
            const first = makeChannelItem('c1');
            const second = makeChannelItem('c2');

            cmp.onChannelSelectionToggle({ item: first, selected: true });
            cmp.onChannelSelectionToggle({ item: second, selected: true });

            expect(cmp.channelSelectedItems()).toEqual([first, second]);
        });

        it('[E4] isCurrentStepValid reads hasChannelSelection for channel-library source at any step index', () => {
            fixture.componentRef.setInput('source', 'channel-library');
            cmp.currentStepIndex.set(1);

            expect(cmp.isCurrentStepValid()).toBe(false);

            cmp.onChannelSelectionToggle({ item: makeChannelItem('c1'), selected: true });

            expect(cmp.isCurrentStepValid()).toBe(true);
        });

        it('[E5] isCurrentStepValid falls back to the steps service for a non channel-library, non custom source past step 0', () => {
            fixture.componentRef.setInput('source', 'media-library');
            cmp.currentStepIndex.set(1);
            steps.setCurrentStepIdx(1);
            steps.setStepValidity(1, true);

            expect(cmp.isCurrentStepValid()).toBe(true);

            steps.setStepValidity(1, false);

            expect(cmp.isCurrentStepValid()).toBe(false);
        });

        it('[E6] closing the modal resets the channel selection', () => {
            cmp.onChannelSelectionToggle({ item: makeChannelItem('c1'), selected: true });
            expect(cmp.hasChannelSelection()).toBe(true);

            fixture.componentRef.setInput('showAddContentModal', false);
            fixture.detectChanges();

            expect(cmp.hasChannelSelection()).toBe(false);
        });

        it('[E8] confirming the last step emits the selected items, in pick order', () => {
            const first = makeChannelItem('c1');
            const second = makeChannelItem('c2');
            fixture.componentRef.setInput('source', 'channel-library');
            fixture.componentRef.setInput('selfSubmit', false);
            cmp.onChannelSelectionToggle({ item: first, selected: true });
            cmp.onChannelSelectionToggle({ item: second, selected: true });
            cmp.currentStepIndex.set(cmp.addContentSteps().length - 1);

            const emitted: UIChannelLibraryItem[][] = [];
            cmp.contentsSelected.subscribe((items: UIChannelLibraryItem[]) => emitted.push(items));

            cmp.onNextStep();

            expect(emitted).toEqual([[first, second]]);
        });
    });

    describe('channel-library picker fetch', () => {
        let httpMock: HttpTestingController;

        beforeEach(() => {
            httpMock = TestBed.inject(HttpTestingController);
        });

        afterEach(() => httpMock.verify());

        it('[E7] requests the picker page with excludeChannelId when the input is set', () => {
            fixture.componentRef.setInput('excludeChannelId', 'chan-99');
            fixture.componentRef.setInput('source', 'channel-library');
            fixture.componentRef.setInput('showAddContentModal', false);
            fixture.detectChanges();
            fixture.componentRef.setInput('showAddContentModal', true);
            fixture.detectChanges();

            const req = httpMock.expectOne((request) =>
                request.url.startsWith('/api/channel-library'),
            );

            expect(req.request.params.get('excludeChannelId')).toBe('chan-99');
            req.flush({ data: [], meta: { pagination: {} } });
        });
    });
});
