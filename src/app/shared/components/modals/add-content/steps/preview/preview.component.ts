/** Angular imports */
import { ChangeDetectionStrategy, Component, computed, effect, inject, input } from '@angular/core';

/** Third Party imports */
import { CdkDrag, CdkDragDrop, CdkDropList, moveItemInArray } from '@angular/cdk/drag-drop';

/** Core imports */
import { AddContentStepsService } from '@core';
import { UiThumbnailContent } from '@features/media-library/interfaces';

/** Type tag drawn over a preview card, keyed by the content's thumbnail type */
interface PreviewTag {
    label: string;
    modifier: 'image' | 'video' | 'channel';
}

/** Tags per content type — Figma's IMAGE / VIDEO / CHANNEL pills */
const PREVIEW_TAGS: Partial<Record<UiThumbnailContent['type'], PreviewTag>> = {
    image: { label: 'Image', modifier: 'image' },
    video: { label: 'Video', modifier: 'video' },
    feed: { label: 'Channel', modifier: 'channel' },
};

@Component({
    selector: 'app-preview',
    imports: [CdkDrag, CdkDropList],
    templateUrl: './preview.component.html',
    changeDetection: ChangeDetectionStrategy.Eager,
    styleUrl: './preview.component.scss',
})
export class PreviewComponent {
    /** Service for managing step state and draft data */
    private addContentStepsService = inject(AddContentStepsService);

    /** Content type being added — a `block` needs a channel among its items to move on */
    public contentType = input<'single' | 'block'>('single');

    /** Whether the block's channel card hides its remove button, so the channel can only be swapped. */
    public lockChannel = input<boolean>(false);

    /**
     * Selected items derived from the draft.
     *
     * @remarks
     * Falls back to an empty array when no items are present.
     */
    protected selectedItems = computed(() => {
        return this.addContentStepsService.getDraft()?.selectedContents?.selectedItems ?? [];
    });

    constructor() {
        // Keeps step 1 validity in sync based on selected items. Removing a block's channel here
        // invalidates the step, same as leaving it unpicked on step 0.
        effect(() => {
            const items = this.selectedItems();
            const isValid =
                this.contentType() === 'block'
                    ? items.some((item) => item.type === 'feed')
                    : items.length > 0;
            this.addContentStepsService.setStepValidity(1, isValid);
        });
    }

    /**
     * Returns the type tag for a content type, or `undefined` for types the design doesn't tag.
     *
     * @param type - The content's thumbnail type.
     * @returns The tag's label and style modifier.
     */
    protected getTag(type: UiThumbnailContent['type']): PreviewTag | undefined {
        return PREVIEW_TAGS[type];
    }

    /**
     * Moves a dragged card to where it was dropped, changing the play order in the draft.
     *
     * @param event - The drop, with the card's old and new positions.
     */
    protected onDrop(event: CdkDragDrop<unknown>): void {
        if (event.previousIndex === event.currentIndex) return;
        const selectedContents = this.addContentStepsService.getDraft()?.selectedContents;
        const items = [...(selectedContents?.selectedItems ?? [])];
        moveItemInArray(items, event.previousIndex, event.currentIndex);

        this.addContentStepsService.updateDraft('selectedContents', {
            ...selectedContents,
            selectedItems: items,
        });
    }

    /**
     * Removes an item from the draft's selected contents.
     *
     * @param id - Identifier of the item to remove.
     */
    protected onRemoveItem(id: string): void {
        const currentDraft = this.addContentStepsService.getDraft();
        const currentItems = currentDraft?.selectedContents?.selectedItems ?? [];
        const target = currentItems.find((item) => item.id === id);
        if (this.lockChannel() && target?.type === 'feed') return;
        const updatedItems = currentItems.filter((item) => item.id !== id);

        this.addContentStepsService.updateDraft('selectedContents', {
            selectedItems: updatedItems,
        });
    }
}
