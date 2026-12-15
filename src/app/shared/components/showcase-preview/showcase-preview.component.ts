/** Angular Imports */
import { UpperCasePipe } from '@angular/common';
import {
    ChangeDetectionStrategy,
    Component,
    computed,
    effect,
    input,
    OnDestroy,
    OnInit,
    output,
    signal,
} from '@angular/core';

/** Local Imports */
import { SVG_ICONS } from '@shared/constants/svg-icons.constants';
import {
    ShowcaseCollection,
    ShowcaseContent,
    ShowcasePreviewMode,
} from './showcase-preview.interfaces';
import { isVideoType } from './showcase-preview.utils';

@Component({
    selector: 'app-showcase-preview',
    standalone: true,
    imports: [UpperCasePipe],
    templateUrl: './showcase-preview.component.html',
    styleUrl: './showcase-preview.component.scss',
    changeDetection: ChangeDetectionStrategy.OnPush,
})
export class ShowcasePreviewComponent implements OnInit, OnDestroy {
    /** Path to the SVG sprite file. */
    public readonly spritePath = 'assets/icons/icons-sprite.svg';

    /** Sprite symbol lookup. */
    public readonly icons = SVG_ICONS;

    /** Hero Collection */
    public readonly heroCollection = input<ShowcaseCollection | null>(null);

    /** Hero Contents */
    public readonly heroContents = input<ShowcaseContent[]>([]);

    /** Hero carousel items — only contents the user has marked visible */
    public readonly visibleHeroContents = computed(() =>
        this.heroContents().filter((c) => c.isVisible === true),
    );

    /** Reordered List */
    public readonly reorderedList = input<ShowcaseCollection[]>([]);

    /** Controls which footer actions are visible */
    public readonly previewMode = input<ShowcasePreviewMode>('reorder');

    /** Is Reorder Saving */
    public readonly isReorderSaving = input<boolean>(false);

    /** Is Loading More collections */
    public readonly isLoadingMore = input<boolean>(false);

    /** Total visible collections count available */
    public readonly totalVisibleCount = input<number>(0);

    /** Current visible collections count loaded */
    public readonly currentVisibleCount = input<number>(0);

    /** Close Showcase */
    public readonly closed = output();

    /** Confirm New Order */
    public readonly confirm = output();

    /** Load more visible collections */
    public readonly loadMore = output();

    /** Load more channels for a specific collection row */
    public readonly loadMoreChannels = output<string>();

    /** Current Hero Content Index */
    public readonly currentHeroContentIndex = signal<number>(0);

    /** Hero Playback Timeout */
    private heroPlaybackTimeout: unknown = null;

    public constructor() {
        effect(() => {
            const list = this.visibleHeroContents();
            const idx = this.currentHeroContentIndex();
            if (list.length === 0) {
                if (idx !== 0) this.currentHeroContentIndex.set(0);
            } else if (idx >= list.length) {
                this.currentHeroContentIndex.set(0);
            }
        });
    }

    /**
     * @public
     * @definition runs once when the component is initialized
     * @description runs once when the component is initialized
     * @returns void
     */
    public ngOnInit(): void {
        if (this.visibleHeroContents().length > 0) {
            this.startHeroPlayback();
        }
    }

    /**
     * @public
     * @definition runs once when the component is destroyed
     * @description runs once when the component is destroyed
     * @returns void
     */
    public ngOnDestroy(): void {
        this.stopHeroPlayback();
    }

    /**
     * @public
     * @definition plays the next hero content
     * @description plays the next hero content
     * @returns void
     */
    public nextHeroContent(): void {
        const contents = this.visibleHeroContents();
        if (!contents.length) return;
        const nextIndex = (this.currentHeroContentIndex() + 1) % contents.length;
        this.currentHeroContentIndex.set(nextIndex);
        this.startHeroPlayback();
    }

    /**
     * @public
     * @definition sets the hero content index
     * @description sets the hero content index
     * @param index - The index of the hero content to set
     * @returns void
     */
    public setHeroContent(index: number): void {
        this.currentHeroContentIndex.set(index);
        this.startHeroPlayback();
    }

    /**
     * @private
     * @definition starts the hero playback
     * @description starts the hero playback
     * @returns void
     */
    private startHeroPlayback(): void {
        this.stopHeroPlayback();

        const contents = this.visibleHeroContents();
        if (!contents.length) return;

        const currentContent = contents[this.currentHeroContentIndex()];
        if (!currentContent) return;

        // Timer only for images, videos use (ended)
        if (isVideoType(currentContent.type)) return;

        const duration = (currentContent.duration || 5) * 1000;
        this.heroPlaybackTimeout = setTimeout(() => {
            this.nextHeroContent();
        }, duration);
    }

    /**
     * @private
     * @definition stops the hero playback
     * @description stops the hero playback
     * @returns void
     */
    private stopHeroPlayback(): void {
        if (this.heroPlaybackTimeout) {
            clearTimeout(this.heroPlaybackTimeout as number);
            this.heroPlaybackTimeout = null;
        }
    }

    /**
     * @public
     * @definition closes the showcase
     * @description closes the showcase
     * @returns void
     */
    public closeShowcase(): void {
        this.closed.emit();
    }

    /**
     * @public
     * @definition confirms the new order
     * @description confirms the new order
     * @returns void
     */
    public confirmNewOrder(): void {
        this.confirm.emit();
    }

    /**
     * @public
     * @definition emits loadMore event
     * @description emits loadMore event
     * @returns void
     */
    public onLoadMore(): void {
        this.loadMore.emit();
    }

    /**
     * @public
     * @definition emits loadMoreChannels event for a specific collection
     * @description emits loadMoreChannels event for a specific collection
     * @param collectionId - Collection identifier
     * @returns void
     */
    public onLoadMoreChannels(collectionId: string): void {
        this.loadMoreChannels.emit(collectionId);
    }

    /**
     * @public
     * @definition Enforces muted playback for showcase videos at runtime
     * @description Enforces muted playback for showcase videos at runtime
     * @param event - Video media event
     * @returns void
     */
    public enforceMutedPlayback(event: Event): void {
        const target = event.target as HTMLVideoElement | null;
        if (!target) return;
        target.defaultMuted = true;
        target.muted = true;
        target.volume = 0;
    }

    /**
     * @public
     * @definition Scroll showcase row
     * @description Scroll showcase row
     * @param collectionId - Collection ID
     * @param direction - Scroll direction
     * @returns void
     */
    public scrollShowcaseRow(collectionId: string, direction: 'left' | 'right'): void {
        const rowElement = document.getElementById(`showcase-row-${collectionId}`);
        if (rowElement) {
            const scrollAmount = rowElement.clientWidth * 0.8;
            rowElement.scrollBy({
                left: direction === 'left' ? -scrollAmount : scrollAmount,
                behavior: 'smooth',
            });
        }
    }
}
