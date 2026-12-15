/** Angular Imports */
import { Component, computed, input, output } from '@angular/core';

@Component({
    selector: 'app-pagination-info',
    standalone: true,
    imports: [],
    templateUrl: './pagination-info.component.html',
    styleUrl: './pagination-info.component.scss',
})
export class PaginationInfoComponent {
    /**
     * Rows on screen right now.
     */
    public shownCount = input<number>(0);

    /**
     * Rows the query matches in total, fetched or not.
     */
    public totalCount = input<number>(0);

    /**
     * Noun for what is being counted, already plural.
     */
    public itemLabel = input<string>('items');

    /**
     * Copy for the load-more control.
     */
    public showMoreLabel = input<string>('Show More...');

    /**
     * Copy shown in place of {@link showMoreLabel} while a page is being fetched.
     */
    public loadingLabel = input<string>('Loading More...');

    /**
     * Whether the next page is currently being fetched. Swaps the control's copy and blocks
     * further clicks for the duration.
     */
    public isLoading = input<boolean>(false);

    /**
     * Blocks the load-more control while a fetch is already in flight, so a second click
     * cannot queue a duplicate page request.
     */
    public disabled = input<boolean>(false);

    /**
     * Emits when the user asks for the next batch.
     */
    public showMore = output<void>();

    /**
     * Whether anything is left to fetch.
     */
    public hasMore = computed(() => this.shownCount() < this.totalCount());

    /**
     * Handles a click on the load-more control.
     */
    public onShowMore(): void {
        if (this.disabled() || this.isLoading()) return;

        this.showMore.emit();
    }
}
