/** Angular Imports */
import { Component, input, output } from '@angular/core';

/** Shared Imports */
import { SVG_ICONS } from '@shared/constants';

/**
 * One template zone in a zones list: swatch, zone name, its playlist (or a prompt to assign
 * one) and an icon. Clicking it toggles the zone open; the content projected inside (the
 * playlist picker) shows while it is open.
 *
 * @remarks
 * Shared by Create Screen's Assign Playlist step and the Single Screen zones. The open state
 * keeps the `zone-item--active` class, which the Assign Playlist step looks for to scroll the
 * open zone into view. Projected content is created by the parent even while hidden, so the
 * parent wraps it in its own `@if` to create it only for the open zone.
 *
 * @example
 * ```html
 * <app-create-screen-zone-item [name]="zone.name" [subtitle]="playlistName" [expanded]="open"
 *     (zoneToggle)="onToggle()">
 *     @if (open) { <app-create-screen-playlist-picker ... /> }
 * </app-create-screen-zone-item>
 * ```
 */
@Component({
    selector: 'app-create-screen-zone-item',
    standalone: true,
    templateUrl: './zone-item.component.html',
    styleUrl: './zone-item.component.scss',
})
export class ZoneItemComponent {
    /** SVG icon lookup for the sprite. */
    protected readonly icons: typeof SVG_ICONS = SVG_ICONS;

    /** Path to the shared SVG sprite. */
    protected readonly spritePath: string = 'assets/icons/icons-sprite.svg';

    /** Zone name. */
    public name = input.required<string>();

    /** Line under the name: the assigned playlist's name, or a prompt to assign one. */
    public subtitle = input<string>('');

    /** Whether the zone has a playlist, which paints the subtitle in the accent colour. */
    public assigned = input<boolean>(false);

    /** Whether the zone is open, showing its projected content under the row. */
    public expanded = input<boolean>(false);

    /** Whether a collapsed, assigned zone shows a green check instead of the playlist icon. */
    public showAssignedCheck = input<boolean>(false);

    /** Emits when the row is clicked, so the parent can open or close the zone. */
    public zoneToggle = output<void>();
}
