/** Angular Imports */
import { Component, computed, input } from '@angular/core';

/** Shared Imports */
import { BlockCardComponent } from '@shared/components';
import { SVG_ICONS } from '@shared/constants';

/** Local Imports */
import { CreateScreenPreviewContent } from '@features/screens/interfaces';

/** Playlist Content Preview card of the Create Screen flow: the items of the zones' playlists in one sideways-scrolling row, Blocks drawn as `app-block-card`. */
@Component({
    selector: 'app-create-screen-content-preview',
    standalone: true,
    imports: [BlockCardComponent],
    templateUrl: './content-preview.component.html',
    styleUrl: './content-preview.component.scss',
})
export class ContentPreviewComponent {
    /** SVG icon lookup for the sprite. */
    protected readonly icons = SVG_ICONS;

    /** Path to the shared SVG sprite. */
    protected readonly spritePath: string = 'assets/icons/icons-sprite.svg';

    /** Items to draw, in play order. */
    public contents = input<CreateScreenPreviewContent[]>([]);

    /** Most items drawn; the rest are left out. */
    public limit = input<number>(9);

    /** What the header says it is showing: a zone's name, or "All Contents". */
    public label = input<string>('All Contents');

    /** Card title, shown while no playlist names the card. */
    public title = input<string>('Playlist Content Preview');

    /** Hint after the title, used when no single playlist is named. */
    public hint = input<string>('');

    /** Playlist that titles the card itself, linking to its page in a new tab. */
    public titlePlaylist = input<{ id: string; name: string } | null>(null);

    /** Playlist shown, named in a link after the title. */
    public playlist = input<{ id: string; name: string } | null>(null);

    /** Name of the zone the preview is narrowed to, or `null` while it shows every zone. */
    public zoneName = input<string | null>(null);

    /** Whether any zone has a playlist yet. */
    public hasAssignments = input<boolean>(false);

    /** The items drawn: `contents` cut to `limit`. */
    protected shownContents = computed<CreateScreenPreviewContent[]>(() =>
        this.contents().slice(0, this.limit()),
    );

    /**
     * Grid columns of a Block's wrapper: one 160px column per item, two for a channel, so the
     * Block is as wide as its items need.
     *
     * @param item - The Block item.
     * @returns The CSS `grid-template-columns` value.
     */
    protected blockColumns(item: CreateScreenPreviewContent): string {
        const span = (item.blockItems ?? []).reduce(
            (sum, entry) => sum + (entry.type === 'channel' ? 2 : 1),
            0,
        );
        return `repeat(${Math.max(1, span)}, minmax(0, 160px))`;
    }

    /**
     * Label of the type tag on a card.
     *
     * @param item - The playlist item.
     * @returns `IMAGE`, `VIDEO` or `CHANNEL`.
     */
    protected typeLabel(item: CreateScreenPreviewContent): string {
        return item.type === 'FEED' ? 'CHANNEL' : item.type;
    }
}
