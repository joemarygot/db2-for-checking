/** Angular Imports */
import { Component, computed, effect, inject, input, output } from '@angular/core';

/** Third Party Imports */
import { Modal, Playlist, ScreenTemplate, Skeleton, ZoneData } from '@ntv360/component-pantry';

/** Local Imports */
import {
    LICENSE_CONTENT_CANVAS_HEIGHT,
    LICENSE_CONTENT_CANVAS_WIDTH,
} from '@features/licenses/constants';
import { CreateScreenContentsStore } from '@features/screens/components/create-screen/create-screen-contents.store';
import { ICONS_SPRITE_PATH } from '@shared';
import { SVG_ICONS } from '@shared/constants';
import { ModalCloseComponent } from '@shared/components/modal-close/modal-close.component';

@Component({
    selector: 'app-content-preview-modal',
    standalone: true,
    imports: [ModalCloseComponent, Modal, ScreenTemplate, Skeleton],
    providers: [CreateScreenContentsStore],
    templateUrl: './content-preview-modal.component.html',
    styleUrl: './content-preview-modal.component.scss',
})
export class ContentPreviewModalComponent {
    /** Loads and maps the contents each zone plays. */
    private contentsStore = inject(CreateScreenContentsStore);

    /** Name of the screen's template, shown as the modal's subtitle. */
    public templateName = input<string>('');

    /** Every zone of the screen, background included, each carrying the playlist it plays. */
    public zones = input.required<ZoneData[]>();

    /** The screen's playlists, whose contents are loaded for the zones to play. */
    public playlists = input.required<Playlist[]>();

    /** Emits when the modal is closed. */
    public modalClose = output<void>();

    /** Canvas width the zone coordinates are measured against. */
    public readonly canvasWidth = LICENSE_CONTENT_CANVAS_WIDTH;

    /** Canvas height the zone coordinates are measured against. */
    public readonly canvasHeight = LICENSE_CONTENT_CANVAS_HEIGHT;

    /** Path of the shared SVG sprite. */
    public spritePath = ICONS_SPRITE_PATH;

    /** Icon lookup for the sprite. */
    public icons = SVG_ICONS;

    /** The playlists with the contents loaded so far, for each zone to play. */
    protected availablePlaylists = computed<Playlist[]>(() =>
        this.playlists().map((playlist) => ({
            ...playlist,
            contents: this.contentsStore.templateContents(playlist.id),
        })),
    );

    /** Whether any playlist is still loading, so playback only starts once it has its contents. */
    protected isLoading = computed<boolean>(() =>
        this.playlists().some((playlist) => !this.contentsStore.contents()[playlist.id]),
    );

    constructor() {
        effect(() => {
            this.playlists().forEach((playlist) => this.contentsStore.load(playlist.id));
        });
    }

    /** Closes the modal. */
    protected onClose(): void {
        this.modalClose.emit();
    }
}
