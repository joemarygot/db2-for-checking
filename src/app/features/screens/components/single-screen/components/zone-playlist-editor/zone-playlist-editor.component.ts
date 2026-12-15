/** Angular Imports */
import { Component, input, output } from '@angular/core';

/** Third Party Imports */
import { Searchbar, Skeleton } from '@ntv360/component-pantry';

/** Shared Imports */
import { EmptyComponent } from '@shared/components';
import { SVG_ICONS } from '@shared/constants';

/** Local Imports */
import { CREATE_SCREEN_SKELETON_WIDTHS } from '@features/screens/constants/create-screen.constants';
import { CreateScreenZoneAssignment } from '@features/screens/interfaces';

/**
 * Editor opened under a zone on the Single Screen page (NTV-688): the zone's playlist in a
 * field that can be cleared, with a search and
 * the list of existing playlists always below it; typing filters the list, and picking one replaces the assigned playlist.
 *
 * @remarks
 * Stateless: the parent owns the draft selection and fetches the playlists. Saving lives in the
 * page header's Save button.
 */
@Component({
    selector: 'app-zone-playlist-editor',
    standalone: true,
    imports: [EmptyComponent, Searchbar, Skeleton],
    templateUrl: './zone-playlist-editor.component.html',
    styleUrl: './zone-playlist-editor.component.scss',
})
export class ZonePlaylistEditorComponent {
    /** SVG icon lookup for the sprite. */
    protected readonly icons: typeof SVG_ICONS = SVG_ICONS;

    /** Path to the shared SVG sprite. */
    protected readonly spritePath: string = 'assets/icons/icons-sprite.svg';

    /** Widths the skeleton rows cycle through, so they read as names of varied length. */
    protected readonly skeletonWidths: string[] = CREATE_SCREEN_SKELETON_WIDTHS;

    /** Playlist currently in the field, or `null` once it is removed. */
    public selected = input<CreateScreenZoneAssignment | null>(null);

    /** Playlists matching the search. */
    public options = input<CreateScreenZoneAssignment[]>([]);

    /** Whether the matching playlists are loading. */
    public loading = input<boolean>(false);

    /** Emits each keystroke in the search, so the parent can fetch. */
    public searchInput = output<Event>();

    /** Emits when the X in the field is clicked. */
    public playlistRemove = output<void>();

    /** Emits the playlist picked in the dropdown. */
    public playlistSelect = output<CreateScreenZoneAssignment>();
}
