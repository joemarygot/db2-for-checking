/** Angular imports */
import { Component, computed, input, output, signal } from '@angular/core';

/** Third party imports */
import { ThumbnailItem, ThumbnailItemComponent } from '@ntv360/component-pantry';

/** Shared imports */
import { formatLongDuration } from '../../utils/format-long-duration.util';

/** Local imports */
import { BlockCardColor, BlockCardItem, BlockCardPart } from './block-card.interface';

/**
 * A Block: a named group of images, videos and channels that plays in order, drawn as one box with
 * a coloured border and tint around its items.
 *
 * @remarks
 * Meant to sit in a CSS grid. It spans as many columns as its items need — two for a channel, one
 * for anything else — unless {@link columns} says otherwise, and it takes its height from the
 * grid's `--card-height` unless {@link height} is set.
 *
 * A Block too wide for its row can be drawn in pieces, one card per row: pass the items of each
 * piece with its {@link part}, the whole Block's {@link totalItems} and {@link totalDuration}, and
 * the same {@link active} to every piece so they light up together (see {@link hoverChange}).
 *
 * @example
 * ```html
 * <app-block-card
 *     name="Space Block"
 *     color="red"
 *     [items]="items"
 *     [selected]="isSelected"
 *     (selectionToggle)="toggle()"
 *     (menuClick)="openMenu($event)" />
 * ```
 */
@Component({
    selector: 'app-block-card',
    standalone: true,
    imports: [ThumbnailItemComponent],
    templateUrl: './block-card.component.html',
    styleUrl: './block-card.component.scss',
    host: {
        '[style.grid-column]': '"span " + span()',
        '[style.height]': 'heightValue()',
        '[style.--block-inner-height]': '"calc(" + heightValue() + " - 20px)"',
    },
})
export class BlockCardComponent {
    /** Items to draw, in order. For a piece of a Block that is cut, only the items on its row. */
    public items = input.required<BlockCardItem[]>();

    /** Name shown in the hover overlay */
    public name = input<string>('');

    /** Colour preset of the Block */
    public color = input<BlockCardColor>('orange');

    /** Any CSS colour for the border and a channel's footer, instead of the {@link color} preset */
    public customColor = input<string | null>(null);

    /** Any CSS colour for the tint behind the items. Defaults to 12% of {@link customColor} */
    public customTint = input<string | null>(null);

    /** Which part of a Block that is cut across rows this card draws */
    public part = input<BlockCardPart>('whole');

    /** Columns to span. Defaults to what the items need: two for a channel, one for anything else */
    public columns = input<number | null>(null);

    /** Any CSS height. Defaults to the grid's `--card-height` */
    public height = input<string | null>(null);

    /** How many contents the whole Block holds, for the overlay. Defaults to this card's items */
    public totalItems = input<number | null>(null);

    /** Seconds the whole Block plays, for the overlay. Defaults to the sum of this card's items */
    public totalDuration = input<number | null>(null);

    /** Whether hovering shows the overlay with the name, counts and options button */
    public showOverlay = input<boolean>(true);

    /** Whether the options button is shown in the overlay */
    public showMenu = input<boolean>(true);

    /** Whether the checkbox is offered. It shows on hover, and stays while the Block is checked */
    public selectable = input<boolean>(true);

    /** Whether the Block is checked */
    public selected = input<boolean>(false);

    /**
     * Draws the card as hovered even when the pointer is not on it. Set it on every piece of a Block
     * that is cut, from {@link hoverChange}, so they all light up together; also useful to keep the
     * overlay up while a menu opened from it is showing.
     */
    public active = input<boolean>(false);

    /**
     * Whether this piece shows the overlay's name, counts and options button. On a Block cut across
     * rows, only one piece should set this at a time — the parent decides which, based on which piece
     * is hovered. The dim tint from {@link active} still shows on every piece regardless.
     */
    public showDetails = input<boolean>(true);

    /**
     * Whether the overlay shows an eye button to preview the Block's contents. Off by default, so
     * only a page that can play a Block (see {@link viewClick}) offers it.
     */
    public showView = input<boolean>(false);

    /** Emits when the checkbox is clicked */
    public selectionToggle = output<void>();

    /** Emits the click on the eye button, so a parent can preview the Block's contents */
    public viewClick = output<MouseEvent>();

    /** Emits the click on the options button, so a parent can open a menu under it */
    public menuClick = output<MouseEvent>();

    /** Emits `true` when the pointer enters the card and `false` when it leaves */
    public hoverChange = output<boolean>();

    /** Gallery tile of each image or video, built once so a tile is not handed a new object per render */
    private thumbnailItems = new WeakMap<BlockCardItem, ThumbnailItem>();

    /** Whether the pointer is on the card */
    private isHovered = signal<boolean>(false);

    /** Whether the card is drawn as hovered: the pointer is on it, or {@link active} says so */
    protected isActive = computed<boolean>(() => this.isHovered() || this.active());

    /** Columns the card spans */
    protected span = computed<number>(
        () =>
            this.columns() ??
            Math.max(
                1,
                this.items().reduce((sum, item) => sum + (item.type === 'channel' ? 2 : 1), 0),
            ),
    );

    /**
     * Indexes of the channels drawn two columns wide. When {@link columns} leaves no room for
     * every channel at two, the last ones are drawn one column wide instead.
     */
    protected wideChannels = computed<Set<number>>(() => {
        const items = this.items();
        const channels = items.flatMap((item, index) => (item.type === 'channel' ? [index] : []));
        const overflow = Math.max(0, items.length + channels.length - this.span());
        return new Set(channels.slice(0, Math.max(0, channels.length - overflow)));
    });

    /** Height of the card */
    protected heightValue = computed<string>(() => this.height() ?? 'var(--card-height)');

    /** Tint behind the items: the given one, else 12% of the custom colour, else the preset's */
    protected tint = computed<string | null>(
        () =>
            this.customTint() ??
            (this.customColor()
                ? `color-mix(in srgb, ${this.customColor()} 12%, transparent)`
                : null),
    );

    /** Number of contents the overlay reports */
    protected itemCount = computed<number>(() => this.totalItems() ?? this.items().length);

    /**
     * Whether this piece has nothing to draw. Checked against {@link items} itself rather than
     * {@link itemCount} (which falls back to {@link totalItems}) -- a Block's declared total can
     * still report its last-known count after every one of its entries was deleted elsewhere.
     */
    protected isEmpty = computed<boolean>(() => this.items().length === 0);

    /** Seconds the overlay reports */
    protected durationSeconds = computed<number>(
        () =>
            this.totalDuration() ??
            this.items().reduce((sum, item) => sum + (item.duration ?? 0), 0),
    );

    /** The overlay's duration in words, the way the list shows a Block's, e.g. `11 min and 20 sec` */
    protected durationLabel = computed<string>(() => formatLongDuration(this.durationSeconds()));

    /** Whether the checkbox sits on this card: only the first piece of a Block that is cut has it */
    protected hasCheckbox = computed<boolean>(
        () => this.selectable() && (this.part() === 'whole' || this.part() === 'start'),
    );

    /**
     * Handles a click on the eye button, without letting it reach the card underneath.
     * @param event - The click.
     */
    protected onViewClick(event: MouseEvent): void {
        event.stopPropagation();
        this.viewClick.emit(event);
    }

    /**
     * The gallery tile (`ntv-thumbnail-item`) data for an image or video item.
     *
     * @param item - The item to draw as a tile.
     */
    protected thumbnailOf(item: BlockCardItem): ThumbnailItem {
        let tile = this.thumbnailItems.get(item);
        if (!tile) {
            tile = {
                id: item.id,
                name: item.name,
                type: item.type === 'video' ? 'video' : 'image',
                src: item.mediaUrl || item.thumbnail,
                url: item.mediaUrl || undefined,
                thumbnail: item.thumbnail,
            };
            this.thumbnailItems.set(item, tile);
        }
        return tile;
    }

    /**
     * Formats a duration in seconds the way a channel's footer shows it, e.g. `150 sec`.
     *
     * @param seconds - Duration in seconds.
     */
    protected formatDuration(seconds: number): string {
        return `${Math.round(seconds)} sec`;
    }

    /**
     * Records the pointer entering or leaving the card and reports it.
     *
     * @param hovered - Whether the pointer is on the card.
     */
    protected onHover(hovered: boolean): void {
        this.isHovered.set(hovered);
        this.hoverChange.emit(hovered);
    }

    /**
     * Reports a click on the options button without letting it reach anything behind the card.
     *
     * @param event - The click.
     */
    protected onMenuClick(event: MouseEvent): void {
        event.stopPropagation();
        this.menuClick.emit(event);
    }
}
