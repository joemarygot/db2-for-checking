/** Angular Imports */
import { Component, input, output } from '@angular/core';

/** Third Party Imports */
import { Searchbar, Skeleton } from '@ntv360/component-pantry';

/** Shared Imports */
import { EmptyComponent } from '@shared/components';

/** Local Imports */
import { CREATE_SCREEN_SKELETON_WIDTHS } from '@features/screens/constants/create-screen.constants';
import { CreateScreenZoneAssignment } from '@features/screens/interfaces';

/**
 * Playlist picker opened under a template zone: a search box over a scrolling list of
 * playlists, with skeleton rows while a page loads and an empty state when nothing matches.
 *
 * @remarks
 * Shared by Create Screen's Assign Playlist step and the Single Screen zones, so both look and
 * load the same way. Stateless: the parent fetches the playlists and owns the selection.
 */
@Component({
    selector: 'app-create-screen-playlist-picker',
    standalone: true,
    imports: [EmptyComponent, Searchbar, Skeleton],
    templateUrl: './playlist-picker.component.html',
    styleUrl: './playlist-picker.component.scss',
})
export class PlaylistPickerComponent {
    /** Playlists the list offers. */
    public options = input<CreateScreenZoneAssignment[]>([]);

    /** Id of the zone's current playlist, highlighted in the list. */
    public selectedId = input<string>('');

    /** Whether the first page is loading, which swaps the list for skeleton rows. */
    public loading = input<boolean>(false);

    /** Whether a later page is loading, which adds skeleton rows under the list. */
    public loadingMore = input<boolean>(false);

    /** Emits each keystroke in the search box; the parent debounces and fetches. */
    public searchInput = output<Event>();

    /** Emits the list's scroll events, so the parent can load the next page near the end. */
    public listScroll = output<Event>();

    /** Emits the playlist clicked in the list. */
    public selectPlaylist = output<CreateScreenZoneAssignment>();

    /** Widths the skeleton rows cycle through, so they read as names of varied length. */
    protected readonly skeletonWidths: string[] = CREATE_SCREEN_SKELETON_WIDTHS;
}
