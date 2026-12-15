/** Angular Imports */
import { Component, computed, input, output } from '@angular/core';

/** Third Party Imports */
import { Skeleton } from '@ntv360/component-pantry';

/** Shared Imports */
import { SVG_ICONS } from '@shared/constants/svg-icons.constants';

/** Local Imports */
import { LeaderboardItem } from './leaderboard.interfaces';

@Component({
    selector: 'app-leaderboard',
    standalone: true,
    imports: [Skeleton],
    templateUrl: './leaderboard.component.html',
    styleUrl: './leaderboard.component.scss',
})
export class LeaderboardComponent {
    /** Heading of the card. */
    public title = input.required<string>();

    /** Line under the heading. */
    public subtitle = input<string>('');

    /** Sprite icon shown beside the heading; none when empty. */
    public iconKey = input<keyof typeof SVG_ICONS | ''>('');

    /** Ranked rows, best first. */
    public items = input<LeaderboardItem[]>([]);

    /** Whether to show placeholder rows instead of the data. */
    public isLoading = input<boolean>(false);

    /** Number of placeholder rows shown while loading. */
    public skeletonRows = input<number>(10);

    /** Whether rows react to hover and clicks. */
    public clickable = input<boolean>(false);

    /** Text shown when there are no rows. */
    public emptyMessage = input<string>('No data available.');

    /** Emits the id of the clicked row. */
    public itemClick = output<string | number>();

    /** Path of the icon sprite. */
    protected spritePath = 'assets/icons/icons-sprite.svg';

    /** Icon names of the sprite. */
    protected icons = SVG_ICONS;

    /** Sprite reference of the heading icon. */
    protected iconHref = computed<string>(() => {
        const key = this.iconKey();
        return key ? `${this.spritePath}#${this.icons[key]}` : '';
    });

    /** Placeholder widths for the loading rows. */
    protected skeletonWidths: readonly string[] = ['70%', '55%', '80%', '60%', '45%'];

    /**
     * Gives the placeholder row indexes.
     *
     * @returns One index per placeholder row.
     */
    protected skeletonIndexes(): number[] {
        return Array.from({ length: this.skeletonRows() }, (_, index) => index);
    }

    /**
     * Emits the id of a clicked row when rows are clickable.
     *
     * @param item - The clicked row.
     */
    protected onItemClick(item: LeaderboardItem): void {
        if (this.clickable()) this.itemClick.emit(item.id);
    }
}
