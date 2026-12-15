/** Angular Imports */
import { formatDate, TitleCasePipe } from '@angular/common';
import {
    ChangeDetectionStrategy,
    Component,
    computed,
    DestroyRef,
    inject,
    input,
    output,
    signal,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';

/** Third Party Imports */
import { Button, Modal } from '@ntv360/component-pantry';

/** Core Imports */
import { PlaylistScreensService, UiPlaylistScreen } from '@core';

/** Shared Imports */
import {
    PlaylistBulkSettingsSave,
    PlaylistSettingsData,
    PlaylistSettingsField,
    UiPlaylistSingleCard,
} from '@features/playlists/interfaces';
import { SVG_ICONS } from '@shared/constants';
import { FileSizePipe } from '@shared/pipes';
import { withLoading } from '@shared/utils';

/** Local Imports */
import { PlaylistSettingsContentComponent } from '../playlist-settings-content';
import { ModalCloseComponent } from '@shared/components/modal-close/modal-close.component';

/**
 * "Modify Content" modal of a single content card on the single playlist page (Figma "Frames",
 * node 5596:38603): a left media-preview column (the image + a Content Details card) next to
 * {@link PlaylistSettingsContentComponent}'s Basics/Play Where/Schedule tabs, with a
 * "Previous content | Content N of M | Next content" bar in the header for stepping through
 * the playlist's contents.
 *
 * @description
 * A "dumb" wrapper modal, like {@link QuickMoveModalComponent} and
 * {@link PlaylistEditInfoModalComponent}: it only displays the card it was opened for, hosts the
 * settings form, tracks its latest emitted value, and hands that value back via {@link save}. The
 * host (`PlaylistContentManagementComponent`) owns which card is open, seeds the form's initial
 * values, persists the result, and decides what Previous/Next content step through.
 *
 * @example
 * <app-content-settings-modal
 *     [isVisible]="true"
 *     [card]="card"
 *     [initialData]="initialData"
 *     [isSaving]="isSavingSettings()"
 *     [saveError]="settingsSaveError()"
 *     [canNavigatePrev]="canNavigatePrevSettings()"
 *     [canNavigateNext]="canNavigateNextSettings()"
 *     [contentPosition]="settingsCarouselIndex() + 1"
 *     [contentTotal]="settingsCarousel().length"
 *     (save)="onSaveContentSettings($event)"
 *     (cancel)="closeContentSettings()"
 *     (modalClose)="closeContentSettings()"
 *     (navigatePrev)="onNavigateSettings(-1)"
 *     (navigateNext)="onNavigateSettings(1)" />
 */
@Component({
    selector: 'app-content-settings-modal',
    standalone: true,
    imports: [ModalCloseComponent, Button, Modal, PlaylistSettingsContentComponent, TitleCasePipe],
    templateUrl: './content-settings-modal.component.html',
    changeDetection: ChangeDetectionStrategy.Eager,
    styleUrl: './content-settings-modal.component.scss',
})
export class ContentSettingsModalComponent {
    /** Whether the modal is rendered. */
    public isVisible = input.required<boolean>();

    /** Title in the modal's top row */
    public title = input<string>('Modify Content');

    /** Items Bulk Modify was opened for; null keeps the single-card layout */
    public bulkCards = input<UiPlaylistSingleCard[] | null>(null);

    /** Settings whose values differ across {@link bulkCards} */
    public mixedFields = input<PlaylistSettingsField[]>([]);

    /** The card whose details fill the left panel (name, thumbnail, uploader, duration, etc). */
    public card = input<UiPlaylistSingleCard | null>(null);

    /** Values the settings form is seeded with. */
    public initialData = input<PlaylistSettingsData | null>(null);

    /** Playlist this content belongs to, used to fetch the Play Where tab's whitelist. */
    public playlistId = input<string | null>(null);

    /** True while the host's save request is in flight, disabling the actions. */
    public isSaving = input<boolean>(false);

    /** Message shown when the host's save request failed. */
    public saveError = input<string | null>(null);

    /** Whether the Previous content button does anything. */
    public canNavigatePrev = input<boolean>(false);

    /** Whether the Next content button does anything. */
    public canNavigateNext = input<boolean>(false);

    /** One-based position of the open content among the playlist's contents, for "Content N of M". */
    public contentPosition = input<number>(0);

    /** How many contents the Previous and Next buttons step through. */
    public contentTotal = input<number>(0);

    /** Emits the settings form's latest values when Save is pressed. */
    public save = output<PlaylistSettingsData>();

    /** Emits the form's values and the settings the user changed when Bulk Modify's Save is pressed */
    public bulkSave = output<PlaylistBulkSettingsSave>();

    /** Emits the playlist-content id of a card removed from the Bulk Modify grid */
    public cardRemove = output<string>();

    /** Emits when the modal is dismissed via Close. */
    public cancel = output<void>();

    /** Emits when the modal is dismissed via its close control. */
    public modalClose = output<void>();

    /** Emits when the Previous content button is pressed. */
    public navigatePrev = output<void>();

    /** Emits when the Next content button is pressed. */
    public navigateNext = output<void>();

    /** Fetches the playlist's hosts and licenses for the Play Where whitelist */
    private playlistScreensService = inject(PlaylistScreensService);

    /** Teardown for the whitelist fetch */
    private destroyRef = inject(DestroyRef);

    /** Licenses the playlist plays on, listed on the Play Where tab's whitelist */
    protected whitelistScreens = signal<UiPlaylistScreen[]>([]);

    /** Whether the whitelist fetch is in flight */
    protected isWhitelistLoading = signal<boolean>(false);

    /** Whether the whitelist was already fetched, so revisiting the tab doesn't refetch */
    private hasFetchedWhitelist: boolean = false;

    /** Path to the global SVG sprite. */
    protected spritePath: string = 'assets/icons/icons-sprite.svg';

    /** Icon key map for `<use href>` references. */
    protected icons = SVG_ICONS;

    /**
     * Latest values emitted by the settings form. `PlaylistSettingsContentComponent` emits once
     * on init (seeded from {@link initialData}) and again on every change, so this is always
     * populated by the time Save can be pressed.
     */
    protected pendingData = signal<PlaylistSettingsData | null>(null);

    /** Bulk Modify image cards whose thumbnail failed to load, so they show the image itself */
    protected failedThumbnailIds = signal<ReadonlySet<string>>(new Set<string>());

    /** Settings the user changed in Bulk Modify; removing grid cards never adds to it */
    protected changedFields = signal<PlaylistSettingsField[]>([]);

    /** Whether the modal was opened by Bulk Modify */
    protected isBulk = computed<boolean>(() => this.bulkCards() !== null);

    /** Whether the header shows the Previous / Next content bar — a single card, with others to step to */
    protected showNavigation = computed<boolean>(() => !this.isBulk() && this.contentTotal() > 1);

    /**
     * Whether Duration is locked — every remaining Bulk Modify item is a video, or, for a single
     * card, the card itself is one. Videos play for their own length (confirmed against the
     * backend, which rejects a sent `duration` on a video row), so the field is read-only there.
     */
    protected isDurationLocked = computed<boolean>(() => {
        const cards = this.bulkCards();
        if (cards?.length) return cards.every((card) => card.type === 'video');
        return this.card()?.type === 'video';
    });

    /** Changed settings that still apply — a Duration change drops out once only videos remain */
    private applicableChangedFields = computed<PlaylistSettingsField[]>(() =>
        this.changedFields().filter((field) => field !== 'duration' || !this.isDurationLocked()),
    );

    /** Whether Save does anything: a bulk save needs a changed setting and at least one item */
    protected canSave = computed<boolean>(() => {
        if (this.isSaving()) return false;
        if (!this.isBulk()) return true;
        return this.applicableChangedFields().length > 0 && !!this.bulkCards()?.length;
    });

    /** "VIDEO"/"IMAGE"/"CHANNEL" label for the Content Details card's Media Type pill. */
    protected mediaTypeLabel = computed<string>(() => {
        const type = this.card()?.type;
        return type ? type.toUpperCase() : '—';
    });

    /** File extension guessed off the media URL, e.g. "(mp4)", or '' when it can't be told. */
    protected mediaExtension = computed<string>(() => {
        const url = this.card()?.mediaUrl || this.card()?.thumbnail;
        if (!url) return '';
        const match = /\.([a-z0-9]+)(?:\?.*)?$/i.exec(url);
        return match ? `(${match[1].toLowerCase()})` : '';
    });

    /**
     * Duration formatted the way this modal's Content Details card shows it. Under a minute shows
     * as plain seconds ("45 sec") rather than rounding to a misleading "1 min (45 seconds)"; a
     * minute or more shows the exact breakdown plus the total, e.g. "4 min (240 seconds)" or
     * "1 min 30 sec (90 seconds)". A missing or zero duration shows as an em dash.
     */
    protected formattedDuration = computed<string>(() => {
        const seconds = this.card()?.duration;
        if (!seconds) return '—';

        const totalSeconds = Math.round(seconds);
        if (totalSeconds < 60) return `${totalSeconds} sec`;

        const minutes = Math.floor(totalSeconds / 60);
        const remainingSeconds = totalSeconds % 60;
        const minutesLabel = remainingSeconds
            ? `${minutes} min ${remainingSeconds} sec`
            : `${minutes} min`;
        return `${minutesLabel} (${totalSeconds} seconds)`;
    });

    /**
     * File size formatted the way the rest of the app shows one (see {@link FileSizePipe}), e.g.
     * "35.4 MB". A missing or zero size — the API doesn't send one for every content type — shows
     * as an em dash instead of the pipe's own "0 B".
     */
    protected formattedFileSize = computed<string>(() => {
        const bytes = this.card()?.fileSize;
        if (!bytes || bytes <= 0) return '—';
        return new FileSizePipe().transform(bytes);
    });

    /** Upload date formatted as e.g. "Aug 28, 2025". A missing or unreadable date shows as an em dash. */
    protected formattedDateAdded = computed<string>(() => {
        const value = this.card()?.dateAdded;
        if (!value) return '—';

        const date = new Date(value);
        return Number.isNaN(date.getTime()) ? '—' : formatDate(date, 'MMM d, y', 'en-US');
    });

    /** The four label/value cells of the Content Details grid, in reading order. */
    protected detailStats = computed<{ label: string; icon: string; value: string }[]>(() => [
        { label: 'Uploaded by', icon: this.icons['user'], value: this.card()?.uploader || '—' },
        { label: 'Date uploaded', icon: this.icons['calendar'], value: this.formattedDateAdded() },
        { label: 'Duration', icon: this.icons['clockRegular'], value: this.formattedDuration() },
        { label: 'Size', icon: this.icons['fileSize'], value: this.formattedFileSize() },
    ]);

    /**
     * Fetches the playlist's hosts the first time the Play Where tab is opened.
     *
     * @param tab - Key of the tab the user switched to.
     */
    protected onTabChange(tab: 'basics' | 'play-where' | 'content-schedule'): void {
        const playlistId = this.playlistId();
        if (tab !== 'play-where' || !playlistId || this.hasFetchedWhitelist) return;

        this.hasFetchedWhitelist = true;
        this.playlistScreensService
            .getAssignedScreens(playlistId)
            .pipe(withLoading(this.isWhitelistLoading), takeUntilDestroyed(this.destroyRef))
            .subscribe((screens) => this.whitelistScreens.set(screens));
    }

    /**
     * Tracks the settings form's latest values.
     *
     * @param data - The form's current values.
     */
    protected onSettingsChange(data: PlaylistSettingsData): void {
        this.pendingData.set(data);
    }

    /** Emits the latest settings values, unless nothing has been captured yet. */
    protected onSave(): void {
        const data = this.pendingData();
        if (!data || !this.canSave()) return;

        if (this.isBulk()) {
            this.bulkSave.emit({ settings: data, changedFields: this.applicableChangedFields() });
            return;
        }

        this.save.emit(data);
    }

    /**
     * @protected
     * @description Tracks the settings the user changed in Bulk Modify.
     * @param fields - Every setting changed so far
     */
    protected onChangedFieldsChange(fields: PlaylistSettingsField[]): void {
        this.changedFields.set(fields);
    }

    /**
     * @protected
     * @description Drops a card from this Bulk Modify batch only — the playlist keeps it.
     * @param id - Playlist-content id of the removed card
     */
    protected onRemoveCard(id: string): void {
        if (this.isSaving()) return;
        this.cardRemove.emit(id);
    }

    /**
     * @protected
     * @description Falls back to an image card's own file when its thumbnail is missing, as for an unconverted image.
     * @param card - The Bulk Modify card whose thumbnail failed to load
     */
    protected onThumbnailError(card: UiPlaylistSingleCard): void {
        if (card.type !== 'image' || !card.mediaUrl || card.mediaUrl === card.thumbnail) return;
        if (this.failedThumbnailIds().has(card.id)) return;
        this.failedThumbnailIds.update((ids) => new Set(ids).add(card.id));
    }

    /** Dismisses the modal via the Close action. */
    protected onCancel(): void {
        if (this.isSaving()) return;
        this.cancel.emit();
    }

    /** Dismisses the modal via its close control. */
    protected onClose(): void {
        if (this.isSaving()) return;
        this.modalClose.emit();
    }
}
