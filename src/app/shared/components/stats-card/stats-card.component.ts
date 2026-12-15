import {
    ChangeDetectionStrategy,
    Component,
    computed,
    input,
    OnInit,
    output,
    signal,
} from '@angular/core';
import { Skeleton } from '@ntv360/component-pantry';
import { Stats, StatsData } from '@shared/interfaces';
import { ColorClassPipe } from '@shared/pipes';

@Component({
    selector: 'app-stats-card',
    standalone: true,
    imports: [ColorClassPipe, Skeleton],
    templateUrl: './stats-card.component.html',
    styleUrl: './stats-card.component.scss',
    changeDetection: ChangeDetectionStrategy.Eager,
    host: {
        '[style.width]': 'width()',
        '[class.stats-card--clickable]': 'clickable()',
        '(click)': 'onCardClick()',
    },
})
export class StatsCardComponent implements OnInit {
    /**
     * The list of stats to display on the card.
     */
    public statsData = input<StatsData>();

    /**
     * Card variant. Eg the dark mode one or the white one. Defaults to `white`
     */
    public variant = input<'dark' | 'light'>('light');

    /**
     * Whether to show the main icon in the top-left of the card (`stats-card__icon-container`).
     * Defaults to `true`. The icon still only renders when `statsData().iconKey` is also set —
     * this only lets a consumer that has an icon key opt out of showing it.
     */
    public showIcon = input<boolean>(true);

    /**
     * Whether to show the total highlight in the upper right or bottom-left.
     */
    public hasTotal = input<boolean>(false);

    /**
     * Whether the total position is at the top-right or at the bottom-left
     */
    public totalPosition = input<'top-right' | 'bottom-left'>('top-right');

    /**
     * Whether the card is clickable.
     */
    public clickable = input<boolean>(false);

    /**
     * Emitted when the card is clicked.
     */
    public cardClick = output<StatsData | undefined>();

    /**
     * Whether to show stats in a grid layout.
     */
    public statsGrid = input<boolean>(false);

    /**
     * The number of columns in the stats grid. Defaults to 2.
     */
    public statsColumns = input<number>(2);

    /**
     * The CSS width of the card component.
     */
    public width = input<string>('100%');

    /**
     * The minimum CSS height of the card component. Defaults to the design system card height; pass `auto` for a card with no stats row.
     */
    public height = input<string>('140px');

    /**
     * Flag whether card data is loading
     */
    public isLoading = input<boolean>(false);

    /**
     * Whether the statistics (normal or trend) should be stacked vertically.
     */
    public verticalStats = input<boolean>(false);

    /**
     * When a card has exactly one trend stat, it stretches full-width by default,
     * pushing the label to one end and the badge to the other. Set `true` to keep
     * the label and badge grouped together (compact) instead.
     */
    public groupSingleTrend = input<boolean>(false);

    /**
     * Whether down-trend values are prefixed with a minus sign (`-46.5%`).
     * Defaults to `false`, letting the arrow icon alone convey direction.
     */
    public showTrendSign = input<boolean>(false);

    /**
     * For stat data (single data) variant. Whether or not reverse the label and value position. Defaults to `auto` which follows `totalPosition`.
     */
    public reverseStatPositionMode = input<boolean | 'auto'>('auto', {
        alias: 'reverseStatPosition',
    });

    /**
     * Determines the effective reverse stat position.
     */
    public effectiveReverseStatPosition = computed(() => {
        const mode = this.reverseStatPositionMode();
        if (mode === 'auto' || mode === true) {
            return this.totalPosition() === 'bottom-left' || mode === true;
        }
        return false;
    });

    /**
     * Whether the card shows a total. A card without one is an info card, so its stats sit
     * together on the left instead of being spread across the card.
     */
    protected showsTotal = computed<boolean>(() => this.hasTotal() && !!this.statsData()?.total);

    /**
     * Path to the SVG sprite file.
     */
    public spritePath = 'assets/icons/icons-sprite.svg';

    /**
     * Change the value of reverseStatPosition when totalPoistion is `bottom-left`.
     */
    public ngOnInit(): void {}

    /**
     * Handles the click event on the host element.
     */
    public onCardClick(): void {
        if (this.clickable()) {
            this.cardClick.emit(this.statsData());
        }
    }

    /**
     * Formats the value as a percentage string.
     *
     * @param value - The raw trend value.
     * @param direction - The trend direction; prefixes a minus on `down` when `showTrendSign` is set.
     * @returns The formatted percentage, e.g. `46.5%` or `-46.5%`.
     */
    protected formatValue(value: number | string, direction?: string): string {
        // Return absolute value so the icon handles the direction meaning
        const sign = this.showTrendSign() && direction === 'down' ? '-' : '';
        return `${sign}${Math.abs(Number(value))}%`;
    }

    /**
     * Checks if colorClass property for a stat data exists
     */
    protected hasColorClass(stat: Stats): boolean {
        return stat.trend?.colorClass !== undefined;
    }
}
